/**
 * scripts/devstack/backend.mjs —— 项目自带的后端
 * ============================================
 *
 * 后端二进制来自上游 GitHub Release，放在 `.devstack/backend/`；配置与数据都在这个目录下
 * （`DATA_DIR` 指向它），完全不碰系统任何路径。
 *
 * 首次启动时后端自己会做初始化：`NeedsSetup()` 以「config.yaml 不存在」判定首次运行，
 * 于是执行 AUTO_SETUP（建表 + 建管理员）并写出自己的 config.yaml。因此这里**不要**
 * 提前生成配置——提前生成会让它跳过初始化，出现「库是空的但接口全 503」。
 */

import { existsSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_PORTS, PATHS, exe } from './paths.mjs'
import { backendBinary, backendSource } from './registry.mjs'
import { githubUrls } from './mirrors.mjs'
import { POSTGRES_CONN } from './postgres.mjs'
import { REDIS_CONN } from './redis.mjs'
import { ensureDir, extract, fileSize, log, waitForPort } from './util.mjs'

/** 默认管理员账号（固定密码，仅本地开发用；可在 .env 覆盖，只在首次初始化生效） */
export const DEFAULT_ADMIN = {
  email: process.env.STACK_ADMIN_EMAIL || 'admin@local.test',
  password: process.env.STACK_ADMIN_PASSWORD || 'admin123456',
}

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
    log.ok('后端已安装（项目内）')
    return
  }
  const src = backendSource()
  if (!src) throw new Error('当前平台没有可用的后端分发：' + process.platform + '/' + process.arch)

  log.step('安装后端 ' + src.version)
  const archive = join(PATHS.cache, src.archive)
  if (!existsSync(archive) || fileSize(archive) === 0) {
    const { download } = await import('./util.mjs')
    await download(githubUrls(src.url), archive, { label: '后端 ' + src.version })
  } else {
    log.dim('复用缓存 ' + src.archive)
  }
  rmSync(PATHS.backend, { recursive: true, force: true })
  ensureDir(PATHS.backend)
  await extract(archive, PATHS.backend)
  normalizeLayout()
  if (!existsSync(backendBinary())) throw new Error('解压后找不到 sub2api 可执行文件')
  log.ok('后端安装完成（项目内）')
}

/** 后端启动环境：指向项目内的 PG / Redis，首次运行带上 AUTO_SETUP 需要的管理员信息 */
function backendEnv() {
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

let backendProcess = null

export async function startBackend({ timeoutMs = 180000 } = {}) {
  if (await waitForPort(DEFAULT_PORTS.backend, { timeoutMs: 800, quiet: true })) {
    log.ok('后端已在运行（端口 ' + DEFAULT_PORTS.backend + '）')
    return
  }
  ensureDir(PATHS.logs)
  ensureDir(join(PATHS.backend, 'data'))
  const logFile = join(PATHS.logs, 'backend.log')
  const firstRun = !existsSync(join(PATHS.backend, 'config.yaml')) && !existsSync(join(PATHS.backend, '.installed'))
  log.step(firstRun ? '启动后端（首次运行：自动建表 + 创建管理员）' : '启动后端（端口 ' + DEFAULT_PORTS.backend + '）')

  const { spawn } = await import('node:child_process')
  const { openSync } = await import('node:fs')
  const out = openSync(logFile, 'a')
  backendProcess = spawn(backendBinary(), [], {
    cwd: PATHS.backend,
    stdio: ['ignore', out, out],
    env: backendEnv(),
    detached: true,
  })
  backendProcess.on('error', (err) => log.err('后端启动失败：' + err.message))
  backendProcess.unref()

  const ready = await waitForPort(DEFAULT_PORTS.backend, { timeoutMs, label: '后端' })
  if (!ready) {
    try {
      const { readFileSync } = await import('node:fs')
      const tail = readFileSync(logFile, 'utf8').trim().split(/\r?\n/).slice(-12).join('\n')
      log.err('后端启动超时，日志尾部：')
      console.error(tail)
    } catch {
      log.err('后端启动超时，日志：' + logFile)
    }
    throw new Error('后端启动超时')
  }
  if (firstRun) {
    log.ok('后端已启动（首次初始化完成）')
    // AUTO_SETUP 只建管理员，这里再补一个普通用户，方便直接登录用户端调试
    const { seedDevUsers, printSeedAccounts } = await import('./seed-users.mjs')
    await seedDevUsers({ baseUrl: 'http://127.0.0.1:' + DEFAULT_PORTS.backend })
    log.step('开发账号（首次初始化已写入数据库）：')
    printSeedAccounts()
  } else {
    log.ok('后端已启动 → http://127.0.0.1:' + DEFAULT_PORTS.backend)
  }
}

export async function stopBackend() {
  if (!(await waitForPort(DEFAULT_PORTS.backend, { timeoutMs: 600, quiet: true }))) {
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
