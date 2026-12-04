/**
 * scripts/devstack/backend.ts —— 项目自带的后端
 * ============================================
 *
 * 后端二进制来自上游 GitHub Release，放在 .devstack/backend/，
 * 配置与数据也在这个目录（DATA_DIR 指向它），不碰系统任何路径。
 *
 * 首次启动由后端自己初始化：NeedsSetup() 以「config.yaml 不存在」判定首次运行。
 * - 默认：带 AUTO_SETUP + ADMIN_*，自动建表并创建管理员；
 * - Setup 模式（STACK_SETUP=1）：清掉 AUTO_SETUP / ADMIN_*，后端停在 /setup
 *   安装向导，不自动创建任何账号，由开发者自己完成初始化。
 * 因此这里**不要**提前生成 config.yaml——那会让后端跳过初始化。
 */

import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { PATHS, exe, getPort } from './paths.ts'
import { backendBinary, backendSource } from './registry.ts'
import { githubUrls } from './mirrors.ts'
import { postgresConn } from './postgres.ts'
import { redisConn } from './redis.ts'
import { createService } from './process.ts'
import { download, ensureDir, extract, fileSize, isPortBusy, log, verifyFileSha256 } from './util.ts'
import type { ServiceOptions } from './types.ts'

/** start*() 只接收 ServiceOptions 的取消/日志/超时子集（command 等由各服务自己构造） */
type ServiceStartOptions = Pick<ServiceOptions, 'timeoutMs' | 'signal' | 'onOutput' | 'onExit'>

/** 默认管理员（固定值，仅本地开发；只在首次初始化生效） */
export const DEFAULT_ADMIN = {
  email: 'admin@local.com',
  password: 'pw000000',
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

export async function installBackend({ force = false }: { force?: boolean } = {}) {
  if (!force && existsSync(backendBinary())) return
  const src = backendSource()
  if (!src) throw new Error('当前平台没有可用的后端分发：' + process.platform + '/' + process.arch)

  const archive = join(PATHS.cache, src.archive)
  if (existsSync(archive) && fileSize(archive) > 0 && src.sha256 && !verifyFileSha256(archive, src.sha256)) {
    log.dim('缓存校验失败，重新下载 ' + src.archive)
    rmSync(archive, { force: true })
  }
  if (!existsSync(archive) || fileSize(archive) === 0) {
    await download(githubUrls(src.url), archive, { label: '后端 ' + src.version, sha256: src.sha256 })
  } else {
    log.dim('复用缓存 ' + src.archive)
  }
  rmSync(PATHS.backend, { recursive: true, force: true })
  ensureDir(PATHS.backend)
  await extract(archive, PATHS.backend)
  normalizeLayout()
  if (!existsSync(backendBinary())) throw new Error('解压后找不到 sub2api 可执行文件')
}

/** 后端启动环境：指向项目内 PG / Redis；setup=true 时不带任何自动建号配置 */
function backendEnv({ setup = false }: { setup?: boolean } = {}): NodeJS.ProcessEnv {
  const db = postgresConn()
  const cache = redisConn()
  const env: NodeJS.ProcessEnv = {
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

/**
 * 启动后端。首次初始化（非 setup）完成后自动预置开发账号：
 * 管理员（AUTO_SETUP 建的）+ 普通用户 + USD 演示用户（全页面数据）。
 */
export async function startBackend({ timeoutMs = 180000, setup = false, signal, onOutput, onExit }: ServiceStartOptions & { setup?: boolean } = {}) {
  signal?.throwIfAborted()
  const port = getPort('backend')
  if (await isPortBusy(port)) throw new Error('后端固定端口 ' + port + ' 已被占用')
  signal?.throwIfAborted()
  syncConfigPorts()
  ensureDir(PATHS.logs)
  ensureDir(join(PATHS.backend, 'data'))
  const firstRun = !setup && isSetupPending()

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
    async afterReady(startupSignal: AbortSignal) {
      // 后端先打印地址再真正 bind，稍等一拍确认没有 bind 失败
      await delay(100, undefined, { signal: startupSignal })
      if (!firstRun) return
      const { seedDevUsers } = await import('./seed-users.ts')
      startupSignal.throwIfAborted()
      await seedDevUsers({ baseUrl: 'http://127.0.0.1:' + port })
    },
  })
}

export async function stopBackend() {
  await backend.stop()
}

/** 是否停在「需要走安装向导」的状态（config.yaml 与 .installed 都不存在） */
export function isSetupPending() {
  return !existsSync(join(PATHS.backend, 'config.yaml')) && !existsSync(join(PATHS.backend, '.installed'))
}

/**
 * 安装向导地址。必须从后端自己的端口打开：页面与 /assets/** 由后端内嵌前端提供，
 * 走 vite 的 3000 端口会因 /assets 没有代理而白屏。
 */
export function setupWizardUrl() {
  return 'http://127.0.0.1:' + getPort('backend') + '/setup'
}

/**
 * 把 config.yaml 的 database / redis / server 端口同步成当前契约端口。
 * 只改那几行 port，其余（jwt.secret 等）原样保留；文件不存在时什么都不做。
 */
export function syncConfigPorts(): boolean {
  const file = join(PATHS.backend, 'config.yaml')
  if (!existsSync(file)) return false
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return false
  }
  const targets: Record<string, number> = {
    database: postgresConn().port,
    redis: redisConn().port,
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
  } catch {
    return false
  }
  return true
}

/** 等待开发者完成安装向导（写盘顺序 config.yaml → .installed，后者出现即完整） */
export async function waitForSetupComplete({ pollMs = 500, signal }: { pollMs?: number; signal?: AbortSignal } = {}): Promise<boolean> {
  const lock = join(PATHS.backend, '.installed')
  while (!existsSync(lock)) {
    await delay(pollMs, undefined, { signal })
  }
  signal?.throwIfAborted()
  return true
}

/**
 * 向导完成后重启后端到正常模式。
 * 后端 /setup/install 调用的 RestartServiceAsync 只在 systemd 下真的重启；
 * Windows / macOS 上进程仍停在 setup server（没有 /api/v1），由 devstack 代劳。
 */
export async function restartBackend(options: ServiceStartOptions = {}): Promise<void> {
  const { signal } = options
  await delay(1200, undefined, { signal })
  await stopBackend()
  signal?.throwIfAborted()
  await startBackend(options)
}
