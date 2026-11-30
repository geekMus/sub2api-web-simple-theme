#!/usr/bin/env node
/**
 * scripts/devstack/start-dev.mjs —— 一键启动完整开发环境
 * ======================================================
 *
 * `pnpm dev` 实际跑的就是这个脚本：
 *   1. 检测并安装 .devstack（上游仓库 / PostgreSQL / Redis / 后端）；
 *   2. 启动 PostgreSQL、Redis、后端；
 *   3. 启动 vite 前端；
 *   4. Ctrl+C 或前端退出时，把后端 / Redis / PostgreSQL 一起停掉。
 *
 * 参数：
 *   --no-backend     只起数据库与 Redis，不起后端（前端连你指定的 VITE_DEV_PROXY_TARGET）
 *   --force          强制重新下载安装
 *   --skip-devstack  只起 vite（等同 pnpm dev:web）
 */

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_PORTS, PATHS, ROOT, assertDevstackPath } from './paths.mjs'
import { installPostgres, initCluster, startPostgres, stopPostgres, ensureDatabase } from './postgres.mjs'
import { installRedis, startRedis, stopRedis } from './redis.mjs'
import { installBackend, startBackend, stopBackend } from './backend.mjs'
import { ensureUpstream } from './upstream.mjs'
import { abortDownloads, isAborted, loadEnvFiles, log, parseArgs, writeJson, prepareStackDir } from './util.mjs'

const args = parseArgs()
const env = loadEnvFiles(ROOT)

async function prepareStack({ force = false } = {}) {
  assertDevstackPath()
  log.step('准备自包含开发栈 → ' + PATHS.devstack)
  await prepareStackDir(PATHS.devstack)
  await installPostgres({ force })
  await initCluster({ force })
  await installRedis({ force })
  await installBackend({ force })
  await ensureUpstream({ force })
  writeJson(PATHS.manifest, {
    installedAt: new Date().toISOString(),
    ports: DEFAULT_PORTS,
    platform: process.platform,
    arch: process.arch,
  })
}

async function startStack({ withBackend = true } = {}) {
  await startPostgres()
  await ensureDatabase()
  await startRedis()
  if (withBackend) {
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
  process.exit(code)
}

for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => {
    // 第二次 Ctrl+C：不再等收尾，直接退
    if (shuttingDown) {
      abortDownloads('已取消（Ctrl+C）')
      process.exit(130)
    }
    gracefulExit(0)
  })
}

async function main() {
  if (!args['skip-devstack']) {
    await prepareStack({ force: Boolean(args.force) })
    if (isAborted()) return gracefulExit(0)
    await startStack({ withBackend: !args['no-backend'] })
  }

  const vitePort = Number(env.VITE_DEV_PORT || DEFAULT_PORTS.frontend)
  log.step('启动前端 → http://localhost:' + vitePort)

  const viteBin = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  if (!existsSync(viteBin)) {
    log.err('找不到 vite，请先运行 pnpm install')
    return gracefulExit(1)
  }
  const vite = spawn(
    process.execPath,
    [viteBin, '--port', String(vitePort), '--strictPort'],
    { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } },
  )
  vite.on('error', (err) => {
    log.err('前端启动失败：' + err.message)
    gracefulExit(1)
  })
  vite.on('close', (code, signal) => {
    // 被信号终止（Ctrl+C / 外部 kill）属于正常收尾，不要报失败
    gracefulExit(signal ? 0 : (code ?? 0))
  })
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
