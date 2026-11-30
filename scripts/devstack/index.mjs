#!/usr/bin/env node
/**
 * scripts/devstack/index.mjs —— 自包含开发栈的统一入口
 * =====================================================
 *
 * 所有运行时依赖（上游仓库 / PostgreSQL / Redis / 后端）都装在项目根目录的
 * `.devstack/`，首次运行自动下载安装，之后直接复用。开发者电脑只需要
 * Node >= 20 和 git，不需要预装数据库或后端。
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
 *   --force         强制重新下载/安装
 */

import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_PORTS, PATHS, DEVSTACK_INFO, devstackNotice } from './paths.mjs'
import { installPostgres, initCluster, startPostgres, stopPostgres, ensureDatabase, isInitialized, isRunning as pgRunning } from './postgres.mjs'
import { installRedis, startRedis, stopRedis, isRunning as redisRunning } from './redis.mjs'
import { installBackend, startBackend, stopBackend } from './backend.mjs'
import { ensureUpstream } from './upstream.mjs'
import { log, parseArgs, readJson, waitForPort, writeJson, fail, applyEnvFiles, prepareStackDir } from './util.mjs'

const args = parseArgs()
// .env / .env.local 里的 STACK_* 配置要先读进来，检测逻辑才看得到
applyEnvFiles(PATHS.root)

async function install({ force = false } = {}) {
  const notice = devstackNotice()
  if (notice) log.warn(notice)
  log.step('准备自包含开发栈 → ' + PATHS.devstack)
  await prepareStackDir(PATHS.devstack)
  await installPostgres({ force })
  await initCluster({ force })
  await installRedis({ force })
  await installBackend({ force })
  if (!existsSync(PATHS.lockFile)) log.warn('缺少 upstream.lock.json，跳过上游仓库')
  else await ensureUpstream({ force })

  writeJson(PATHS.manifest, {
    installedAt: new Date().toISOString(),
    ports: DEFAULT_PORTS,
    platform: process.platform,
    arch: process.arch,
  })
  log.ok('开发栈安装完成')
}

async function start({ withBackend = true } = {}) {
  await install()
  await startPostgres()
  await ensureDatabase()
  await startRedis()
  if (withBackend) {
    // 不要在这里预生成 config.yaml：后端以「config.yaml 不存在」判定首次运行，
    // 首次运行才会执行 AUTO_SETUP 建表建管理员。startBackend 内部会处理。
    await startBackend()
  }
  printStatus()
}

async function stop() {
  await stopBackend()
  await stopRedis()
  await stopPostgres()
  log.ok('全部服务已停止')
}

async function printStatus() {
  const pg = await pgRunning()
  const rd = await redisRunning()
  const be = await waitForPort(DEFAULT_PORTS.backend, { timeoutMs: 700 })
  console.log('')
  console.log('  服务状态')
  console.log('  ' + (pg ? '●' : '○') + ' PostgreSQL  http://127.0.0.1:' + DEFAULT_PORTS.postgres + (pg ? '' : '  (未运行)'))
  console.log('  ' + (rd ? '●' : '○') + ' Redis       127.0.0.1:' + DEFAULT_PORTS.redis + (rd ? '' : '  (未运行)'))
  console.log('  ' + (be ? '●' : '○') + ' 后端        http://127.0.0.1:' + DEFAULT_PORTS.backend + (be ? '' : '  (未运行)'))
  console.log('')
}

/**
 * 诊断：只检测不安装，输出每个组件会被「复用」还是「下载」。
 * 用于排查「为什么它没复用我装好的 PG / Redis」。
 */
async function doctor() {
  const { postgresBinary, redisBinary, backendBinary } = await import('./registry.mjs')
  const { existsSync } = await import('node:fs')

  const line = (label, value) => console.log('  ' + label.padEnd(12) + value)
  console.log('')
  console.log('开发栈诊断（只检测，不下载）')
  console.log('')
  line('平台', process.platform + ' / ' + process.arch)
  line('Node', process.version)
  line('目录', PATHS.devstack + (existsSync(PATHS.devstack) ? '' : '（尚未创建）'))
  if (DEVSTACK_INFO.relocated) {
    line('目录说明', '项目路径含非 ASCII 字符，已改到上面这个目录（PostgreSQL 不支持非 ASCII 路径）')
  }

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

  const upstreamHead = join(PATHS.upstream, '.git')
  line('上游仓库', existsSync(upstreamHead) ? '已克隆：' + PATHS.upstream : '将克隆（按 upstream.lock.json）')

  const pgData = join(PATHS.postgresData, 'PG_VERSION')
  line('数据库数据', existsSync(pgData) ? '已初始化：' + PATHS.postgresData : '尚未初始化（首次启动会 initdb）')
  console.log('')
  console.log('  数据库与 Redis 始终使用项目自带的一份，端口固定（PG 55432 / Redis 56379），不与系统服务冲突。')
  console.log('')
}

async function reset() {
  log.step('重置数据库与数据')
  await stop()
  rmSync(PATHS.postgresData, { recursive: true, force: true })
  rmSync(PATHS.redisData, { recursive: true, force: true })
  rmSync(PATHS.backend + '/data', { recursive: true, force: true })
  log.ok('已清空（二进制保留，下次 start 会重新初始化）')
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
      await start({ withBackend: !args['no-backend'] })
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
