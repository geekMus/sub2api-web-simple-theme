#!/usr/bin/env node
/**
 * scripts/devstack/start-dev.mjs —— 一键启动完整开发环境
 * ======================================================
 *
 * `pnpm dev` 实际跑的就是这个脚本：
 *   1. 检测并安装 .devstack（上游仓库 / PostgreSQL / Redis / 后端）——**四件事并行**；
 *   2. 启动 PostgreSQL、Redis（**并行**），然后**前后端并行启动**；
 *   3. 前端首屏模块预先编译一遍，打开浏览器就是秒开；
 *   4. Ctrl+C 或前端退出时，把后端 / Redis / PostgreSQL 一起停掉。
 *
 * 为什么前后端可以并行：前端 vite 起来后 `/` 能正常返回 HTML，
 * 只有 `/api` 反代需要后端。首屏渲染本身不依赖后端（配置有 2s 超时兜底），
 * 所以不必等后端就绪再起前端——两边同时跑，整体更快。
 *
 * 参数：
 *   --backend-only   只起后端（数据库 + Redis + 后端），不起前端
 *   --frontend-only  只起前端（等同 pnpm dev:web，假定后端已在跑）
 *   --no-backend     起数据库与 Redis，但不起后端（前端连 VITE_DEV_PROXY_TARGET）
 *   --force          强制重新下载安装
 *   --skip-devstack  跳过整个开发栈，只起 vite（等同 --frontend-only）
 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_PORTS, PATHS, ROOT, assertDevstackPath } from './paths.mjs'
import { installPostgres, initCluster, startPostgres, stopPostgres, ensureDatabase } from './postgres.mjs'
import { installRedis, startRedis, stopRedis } from './redis.mjs'
import { installBackend, startBackend, stopBackend } from './backend.mjs'
import { ensureUpstream } from './upstream.mjs'
import { createProgress } from './progress.mjs'
import {
  abortDownloads,
  isAborted,
  loadEnvFiles,
  log,
  parseArgs,
  setDownloadProgressSink,
  setLogSink,
  suppressBatchPrompt,
  waitForPort,
  writeJson,
  prepareStackDir,
} from './util.mjs'

const args = parseArgs()
const env = loadEnvFiles(ROOT)

// 三种运行模式互斥，后者优先，便于在 .env 之外临时覆盖
const onlyBackend = Boolean(args['backend-only'])
const onlyFrontend = Boolean(args['frontend-only'] || args['skip-devstack'])
const withBackend = !onlyFrontend && !args['no-backend']

/**
 * 安装阶段：四件事互不依赖，全部并行。
 *
 * initCluster 依赖 installPostgres 的解压结果（要 initdb 二进制），
 * 所以 PG 下完就立刻 initdb——与另外三个下载仍然重叠。
 */
async function prepareStack(progress, { force = false } = {}) {
  assertDevstackPath()
  await prepareStackDir(PATHS.devstack)

  for (const name of ['PostgreSQL', 'Redis', '后端', '上游仓库']) progress.add(name)

  // 任意一个失败都要让整体失败；用 allSettled 拿到全部结果，报第一个错误
  const tasks = [
    ['PostgreSQL', () => installPostgres({ force }).then(() => initCluster({ force }))],
    ['Redis', () => installRedis({ force })],
    ['后端', () => installBackend({ force })],
    ['上游仓库', () => ensureUpstream({ force })],
  ]
  const results = await Promise.allSettled(
    tasks.map(async ([name, run]) => {
      progress.update(name, { detail: '进行中…' })
      try {
        await run()
        progress.done(name, '就绪')
      } catch (err) {
        progress.fail(name, err instanceof Error ? err.message : String(err))
        throw err
      }
    }),
  )
  const failed = results.find((r) => r.status === 'rejected')
  if (failed && failed.status === 'rejected') throw failed.reason

  writeJson(PATHS.manifest, {
    installedAt: new Date().toISOString(),
    ports: DEFAULT_PORTS,
    platform: process.platform,
    arch: process.arch,
  })
}

/**
 * 启动阶段：PostgreSQL 与 Redis 并行启动，两者就绪后并行启动后端与前端。
 */
async function startStack(progress, { withBackend: needBackend = true } = {}) {
  progress.add('PostgreSQL', '')
  progress.add('Redis', '')
  await Promise.all([
    (async () => {
      progress.update('PostgreSQL', { detail: '启动中…' })
      await startPostgres()
      progress.done('PostgreSQL', '已启动')
    })(),
    (async () => {
      progress.update('Redis', { detail: '启动中…' })
      await startRedis()
      progress.done('Redis', '已启动')
    })(),
  ])
  await ensureDatabase()
  if (needBackend) {
    progress.add('后端', '')
    progress.update('后端', { detail: '启动中…' })
    await startBackend()
    progress.done('后端', '已就绪 → http://127.0.0.1:' + DEFAULT_PORTS.backend)
  }
}

async function shutdown() {
  log.step('正在停止开发环境…')
  await stopBackend()
  await stopRedis()
  await stopPostgres()
  log.ok('已全部停止')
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
    progress.update('前端', {
      detail: '预编译首屏 ' + (i + 1) + '/' + urls.length,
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
 * 启动 vite；返回 Promise，前端退出时 resolve 退出码。
 * onReady 在前端预热完成后调用（用于收掉进度条）。
 */
function startVite(progress, onReady) {
  const vitePort = Number(env.VITE_DEV_PORT || DEFAULT_PORTS.frontend)

  const viteBin = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  if (!existsSync(viteBin)) {
    log.err('找不到 vite，请先运行 pnpm install')
    return Promise.resolve(1)
  }
  progress.add('前端', '')
  progress.update('前端', { detail: '启动 vite…' })
  return new Promise((resolvePromise) => {
    const vite = spawn(
      process.execPath,
      [viteBin, '--port', String(vitePort), '--strictPort'],
      { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } },
    )
    // vite 自己会打印地址；这里把它转给进度条，避免冲掉任务列表
    vite.stdout.on('data', (d) => {
      for (const line of d.toString().split(/\r?\n/)) {
        if (line.trim()) progress.logAbove('  ' + line.trim())
      }
    })
    vite.stderr.on('data', (d) => {
      for (const line of d.toString().split(/\r?\n/)) {
        if (line.trim()) progress.logAbove('  ' + line.trim())
      }
    })
    vite.on('error', (err) => {
      progress.fail('前端', err.message)
      resolvePromise(1)
    })
    // 端口一就绪就预热首屏；完成后才收进度条，让用户看到「真的可以打开了」
    void (async () => {
      if (await waitForPort(vitePort, { timeoutMs: 60000, label: '前端' })) {
        const { ok, total, ms } = await warmupFrontend(progress, vitePort)
        progress.done(
          '前端',
          '就绪 → http://localhost:' + vitePort + '（首屏已预热 ' + ok + '/' + total + '，' + ms + 'ms）',
        )
      } else {
        progress.fail('前端', '端口 ' + vitePort + ' 未就绪')
      }
      if (onReady) onReady()
    })()
    vite.on('close', (code, signal) => {
      // 被信号终止（Ctrl+C / 外部 kill）属于正常收尾，不要报失败
      resolvePromise(signal ? 0 : (code ?? 0))
    })
  })
}

async function main() {
  const progress = createProgress({ title: '启动开发环境' })
  progress.start()
  // 日志走进度条上方，下载进度喂给任务条
  setLogSink((line) => progress.logAbove(line))
  setDownloadProgressSink(({ label, percent, detail }) => {
    // 下载标签形如 "Redis 5.0.14.1"，映射回任务名
    const name = label.startsWith('Redis') ? 'Redis' : label.startsWith('后端') ? '后端' : label.startsWith('PostgreSQL') ? 'PostgreSQL' : null
    if (name) progress.update(name, { percent: percent ?? undefined, detail })
  })
  const stopProgress = () => {
    setDownloadProgressSink(null)
    setLogSink(null)
    progress.stop()
  }

  try {
    if (onlyFrontend) {
      const code = await startVite(progress, stopProgress)
      return gracefulExit(code)
    }

    await prepareStack(progress, { force: Boolean(args.force) })
    if (isAborted()) {
      stopProgress()
      return gracefulExit(0)
    }

    // 只起后端：起完就打印地址并常驻（Ctrl+C 一起停）
    if (onlyBackend) {
      await startStack(progress, { withBackend: true })
      stopProgress()
      log.ok('后端已就绪 → http://127.0.0.1:' + DEFAULT_PORTS.backend)
      log.dim('只启动了后端（--backend-only）；前端请另开终端跑 pnpm dev:web')
      // 常驻等信号，别让进程立刻退出把服务带停
      await new Promise(() => {})
      return
    }

    // 默认：先起数据库/Redis，然后**前后端并行**
    await startStack(progress, { withBackend })
    if (isAborted()) {
      stopProgress()
      return gracefulExit(0)
    }

    const code = await startVite(progress, stopProgress)
    gracefulExit(code)
  } catch (err) {
    stopProgress()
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
