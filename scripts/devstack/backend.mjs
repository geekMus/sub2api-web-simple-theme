/**
 * scripts/devstack/backend.mjs —— 项目内自包含后端
 * ===============================================
 *
 * 后端二进制来自上游 GitHub Release，放在 `.devstack/backend/`；
 * 配置与数据都在这个目录下，用 `DATA_DIR` 指向它，完全不碰系统任何路径。
 */

import { randomBytes } from 'node:crypto'
import { existsSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_PORTS, PATHS, exe } from './paths.mjs'
import { backendBinary, backendSource } from './registry.mjs'
import { POSTGRES_CONN } from './postgres.mjs'
import { REDIS_CONN } from './redis.mjs'
import { capture, ensureDir, extract, fileSize, log, run, waitForPort } from './util.mjs'

function normalizeLayout() {
  if (existsSync(backendBinary())) return
  for (const entry of readdirSync(PATHS.backend, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const candidate = join(PATHS.backend, entry.name)
    if (existsSync(join(candidate, exe('sub2api')))) {
      for (const child of readdirSync(candidate)) {
        renameSync(join(candidate, child), join(PATHS.backend, child))
      }
      rmSync(candidate, { recursive: true, force: true })
      return
    }
  }
}

export async function installBackend({ force = false } = {}) {
  if (!force && existsSync(backendBinary())) {
    log.ok('后端已安装')
    return
  }
  const src = backendSource()
  if (!src) throw new Error('当前平台没有可用的后端分发：' + process.platform)

  log.step('安装后端 ' + src.version)
  const archive = join(PATHS.cache, src.archive)
  if (!existsSync(archive) || fileSize(archive) === 0) {
    const { download } = await import('./util.mjs')
    await download(src.url, archive, { label: '后端 ' + src.version })
  } else {
    log.dim('复用缓存 ' + src.archive)
  }
  rmSync(PATHS.backend, { recursive: true, force: true })
  ensureDir(PATHS.backend)
  await extract(archive, PATHS.backend)
  normalizeLayout()
  if (!existsSync(backendBinary())) throw new Error('解压后找不到 sub2api 可执行文件')
  log.ok('后端安装完成')
}

/** 生成 config.yaml —— 指向项目内的 PG / Redis */
export function writeConfig({ jwtSecret } = {}) {
  const secret = jwtSecret || randomSecret()
  const config = [
    'server:',
    '  host: 127.0.0.1',
    '  port: ' + DEFAULT_PORTS.backend,
    '  mode: debug',
    'database:',
    '  host: ' + POSTGRES_CONN.host,
    '  port: ' + POSTGRES_CONN.port,
    '  user: ' + POSTGRES_CONN.user,
    '  password: ' + POSTGRES_CONN.password,
    '  dbname: ' + POSTGRES_CONN.dbname,
    '  sslmode: disable',
    'redis:',
    '  host: ' + REDIS_CONN.host,
    '  port: ' + REDIS_CONN.port,
    '  username: ""',
    '  password: ""',
    '  db: 0',
    '  enable_tls: false',
    'jwt:',
    '  secret: ' + secret,
    '  expire_hour: 24',
    'default:',
    '  user_concurrency: 5',
    '  user_balance: 0',
    '  api_key_prefix: sk-',
    '  rate_multiplier: 1',
    'timezone: Asia/Shanghai',
    '',
  ].join('\n')
  ensureDir(PATHS.backend)
  writeFileSync(join(PATHS.backend, 'config.yaml'), config)
  ensureDir(join(PATHS.backend, 'data'))
  ensureDir(join(PATHS.backend, 'logs'))
  // 注意：这里不能写 .installed 标记。后端的 NeedsSetup() 以「没有 .installed」判定首次运行，
  // 只有首次运行才会执行 AUTO_SETUP 建表和建管理员；提前写标记会导致库是空的却跳过初始化。
  log.ok('后端配置已生成')
}

function randomSecret() {
  return randomBytes(32).toString('hex')
}

let backendProcess = null

/**
 * 首次初始化：用一个一次性进程跑完后端自带的 AUTO_SETUP，
 * 建表 + 建管理员，然后退出。成功后会写出 config.yaml 与 .installed。
 */
async function runFirstTimeSetup() {
  log.step('首次初始化：建表 + 创建管理员')
  const { spawnSync } = await import('node:child_process')
  const { openSync } = await import('node:fs')
  const out = openSync(join(PATHS.logs, 'backend.log'), 'a')
  const result = spawnSync(backendBinary(), [], {
    cwd: PATHS.backend,
    stdio: ['ignore', out, out],
    timeout: 180000,
    env: setupEnv(),
  })
  if (result.error) {
    throw new Error('初始化进程启动失败：' + result.error.message)
  }
  if (!existsSync(join(PATHS.backend, 'config.yaml'))) {
    throw new Error('首次初始化未生成 config.yaml，请查看 .devstack/logs/backend.log')
  }
  log.ok('初始化完成，管理员：' + DEFAULT_ADMIN.email)
}

/** 首次初始化用的环境变量（与常驻服务一致） */
function setupEnv() {
  return {
    ...process.env,
    DATA_DIR: PATHS.backend,
    AUTO_SETUP: 'true',
    DATABASE_HOST: POSTGRES_CONN.host,
    DATABASE_PORT: String(POSTGRES_CONN.port),
    DATABASE_USER: POSTGRES_CONN.user,
    DATABASE_PASSWORD: POSTGRES_CONN.password,
    DATABASE_DBNAME: POSTGRES_CONN.dbname,
    DATABASE_SSLMODE: POSTGRES_CONN.sslmode,
    REDIS_HOST: REDIS_CONN.host,
    REDIS_PORT: String(REDIS_CONN.port),
    ADMIN_EMAIL: DEFAULT_ADMIN.email,
    ADMIN_PASSWORD: DEFAULT_ADMIN.password,
    SERVER_HOST: '127.0.0.1',
    SERVER_PORT: String(DEFAULT_PORTS.backend),
    TZ: 'Asia/Shanghai',
  }
}

/** 默认管理员账号（仅本地开发用，可在 .env 覆盖） */
export const DEFAULT_ADMIN = {
  email: process.env.STACK_ADMIN_EMAIL || 'admin@local.test',
  password: process.env.STACK_ADMIN_PASSWORD || 'admin12345',
}

export async function startBackend({ env = {}, timeoutMs = 90000 } = {}) {
  if (await waitForPort(DEFAULT_PORTS.backend, { timeoutMs: 800 })) {
    log.ok('后端已在运行（端口 ' + DEFAULT_PORTS.backend + '）')
    return
  }
  // 首次启动（没有 config.yaml 也没有 .installed）时，先同步跑一次初始化：
  // 后端的 NeedsSetup() 以「config.yaml 不存在」判定首次运行，只有首次运行才会
  // 执行 AUTO_SETUP 建表 + 建管理员。用独立的一次性进程跑，确保初始化完整落盘后
  // 再启动常驻服务（后台 spawn 时初始化可能被父进程生命周期打断）。
  const firstRun = !existsSync(join(PATHS.backend, 'config.yaml')) && !existsSync(join(PATHS.backend, '.installed'))
  if (firstRun) {
    await runFirstTimeSetup()
  }

  ensureDir(PATHS.logs)
  const logFile = join(PATHS.logs, 'backend.log')
  log.step('启动后端（端口 ' + DEFAULT_PORTS.backend + '）')

  const { spawn } = await import('node:child_process')
  const { openSync } = await import('node:fs')
  const out = openSync(logFile, 'a')
  backendProcess = spawn(backendBinary(), [], {
    cwd: PATHS.backend,
    stdio: ['ignore', out, out],
    env: { ...setupEnv(), ...env },
    // 分离进程组：父进程（pnpm dev）退出后后端仍可独立存活，便于单独调试
    detached: true,
  })
  backendProcess.unref()
  backendProcess.on('error', (err) => log.err('后端启动失败：' + err.message))

  const ready = await waitForPort(DEFAULT_PORTS.backend, { timeoutMs, label: '后端' })
  if (!ready) {
    log.err('后端启动超时，日志：' + logFile)
    throw new Error('后端启动超时')
  }
  if (firstRun) {
    // 自动初始化会写出自己的 config.yaml 与 .installed，稍等落盘
    await new Promise((r) => setTimeout(r, 1500))
    log.ok('后端已启动并完成首次初始化 → http://127.0.0.1:' + DEFAULT_PORTS.backend)
  } else {
    log.ok('后端已启动 → http://127.0.0.1:' + DEFAULT_PORTS.backend)
  }
}

export async function stopBackend() {
  if (!(await waitForPort(DEFAULT_PORTS.backend, { timeoutMs: 600 }))) {
    log.dim('后端未运行')
    return
  }
  log.step('停止后端')
  if (backendProcess) {
    try {
      backendProcess.kill()
    } catch {
      /* ignore */
    }
    backendProcess = null
  }
  log.ok('后端已停止')
}
