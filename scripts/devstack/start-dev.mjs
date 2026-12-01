#!/usr/bin/env node
/**
 * scripts/devstack/start-dev.mjs —— 一键启动完整开发环境
 * ======================================================
 *
 * `pnpm dev` 实际跑的就是这个脚本：
 *   1. 检测并安装 .devstack（上游仓库 / PostgreSQL / Redis / 后端）——**四件事并行**；
 *   2. 启动 PostgreSQL、Redis（**并行**），两者就绪后启动后端；
 *   3. **等后端就绪**后再启动 vite 前端（前端 /api 要反代到后端，先起前端只会白屏）；
 *   4. Ctrl+C 或前端退出时，把后端 / Redis / PostgreSQL 一起停掉。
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
import { abortDownloads, isAborted, loadEnvFiles, log, parseArgs, suppressBatchPrompt, writeJson, prepareStackDir } from './util.mjs'

const args = parseArgs()
const env = loadEnvFiles(ROOT)

// 三种运行模式互斥，后者优先，便于在 .env 之外临时覆盖
const onlyBackend = Boolean(args['backend-only'])
const onlyFrontend = Boolean(args['frontend-only'] || args['skip-devstack'])
const withBackend = !onlyFrontend && !args['no-backend']

/**
 * 安装阶段：四件事互不依赖，全部并行。
 *
 * 注意 initCluster 依赖 installPostgres 的解压结果（要 initdb 二进制），
 * 所以先并行跑「PG 下载 / Redis / 后端 / 上游」，PG 下完再立刻 initdb——
 * initdb 与另外三个下载仍然重叠。
 */
async function prepareStack({ force = false } = {}) {
  assertDevstackPath()
  log.step('准备自包含开发栈 → ' + PATHS.devstack)
  await prepareStackDir(PATHS.devstack)

  // 先把三个互不依赖的下载并行起来
  const redisTask = installRedis({ force })
  const backendTask = installBackend({ force })
  const upstreamTask = ensureUpstream({ force })
  const postgresTask = installPostgres({ force })

  // PG 一解压完就立刻 initdb，不等另外三个下载收尾
  const clusterTask = postgresTask.then(() => initCluster({ force }))

  // 任意一个失败都要让整体失败；用 allSettled 拿到全部结果，报第一个错误
  const results = await Promise.allSettled([clusterTask, redisTask, backendTask, upstreamTask])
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
 * 启动阶段：PostgreSQL 与 Redis 并行启动，两者都就绪后才启动后端
 * （后端连库连缓存，早起只会反复重试）。
 */
async function startStack({ withBackend: needBackend = true } = {}) {
  await Promise.all([startPostgres(), startRedis()])
  await ensureDatabase()
  if (needBackend) {
    // 同 index.mjs：不预生成 config.yaml，让后端走首次初始化
    await startBackend()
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

/** 启动 vite 前端；返回 Promise，前端退出时 resolve 退出码 */
function startVite() {
  const vitePort = Number(env.VITE_DEV_PORT || DEFAULT_PORTS.frontend)
  log.step('启动前端 → http://localhost:' + vitePort)

  const viteBin = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  if (!existsSync(viteBin)) {
    log.err('找不到 vite，请先运行 pnpm install')
    return Promise.resolve(1)
  }
  return new Promise((resolvePromise) => {
    const vite = spawn(
      process.execPath,
      [viteBin, '--port', String(vitePort), '--strictPort'],
      { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } },
    )
    vite.on('error', (err) => {
      log.err('前端启动失败：' + err.message)
      resolvePromise(1)
    })
    vite.on('close', (code, signal) => {
      // 被信号终止（Ctrl+C / 外部 kill）属于正常收尾，不要报失败
      resolvePromise(signal ? 0 : (code ?? 0))
    })
  })
}

async function main() {
  // --frontend-only / --skip-devstack：不碰开发栈，直接起 vite
  if (onlyFrontend) {
    return gracefulExit(await startVite())
  }

  await prepareStack({ force: Boolean(args.force) })
  if (isAborted()) return gracefulExit(0)

  // 只起后端：起完就打印地址并常驻（Ctrl+C 一起停）
  if (onlyBackend) {
    await startStack({ withBackend: true })
    log.ok('后端已就绪 → http://127.0.0.1:' + DEFAULT_PORTS.backend)
    log.dim('只启动了后端（--backend-only）；前端请另开终端跑 pnpm dev:web')
    // 常驻等信号，别让进程立刻退出把服务带停
    await new Promise(() => {})
    return
  }

  // 默认 / --no-backend：先后端（如需要），**后端就绪后**再起前端
  await startStack({ withBackend })
  if (isAborted()) return gracefulExit(0)

  const code = await startVite()
  gracefulExit(code)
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
