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

import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_PORTS, PATHS, exe, getPort } from './paths.mjs'
import { backendBinary, backendSource } from './registry.mjs'
import { githubUrls } from './mirrors.mjs'
import { postgresConn } from './postgres.mjs'
import { redisConn } from './redis.mjs'
import { ensureDir, extract, fileSize, isPortBusy, log, waitForPort } from './util.mjs'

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

/**
 * 后端启动环境：指向项目内的 PG / Redis。
 *
 * setup=true 时**不带** AUTO_SETUP / ADMIN_*：后端首次运行会停在安装向导，
 * 由开发者自己在 /setup 里走一遍初始化，devstack 不创建任何账号。
 */
function backendEnv({ setup = false } = {}) {
  const db = postgresConn()
  const cache = redisConn()
  const env = {
    ...process.env,
    DATA_DIR: PATHS.backend,
    DATABASE_HOST: db.host,
    DATABASE_PORT: String(db.port),
    DATABASE_USER: db.user,
    DATABASE_PASSWORD: db.password,
    DATABASE_DBNAME: db.dbname,
    DATABASE_SSLMODE: db.sslmode,
    REDIS_HOST: cache.host,
    REDIS_PORT: String(cache.port),
    SERVER_HOST: '127.0.0.1',
    SERVER_PORT: String(getPort('backend')),
    TZ: 'Asia/Shanghai',
  }
  if (setup) {
    // 清掉外部 shell / .env 里可能残留的自动建号配置，否则向导不会出现
    delete env.AUTO_SETUP
    delete env.ADMIN_EMAIL
    delete env.ADMIN_PASSWORD
  } else {
    env.AUTO_SETUP = 'true'
    env.ADMIN_EMAIL = DEFAULT_ADMIN.email
    env.ADMIN_PASSWORD = DEFAULT_ADMIN.password
  }
  return env
}

let backendProcess = null

export async function startBackend({ timeoutMs = 180000, setup = false } = {}) {
  if (await waitForPort(getPort('backend'), { timeoutMs: 800, quiet: true })) {
    log.ok('后端已在运行（端口 ' + getPort('backend') + '）')
    return
  }
  // config.yaml 里记着数据库 / 缓存 / 自身端口；端口顺延过就必须同步，否则后端连错地方
  syncConfigPorts()
  ensureDir(PATHS.logs)
  ensureDir(join(PATHS.backend, 'data'))
  const logFile = join(PATHS.logs, 'backend.log')
  // 安装向导模式不算「首次运行」：不自动建表、不预置账号，一切交给向导
  const firstRun =
    !setup && !existsSync(join(PATHS.backend, 'config.yaml')) && !existsSync(join(PATHS.backend, '.installed'))
  log.step(
    setup
      ? '启动后端（安装向导模式：不创建任何账号）'
      : firstRun
        ? '启动后端（首次运行：自动建表 + 创建管理员）'
        : '启动后端（端口 ' + getPort('backend') + '）',
  )

  const { spawn } = await import('node:child_process')
  const { openSync } = await import('node:fs')
  const out = openSync(logFile, 'a')
  backendProcess = spawn(backendBinary(), [], {
    cwd: PATHS.backend,
    stdio: ['ignore', out, out],
    env: backendEnv({ setup }),
    detached: true,
  })
  backendProcess.on('error', (err) => log.err('后端启动失败：' + err.message))
  backendProcess.unref()

  const ready = await waitForPort(getPort('backend'), { timeoutMs, label: '后端' })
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
    await seedDevUsers({ baseUrl: 'http://127.0.0.1:' + getPort('backend') })
    log.step('开发账号（首次初始化已写入数据库）：')
    printSeedAccounts()
  } else {
    log.ok('后端已启动 → http://127.0.0.1:' + getPort('backend'))
  }
}

export async function stopBackend() {
  if (!(await waitForPort(getPort('backend'), { timeoutMs: 600, quiet: true }))) {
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

/** 是否还停在「需要走安装向导」的状态（config.yaml 与 .installed 都不存在） */
export function isSetupPending() {
  return !existsSync(join(PATHS.backend, 'config.yaml')) && !existsSync(join(PATHS.backend, '.installed'))
}

/**
 * 安装向导地址。
 *
 * 必须从**后端自己的端口**打开：向导页面由后端内嵌前端提供，页面里的 /assets/** 也由后端发；
 * 走 vite 的 3000 端口会因为 /assets 没有代理而白屏。
 */
export function setupWizardUrl() {
  return 'http://127.0.0.1:' + getPort('backend') + '/setup'
}

/**
 * 把 config.yaml 里的 database / redis / server 端口同步成当前实际端口。
 *
 * 后端以「config.yaml 存在」判定已初始化，所以端口顺延后它仍会读旧端口去连库；
 * 这里只改那几行 port，其余（jwt.secret 等）原样保留。
 * 文件不存在（还没初始化）时什么都不做。
 */
export function syncConfigPorts() {
  const file = join(PATHS.backend, 'config.yaml')
  if (!existsSync(file)) return false
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return false
  }
  const db = postgresConn()
  const cache = redisConn()
  const targets = {
    database: db.port,
    redis: cache.port,
    server: getPort('backend'),
  }

  let changed = false
  const lines = text.split(/\r?\n/)
  let section = null
  for (let i = 0; i < lines.length; i += 1) {
    const top = lines[i].match(/^([A-Za-z_]+):\s*$/)
    if (top) {
      section = top[1]
      continue
    }
    if (!section || !(section in targets)) continue
    const m = lines[i].match(/^(\s+)port:\s*(\d+)\s*$/)
    if (!m) continue
    const want = String(targets[section])
    if (m[2] === want) continue
    lines[i] = m[1] + 'port: ' + want
    changed = true
  }
  if (!changed) return false
  try {
    writeFileSync(file, lines.join('\n'))
    log.dim('已同步 config.yaml 端口（database ' + db.port + ' / redis ' + cache.port + ' / server ' + getPort('backend') + '）')
  } catch {
    return false
  }
  return true
}

/**
 * 等待开发者完成安装向导。
 *
 * 向导写盘顺序是 config.yaml → .installed，所以 .installed 出现即表示配置已完整。
 * 不设超时：开发者可能慢慢填，Ctrl+C 由 start-dev 的信号处理收尾。
 */
export async function waitForSetupComplete({ pollMs = 500 } = {}) {
  const lock = join(PATHS.backend, '.installed')
  while (!existsSync(lock)) {
    await new Promise((r) => setTimeout(r, pollMs))
  }
  return true
}

/** 等端口释放（重启时避免和旧进程抢端口） */
async function waitForPortFree(port, { timeoutMs = 15000 } = {}) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    if (!(await isPortBusy(port))) return true
    await new Promise((r) => setTimeout(r, 300))
  }
  return false
}

/**
 * 重启后端。
 *
 * 为什么需要：向导的 /setup/install 会调 sysutil.RestartServiceAsync()，
 * 但那个实现只在 systemd（Linux）下真的退出重启；Windows / macOS 上只打一行日志，
 * 进程仍停在 **setup server**（只有 /setup/* 路由，没有 /api/v1），前端会一直 404。
 * 所以由 devstack 替它重启，把后端从「向导模式」换成「正常模式」。
 */
export async function restartBackend({ setup = false } = {}) {
  // 先等一会儿：install 的响应要先送到浏览器，再动进程
  await new Promise((r) => setTimeout(r, 1200))
  await stopBackend()
  if (!(await waitForPortFree(getPort('backend')))) {
    throw new Error('后端端口 ' + getPort('backend') + ' 未被释放，无法重启')
  }
  await startBackend({ setup })
}
