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
import { setTimeout as delay } from 'node:timers/promises'
import { PATHS, exe, getPort } from './paths.mjs'
import { backendBinary, backendSource } from './registry.mjs'
import { githubUrls } from './mirrors.mjs'
import { postgresConn } from './postgres.mjs'
import { redisConn } from './redis.mjs'
import { createService } from './service-process.mjs'
import { ensureDir, extract, fileSize, isPortBusy, log } from './util.mjs'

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

const backend = createService('backend', '后端')

export async function startBackend({ timeoutMs = 180000, setup = false, signal, onOutput, onExit } = {}) {
  signal?.throwIfAborted()
  const port = getPort('backend')
  if (await isPortBusy(port)) throw new Error('后端固定端口 ' + port + ' 已被占用')
  signal?.throwIfAborted()
  syncConfigPorts()
  ensureDir(PATHS.logs)
  ensureDir(join(PATHS.backend, 'data'))
  const firstRun = !setup && isSetupPending()
  log.step(
    setup
      ? '启动后端（安装向导模式：不创建任何账号）'
      : firstRun
        ? '启动后端（首次运行：自动建表 + 创建管理员）'
        : '启动后端（端口 ' + port + '）',
  )

  await backend.start({
    command: backendBinary(),
    cwd: PATHS.backend,
    env: backendEnv({ setup }),
    logFile: join(PATHS.logs, 'backend.log'),
    signal,
    onOutput,
    onExit,
    timeoutMs,
    readyPattern: /Server started on |Setup wizard available at http:\/\//,
    isReady: () => isPortBusy(port),
    async afterReady(startupSignal) {
      // The backend logs its address before ListenAndServe reports any bind failure.
      await delay(100, undefined, { signal: startupSignal })
      if (!firstRun) return
      // AUTO_SETUP 只建管理员，这里再补一个普通用户，方便直接登录用户端调试
      const { seedDevUsers, printSeedAccounts } = await import('./seed-users.mjs')
      startupSignal.throwIfAborted()
      await seedDevUsers({ baseUrl: 'http://127.0.0.1:' + port })
      startupSignal.throwIfAborted()
      log.step('开发账号（首次初始化已写入数据库）：')
      printSeedAccounts()
    },
  })
  log.ok('后端已启动 → http://127.0.0.1:' + port)
}

export async function stopBackend() {
  await backend.stop()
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
 * 后端以「config.yaml 存在」判定已初始化，所以从旧版端口迁移时它仍会读旧端口去连库；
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
 */
export async function waitForSetupComplete({ pollMs = 500, signal } = {}) {
  const lock = join(PATHS.backend, '.installed')
  while (!existsSync(lock)) {
    await delay(pollMs, undefined, { signal })
  }
  signal?.throwIfAborted()
  return true
}

/**
 * 重启后端。
 *
 * 为什么需要：向导的 /setup/install 会调 sysutil.RestartServiceAsync()，
 * 但那个实现只在 systemd（Linux）下真的退出重启；Windows / macOS 上只打一行日志，
 * 进程仍停在 **setup server**（只有 /setup/* 路由，没有 /api/v1），前端会一直 404。
 * 所以由 devstack 替它重启，把后端从「向导模式」换成「正常模式」。
 */
export async function restartBackend(options = {}) {
  const { signal } = options
  // 先等一会儿：install 的响应要先送到浏览器，再动进程
  await delay(1200, undefined, { signal })
  await stopBackend()
  signal?.throwIfAborted()
  await startBackend(options)
}
