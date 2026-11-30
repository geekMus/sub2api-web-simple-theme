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
import { DEFAULT_PORTS, PATHS, ROOT, devstackNotice } from './paths.mjs'
import { installPostgres, initCluster, startPostgres, stopPostgres, ensureDatabase } from './postgres.mjs'
import { installRedis, startRedis, stopRedis } from './redis.mjs'
import { installBackend, startBackend, stopBackend } from './backend.mjs'
import { ensureUpstream } from './upstream.mjs'
import { loadEnvFiles, log, parseArgs, writeJson, prepareStackDir } from './util.mjs'

const args = parseArgs()
const env = loadEnvFiles(ROOT)

async function prepareStack({ force = false } = {}) {
  const notice = devstackNotice()
  if (notice) log.warn(notice)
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
  try {
    await shutdown()
  } catch (err) {
    log.warn('停止服务时出错：' + (err instanceof Error ? err.message : String(err)))
  }
  process.exit(code)
}

for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => {
    gracefulExit(0)
  })
}

async function main() {
  if (!args['skip-devstack']) {
    await prepareStack({ force: Boolean(args.force) })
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
  log.err(err instanceof Error ? err.message : String(err))
  gracefulExit(1)
})
