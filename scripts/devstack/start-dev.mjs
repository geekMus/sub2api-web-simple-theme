#!/usr/bin/env node
/**
 * scripts/devstack/start-dev.mjs —— 一键启动完整开发环境
 * ======================================================
 *
 * `pnpm dev` 实际跑的就是这个脚本。输出分两个阶段：
 *
 *   **启动阶段**：一块多任务进度条，同时显示 PostgreSQL / Redis / 后端 / 前端 的状态；
 *   **运行阶段**：进度条收掉，之后 vite 自己的输出（地址、HMR、报错）原样透传，
 *                和直接跑 `vite` 的体验一致。
 *
 * 流程：
 *   1. 安装/检测 .devstack（PG、Redis、后端）——**三件事并行**；
 *   2. 启动 PostgreSQL、Redis（**并行**），然后**前后端并行启动**；
 *   3. 前端首屏模块预先编译，打开浏览器就是秒开；
 *   4. Ctrl+C 或前端退出时，把后端 / Redis / PostgreSQL 一起停掉。
 *
 * 参数：
 *   --backend-only   只起后端（数据库 + Redis + 后端），不起前端
 *   --frontend-only  只起前端（等同 pnpm dev:web，假定后端已在跑）
 *   --no-backend     起数据库与 Redis，但不起后端（前端连 VITE_DEV_PROXY_TARGET）
 *   --setup          安装向导模式：**不创建任何账号**，先在 /setup 走一遍初始化
 *   --force          强制重新下载安装
 *   --skip-devstack  跳过整个开发栈，只起 vite（等同 --frontend-only）
 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_PORTS, ROOT } from './paths.mjs'
import { createProgress } from './progress.mjs'
import { startRunLog, RUN_LOG_PATH } from './run-log.mjs'
import { prepareStack, startStack, attachProgress, stopStack } from './lifecycle.mjs'
import { isSetupPending, restartBackend, setupWizardUrl, waitForSetupComplete } from './backend.mjs'
import {
  abortDownloads,
  isAborted,
  loadEnvFiles,
  log,
  parseArgs,
  setChildOutputSink,
  setDownloadProgressSink,
  setLogSink,
  suppressBatchPrompt,
  waitForPort,
} from './util.mjs'

const args = parseArgs()
const env = loadEnvFiles(ROOT)

// 三种运行模式互斥，后者优先，便于在 .env 之外临时覆盖
const onlyBackend = Boolean(args['backend-only'])
const onlyFrontend = Boolean(args['frontend-only'] || args['skip-devstack'])
const withBackend = !onlyFrontend && !args['no-backend']
// 安装向导模式：不 AUTO_SETUP、不预置账号，先让开发者自己走 /setup
const setupMode = Boolean(args.setup) && withBackend

/** 当前活跃的启动进度条（Ctrl+C 时先收掉，避免和停止进度条打架） */
let activeProgress = null
let detachActiveProgress = null

/** 收掉当前进度条（幂等） */
function stopActiveProgress() {
  if (detachActiveProgress) {
    try {
      detachActiveProgress()
    } catch {
      /* ignore */
    }
    detachActiveProgress = null
  }
  if (activeProgress) {
    try {
      activeProgress.stop()
    } catch {
      /* ignore */
    }
    activeProgress = null
  }
}

/** 停止流程也用进度条，和启动保持一致的视觉 */
async function shutdown() {
  // 启动没走完就 Ctrl+C：先把启动进度条收掉，否则两个进度条会互相覆盖
  stopActiveProgress()

  // 擦掉 Ctrl+C 时 cmd.exe 打在当前行的「终止批处理操作吗(Y/N)?」
  // （它没有换行，所以回到行首 + 清行就能抹掉，避免夹在停止进度条里）
  if (process.stdout.isTTY) process.stdout.write('\r\x1b[2K')

  // 不再打标题：启动横幅（ready + 地址）已经打完了，这里再来一个「devstack」
  // 会夹在横幅和停止结果中间，看起来像启动了两次。
  const progress = createProgress({ title: null })
  progress.start()
  const detach = attachProgress(progress, setLogSink, setDownloadProgressSink, setChildOutputSink)
  const startedAt = Date.now()
  try {
    await stopStack(progress)
  } finally {
    detach()
    progress.stop()
  }
  printStoppedBanner(Date.now() - startedAt)
}

/** 停止完成提示：bun 风格单行 */
function printStoppedBanner(totalMs) {
  const dim = (t) => (process.env.NO_COLOR ? t : '\x1b[2m' + t + '\x1b[0m')
  const green = (t) => (process.env.NO_COLOR ? t : '\x1b[32m' + t + '\x1b[0m')
  const bold = (t) => (process.env.NO_COLOR ? t : '\x1b[1m' + t + '\x1b[0m')
  console.log('')
  console.log('  ' + green('✓') + ' ' + bold('stopped') + ' in ' + (totalMs / 1000).toFixed(1) + 's')
  console.log('')
}

let shuttingDown = false
async function gracefulExit(code = 0) {
  if (shuttingDown) return
  shuttingDown = true
  // 第一件事：掐断正在进行的下载。否则安装阶段 Ctrl+C 后，
  // 下载会继续往 .part 里写字节，看起来像「停了但还在下」。
  abortDownloads('已取消（Ctrl+C）')
  try {
    await shutdown()
  } catch (err) {
    log.warn('停止服务时出错：' + (err instanceof Error ? err.message : String(err)))
  }
  // 收尾完成后再处理批处理宿主：Windows 上 Ctrl+C 会让承载我们的 cmd.exe
  // 弹出「终止批处理操作吗(Y/N)?」并阻塞等待输入，服务明明停完了终端却像卡死。
  suppressBatchPrompt()
  process.exit(code)
}

for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => {
    // 第二次 Ctrl+C：不再等收尾，直接退
    if (shuttingDown) {
      abortDownloads('已取消（Ctrl+C）')
      suppressBatchPrompt()
      process.exit(130)
    }
    gracefulExit(0)
  })
}

/**
 * 主动把首屏模块编译一遍，让浏览器打开就能命中缓存。
 *
 * vite 的 server.warmup 是 listen 之后**异步**跑的，不等它完成就打印了 ready。
 * 用户如果在那几百毫秒内打开页面，还是得现场等 vite 编译 180+ 个模块（实测 3.5s）。
 * 这里等端口起来后自己请求一遍入口链路，全部拿到再提示「就绪」，之后打开就是秒开。
 */
async function warmupFrontend(progress, port) {
  const urls = ['/', '/src/main.ts', '/src/App.vue', '/src/style.css', '/src/router/index.ts']
  const startedAt = Date.now()
  let ok = 0
  for (let i = 0; i < urls.length; i += 1) {
    progress.update('frontend', {
      detail: 'warmup ' + (i + 1) + '/' + urls.length,
      percent: Math.round((i / urls.length) * 100),
    })
    try {
      const res = await fetch('http://127.0.0.1:' + port + urls[i], { signal: AbortSignal.timeout(120000) })
      await res.text()
      if (res.ok) ok += 1
    } catch {
      // 预热失败不影响开发：只是回到「打开时现场编译」
    }
  }
  return { ok, total: urls.length, ms: Date.now() - startedAt }
}

/**
 * 启动 vite。
 *
 * 输出分两段：
 * - 进度条还在时：vite 的日志塞进进度条上方，不打断任务列表；
 * - 进度条收掉后（ready() 被调用）：**原样透传**，HMR / 报错 / 地址都保持 vite 原生样式。
 */
function startVite(progress) {
  const vitePort = Number(env.VITE_DEV_PORT || DEFAULT_PORTS.frontend)

  const viteBin = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  if (!existsSync(viteBin)) {
    log.err('找不到 vite，请先运行 pnpm install')
    return Promise.resolve(1)
  }

  // 进度条是否还在接管输出。ready() 之后置 false，vite 输出恢复原样。
  let progressActive = true

  progress.add('frontend')
  progress.update('frontend', {})

  return new Promise((resolvePromise) => {
    const vite = spawn(
      process.execPath,
      [viteBin, '--port', String(vitePort), '--strictPort'],
      { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } },
    )

    const handle = (buf) => {
      const text = buf.toString()
      if (!progressActive) {
        // 运行阶段：原样写回，保留 vite 的颜色与格式
        process.stdout.write(text)
        return
      }
      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) progress.logAbove('  ' + line.trim())
      }
    }
    vite.stdout.on('data', handle)
    vite.stderr.on('data', handle)

    vite.on('error', (err) => {
      progress.fail('frontend', err.message)
      resolvePromise(1)
    })

    // 端口就绪 → 预热首屏 → 收掉进度条 → 后续输出恢复正常
    void (async () => {
      if (!(await waitForPort(vitePort, { timeoutMs: 60000, quiet: true }))) {
        progress.fail('frontend', 'port ' + vitePort + ' not ready')
        progress.stop()
        progressActive = false
        return
      }
      const { ok, total } = await warmupFrontend(progress, vitePort)
      progress.done('frontend', 'port ' + vitePort + '  ' + ok + '/' + total + ' warm')
      const totalMs = progress.elapsed()
      // 收掉进度条并打印一次「启动完成」，之后 vite 输出恢复正常
      progress.stop()
      progressActive = false
      printReadyBanner(vitePort, totalMs)
    })()

    vite.on('close', (code, signal) => {
      // 被信号终止（Ctrl+C / 外部 kill）属于正常收尾，不要报失败
      resolvePromise(signal ? 0 : (code ?? 0))
    })
  })
}

/**
 * 安装向导模式：等开发者自己在浏览器里把 /setup 走完，再把后端重启到正常模式。
 *
 * 为什么不能只靠后端自己重启：`/setup/install` 最后调 sysutil.RestartServiceAsync()，
 * 那个实现只在 systemd（Linux）下真的退出重启，Windows / macOS 上只打一行日志，
 * 进程仍停在 **setup server**——只有 /setup/* 路由，没有 /api/v1，前端会全 404。
 * 所以这里替它重启：停掉 → 等端口释放 → 用正常模式重新拉起。
 *
 * 向导页面必须从后端端口（8080）打开：页面与 /assets/** 都由后端内嵌前端提供，
 * 走 vite 的 3000 端口会因为 /assets 没有代理而白屏。
 */
async function runSetupIfPending(progress) {
  if (!setupMode) return
  if (!isSetupPending()) {
    // 已经装过（config.yaml / .installed 在）：当作普通启动，直接进正常模式
    log.dim('检测到已初始化过，跳过安装向导')
    return
  }

  const url = setupWizardUrl()
  progress.add('setup')
  progress.update('setup', { detail: '等待 /setup 完成' })
  progress.logAbove('')
  progress.logAbove('  ' + '安装向导模式：不会创建任何账号，请自己走一遍初始化')
  progress.logAbove('')
  progress.logAbove('  打开   ' + url)
  progress.logAbove('  数据库 ' + '127.0.0.1:' + DEFAULT_PORTS.postgres + '  user/pass/db: sub2api / sub2api / postgres')
  progress.logAbove('  缓存   ' + '127.0.0.1:' + DEFAULT_PORTS.redis)
  progress.logAbove('')
  progress.logAbove('  完成后自动重启后端并继续启动前端（Ctrl+C 中止）')
  progress.logAbove('')

  await waitForSetupComplete()
  progress.done('setup', '已初始化')

  progress.add('backend')
  progress.update('backend', { detail: '重启到正常模式' })
  await restartBackend({ setup: false })
  progress.done('backend', 'port ' + DEFAULT_PORTS.backend)
  log.ok('后端已重启到正常模式（/api/v1 可用）')
}

/** 进度条收掉后的启动完成提示 */
/** 进度条收掉后的就绪提示：bun 风格，小写、对齐、信息紧凑 */
function printReadyBanner(vitePort, totalMs) {
  const dim = (t) => (process.env.NO_COLOR ? t : '\x1b[2m' + t + '\x1b[0m')
  const green = (t) => (process.env.NO_COLOR ? t : '\x1b[32m' + t + '\x1b[0m')
  const bold = (t) => (process.env.NO_COLOR ? t : '\x1b[1m' + t + '\x1b[0m')

  const rows = [
    ['frontend', 'http://localhost:' + vitePort],
    ['backend', 'http://127.0.0.1:' + DEFAULT_PORTS.backend],
    ['postgres', '127.0.0.1:' + DEFAULT_PORTS.postgres],
    ['redis', '127.0.0.1:' + DEFAULT_PORTS.redis],
  ]
  const w = Math.max(...rows.map((r) => r[0].length))
  const out = ['']
  out.push('  ' + green('✓') + ' ' + bold('ready') + ' in ' + (totalMs / 1000).toFixed(1) + 's')
  out.push('')
  for (const [k, v] of rows) out.push('  ' + dim(k.padEnd(w)) + '  ' + v)
  out.push('')
  // 安装向导模式不预置任何账号，别把不存在的账号印出来
  if (!setupMode) {
    out.push('  ' + dim('admin'.padEnd(w)) + '  admin@local.test / ' + 'admin123456')
    out.push('  ' + dim('user'.padEnd(w)) + '  user@local.test  / ' + 'user123456')
    out.push('')
  }
  out.push('  ' + dim('log'.padEnd(w)) + '  .devstack/logs/dev-start.log')
  out.push('')
  console.log(out.join('\n'))
}

async function main() {
  // 本次启动的完整输出写文件：终端里进度条只留最后一屏，出问题时需要全文
  const runLog = startRunLog(args['_'] || '')
  const progress = createProgress({
    title: 'devstack',
    // 进度条的每一帧状态都记下来（写文件用，去掉重绘控制符）
    onRender: (text) => runLog.write(text + '\n'),
  })
  progress.start()
  const detach = attachProgress(progress, setLogSink, setDownloadProgressSink, setChildOutputSink)
  activeProgress = progress
  detachActiveProgress = detach
  const stopProgress = () => stopActiveProgress()

  try {
    if (onlyFrontend) {
      // 只起前端：没有栈要装，直接进 vite（进度条只用于预热阶段）
      const code = await startVite(progress)
      runLog.close()
      return gracefulExit(code)
    }

    await prepareStack(progress, { force: Boolean(args.force) })
    if (isAborted()) {
      stopProgress()
      return gracefulExit(0)
    }

    // 只起后端：起完打印地址并常驻（Ctrl+C 一起停）
    if (onlyBackend) {
      await startStack(progress, { withBackend: true, setup: setupMode })
      await runSetupIfPending(progress)
      stopProgress()
      runLog.write('后端已就绪，常驻中\n')
      log.ok('后端已就绪 → http://127.0.0.1:' + DEFAULT_PORTS.backend)
      log.dim('只启动了后端（--backend-only）；前端请另开终端跑 pnpm dev:web')
      await new Promise(() => {})
      return
    }

    // 默认：起数据库/Redis，然后前后端并行；vite 自己在就绪后收进度条
    await startStack(progress, { withBackend, setup: setupMode })
    await runSetupIfPending(progress)
    if (isAborted()) {
      stopProgress()
      return gracefulExit(0)
    }

    // vite 阶段仍要进度条，所以这里不 stop；由 startVite 在就绪后统一收掉
    const code = await startVite(progress)
    runLog.close()
    gracefulExit(code)
  } catch (err) {
    stopProgress()
    runLog.close()
    throw err
  }
}

main().catch((err) => {
  // Ctrl+C 打断下载不是错误：安静退出，不要打红色报错
  if (isAborted() || (err instanceof Error && err.name === 'AbortError')) {
    log.dim('已取消安装，下次 pnpm dev 会重新下载')
    return gracefulExit(0)
  }
  log.err(err instanceof Error ? err.message : String(err))
  gracefulExit(1)
})
