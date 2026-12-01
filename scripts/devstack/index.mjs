#!/usr/bin/env node
/**
 * scripts/devstack/index.mjs —— 自包含开发栈的统一入口
 * =====================================================
 *
 * 所有运行时依赖（PostgreSQL / Redis / 后端）都装在项目根目录的 `.devstack/`，
 * 首次运行自动下载安装，之后直接复用。开发者电脑只需要 Node >= 20，
 * 不需要预装数据库、后端，也不需要 git。
 *
 * 上游源码（`frontend/src` 快照）不在这里装：`src/upstream/**` 已入库，跑起来用不到它，
 * 只有 sync-upstream / check-kernel-drift 会按需拉取。
 *
 * 用法：
 *   node scripts/devstack/index.mjs install     # 只安装依赖（下载 + 初始化数据库）
 *   node scripts/devstack/index.mjs start       # 安装（如需要）+ 启动全部服务
 *   node scripts/devstack/index.mjs stop        # 停止全部服务
 *   node scripts/devstack/index.mjs status      # 查看各服务状态
 *   node scripts/devstack/index.mjs reset       # 清空数据库与数据（保留二进制）
 *   node scripts/devstack/index.mjs clean       # 删除整个 .devstack
 *
 * 参数：
 *   --no-backend    只起数据库与 Redis，不起后端
 *   --setup         安装向导模式：不创建任何账号，先在 /setup 走一遍初始化
 *   --force         强制重新下载/安装
 *
 * 安装/启动流程与 `pnpm dev` 共用 lifecycle.mjs，所以同样是**并行**的、
 * 同样有进度条（首次安装和后续启动都一样）。
 */

import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { PATHS, devstackPathError, assertDevstackPath, getPort } from './paths.mjs'
import { startPostgres, stopPostgres, isRunning as pgRunning } from './postgres.mjs'
import { stopRedis, isRunning as redisRunning } from './redis.mjs'
import { isSetupPending, restartBackend, setupWizardUrl, stopBackend, waitForSetupComplete } from './backend.mjs'
import { createProgress } from './progress.mjs'
import { prepareStack, startStack, attachProgress, stopStack } from './lifecycle.mjs'
import { log, parseArgs, waitForPort, fail, applyEnvFiles, setLogSink, setDownloadProgressSink } from './util.mjs'

const args = parseArgs()
// .env / .env.local 里的 STACK_* 配置要先读进来，检测逻辑才看得到
applyEnvFiles(PATHS.root)

/**
 * 用进度条包住一段流程；结束后收掉进度条。
 * 非 TTY 时进度条自动降级成逐行日志，所以这里不需要分支。
 */
async function withProgress(title, fn) {
  const progress = createProgress({ title })
  progress.start()
  const detach = attachProgress(progress, setLogSink, setDownloadProgressSink)
  try {
    return await fn(progress)
  } finally {
    detach()
    progress.stop()
  }
}

async function install({ force = false } = {}) {
  await withProgress('安装开发栈', async (progress) => {
    await prepareStack(progress, { force })
    log.ok('开发栈安装完成')
  })
}

async function start({ withBackend = true, setup = false } = {}) {
  await withProgress('启动开发栈', async (progress) => {
    await prepareStack(progress, {})
    await startStack(progress, { withBackend, setup })
    if (setup) await runSetupIfPending(progress)
  })
  printStatus()
}

/**
 * 安装向导模式：等开发者在 /setup 走完，再替后端重启到正常模式。
 *
 * 后端 `/setup/install` 只会在 systemd（Linux）下真的退出重启，
 * Windows / macOS 上进程仍停在 setup server（没有 /api/v1），所以这里代劳。
 */
async function runSetupIfPending(progress) {
  if (!isSetupPending()) {
    log.dim('检测到已初始化过，跳过安装向导')
    return
  }
  progress.add('setup')
  progress.update('setup', { detail: '等待 /setup 完成' })
  log.ok('安装向导：' + setupWizardUrl())
  log.dim('不会创建任何账号；数据库 sub2api/sub2api/postgres，缓存 127.0.0.1:' + getPort('redis'))
  await waitForSetupComplete()
  progress.done('setup', '已初始化')

  progress.add('backend')
  progress.update('backend', { detail: '重启到正常模式' })
  await restartBackend({ setup: false })
  progress.done('backend', 'port ' + getPort('backend'))
  log.ok('后端已重启到正常模式（/api/v1 可用）')
}

async function stop() {
  await stopStack()
  log.ok('全部服务已停止')
}

async function printStatus() {
  const pg = await pgRunning()
  const rd = await redisRunning()
  const be = await waitForPort(getPort('backend'), { timeoutMs: 700, quiet: true })
  console.log('')
  console.log('  服务状态')
  console.log('  ' + (pg ? '●' : '○') + ' PostgreSQL  http://127.0.0.1:' + getPort('postgres') + (pg ? '' : '  (未运行)'))
  console.log('  ' + (rd ? '●' : '○') + ' Redis       127.0.0.1:' + getPort('redis') + (rd ? '' : '  (未运行)'))
  console.log('  ' + (be ? '●' : '○') + ' 后端        http://127.0.0.1:' + getPort('backend') + (be ? '' : '  (未运行)'))
  console.log('')
}

/**
 * 诊断：只检测不安装，输出每个组件会被「复用」还是「下载」。
 * 用于排查「为什么它没复用我装好的 PG / Redis」。
 */
async function doctor() {
  const { postgresBinary, redisBinary, backendBinary } = await import('./registry.mjs')

  const line = (label, value) => console.log('  ' + label.padEnd(12) + value)
  console.log('')
  console.log('开发栈诊断（只检测，不下载）')
  console.log('')
  line('平台', process.platform + ' / ' + process.arch)
  line('Node', process.version)
  line('目录', PATHS.devstack + (existsSync(PATHS.devstack) ? '' : '（尚未创建）'))
  const pathError = devstackPathError()
  if (pathError) line('路径检查', '不可用：目录含非 ASCII 字符，PostgreSQL 无法初始化')

  line('PostgreSQL', existsSync(postgresBinary())
    ? '已安装（项目内）：' + PATHS.postgres
    : '将下载便携版（约 22MB）')

  line('Redis', existsSync(redisBinary())
    ? '已安装（项目内）：' + PATHS.redis
    : process.platform === 'win32'
      ? '将下载便携版（约 12MB）'
      : '当前平台无预编译包，将使用系统 redis-server')

  line('后端', existsSync(backendBinary()) ? '已安装' : '将下载（约 40MB）')

  const { describeMirrors } = await import('./mirrors.mjs')
  for (const item of describeMirrors()) line('下载源', item)

  // 上游源码只是快照（按需拉取），pnpm dev 不需要它
  const snapshotFile = join(PATHS.upstream, '.snapshot.json')
  let snapshotLabel = '未拉取（sync:upstream / check:kernel 时按需拉取，约 14MB）'
  if (existsSync(snapshotFile)) {
    try {
      const meta = JSON.parse(readFileSync(snapshotFile, 'utf8'))
      const lock = JSON.parse(readFileSync(PATHS.lockFile, 'utf8'))
      snapshotLabel =
        '已拉取 ' + String(meta.ref).slice(0, 8) + (meta.ref === lock.ref ? '' : '（与 lock 不一致）') + '：' + PATHS.upstream
    } catch {
      snapshotLabel = '已拉取（元信息损坏）：' + PATHS.upstream
    }
  }
  line('上游源码', snapshotLabel)

  const pgData = join(PATHS.postgresData, 'PG_VERSION')
  line('数据库数据', existsSync(pgData) ? '已初始化：' + PATHS.postgresData : '尚未初始化（首次启动会 initdb）')
  console.log('')
  console.log('  数据库与 Redis 始终使用项目自带的一份，端口固定（PG 55432 / Redis 56379），不与系统服务冲突。')
  console.log('')
}

/**
 * 重置数据库与数据。
 *
 * 关键：必须**连 config.yaml 一起删掉**。后端以「config.yaml 不存在」判定首次运行，
 * 只删数据目录的话，后端会以为已经初始化过，跳过 AUTO_SETUP，结果库是空的、
 * 账号也没重建，表现为「登录不上 / 接口全 503」。
 */
async function reset() {
  log.step('重置数据库与数据')
  await stop()
  rmSync(PATHS.postgresData, { recursive: true, force: true })
  rmSync(PATHS.redisData, { recursive: true, force: true })
  rmSync(PATHS.backend + '/data', { recursive: true, force: true })
  rmSync(join(PATHS.backend, 'config.yaml'), { force: true })
  rmSync(join(PATHS.backend, '.installed'), { force: true })
  // 端口解析结果也一起清掉：下次启动重新挑一组干净端口
  rmSync(PATHS.portsFile, { force: true })
  log.ok('已清空（二进制保留，下次 start 会重新初始化并重建开发账号）')
}

async function clean() {
  log.step('删除 .devstack（含所有二进制与数据）')
  await stop()
  // Windows 上进程刚退出时文件句柄可能还没释放，重试几次再放弃
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      rmSync(PATHS.devstack, { recursive: true, force: true })
      log.ok('已删除')
      return
    } catch (err) {
      if (attempt === 5) {
        log.warn('删除未完成（可能有进程仍占用文件）：' + (err instanceof Error ? err.message : String(err)))
        log.dim('请关闭占用该目录的程序后重试，或手动删除 ' + PATHS.devstack)
        return
      }
      await new Promise((r) => setTimeout(r, 1500))
    }
  }
}

const command = process.argv[2] || 'start'
try {
  switch (command) {
    case 'install':
      await install({ force: Boolean(args.force) })
      break
    case 'start':
      await start({ withBackend: !args['no-backend'], setup: Boolean(args.setup) && !args['no-backend'] })
      break
    case 'stop':
      await stop()
      break
    case 'status':
      await printStatus()
      break
    case 'doctor':
      await doctor()
      break
    case 'reset':
      await reset()
      break
    case 'clean':
      await clean()
      break
    case 'help':
    case '--help':
    case '-h':
      console.log('用法：node scripts/devstack/index.mjs <install|start|stop|status|doctor|reset|clean>')
      break
    default:
      fail('未知命令：' + command)
  }
  // 这些命令都是一次性动作：后台服务已 detach，父进程要主动退出，
  // 否则 Windows 上子进程句柄会让命令行一直挂着不返回。
  process.exit(0)
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}
