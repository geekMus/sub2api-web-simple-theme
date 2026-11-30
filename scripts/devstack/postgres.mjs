/**
 * scripts/devstack/postgres.mjs —— 项目内自包含 PostgreSQL
 * =======================================================
 *
 * 二进制装在 `.devstack/postgres/`，数据目录是 `.devstack/postgres-data/`。
 * 不碰系统已装的 PostgreSQL，端口默认 55432 避免冲突。
 *
 * 关键点：
 * - initdb 用 `--auth=trust` 且只监听 127.0.0.1，本机开发场景无需密码管理；
 * - Windows 上 initdb / pg_ctl 不能用管理员权限跑，也不需要；
 * - 数据目录存在即视为已初始化，不重复 initdb。
 */

import { existsSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_PORTS, PATHS, exe, isWindows } from './paths.mjs'
import { postgresBinary, postgresSource } from './registry.mjs'
import { capture, ensureDir, extract, fileSize, log, readJson, run, waitForPort, writeJson } from './util.mjs'

const PG_USER = 'sub2api'
const PG_DB = 'sub2api'
const PG_PASSWORD = 'sub2api'

/** 所有 PG 可执行文件都从实际 bin 目录取（项目内或系统） */
function pgBin(name) {
  const dir = resolvePgBin()
  if (!dir) throw new Error('找不到 PostgreSQL 可执行文件，请先安装 PostgreSQL 或运行 pnpm devstack install')
  return join(dir, exe(name))
}

function pgCtlBinary() {
  return pgBin('pg_ctl')
}

/** 解压后目录可能多一层（pgsql/ 或 postgresql-16.x/），归一化成 `.devstack/postgres/bin` */
function normalizeLayout() {
  if (existsSync(join(PATHS.postgres, 'bin', exe('postgres')))) return
  for (const entry of readdirSync(PATHS.postgres, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const candidate = join(PATHS.postgres, entry.name)
    if (existsSync(join(candidate, 'bin', exe('postgres')))) {
      // 把子目录内容上移一层
      for (const child of readdirSync(candidate)) {
        renameSync(join(candidate, child), join(PATHS.postgres, child))
      }
      rmSync(candidate, { recursive: true, force: true })
      return
    }
  }
}

/**
 * 在系统里找已安装的 PostgreSQL（bin 目录）。
 * 顺序：环境变量 STACK_PG_BIN → PATH 里的 postgres → 常见安装位置。
 * 找到就复用，不重复下载。
 */
function findSystemPostgres() {
  const candidates = []
  if (process.env.STACK_PG_BIN) candidates.push(process.env.STACK_PG_BIN)

  // PATH 里查找
  const pathDirs = (process.env.PATH || '').split(isWindows ? ';' : ':').filter(Boolean)
  for (const dir of pathDirs) {
    if (existsSync(join(dir, exe('postgres')))) candidates.push(dir)
  }
  // 常见位置
  if (isWindows) {
    candidates.push('C:\\Program Files\\PostgreSQL\\16\\bin')
    candidates.push('C:\\Program Files\\PostgreSQL\\17\\bin')
    candidates.push('C:\\Program Files\\PostgreSQL\\15\\bin')
    candidates.push('D:\\Env\\pgsql\\bin')
  } else if (process.platform === 'darwin') {
    candidates.push('/opt/homebrew/opt/postgresql@16/bin')
    candidates.push('/usr/local/opt/postgresql@16/bin')
    candidates.push('/Applications/Postgres.app/Contents/Versions/latest/bin')
  } else {
    candidates.push('/usr/lib/postgresql/16/bin')
    candidates.push('/usr/lib/postgresql/17/bin')
    candidates.push('/usr/pgsql-16/bin')
  }

  for (const dir of candidates) {
    if (!dir) continue
    if (existsSync(join(dir, exe('postgres'))) && existsSync(join(dir, exe('initdb')))) return dir
  }
  return null
}

/** 解析实际要用的 PG bin 目录：项目内优先，其次系统已装 */
export function resolvePgBin() {
  const local = join(PATHS.postgres, 'bin')
  if (existsSync(join(local, exe('postgres')))) return local
  return findSystemPostgres()
}

/** 安装 PostgreSQL：优先复用系统已装，没有才下载 */
export async function installPostgres({ force = false } = {}) {
  if (!force) {
    const systemBin = findSystemPostgres()
    if (systemBin) {
      log.ok('复用系统已安装的 PostgreSQL → ' + systemBin)
      return
    }
    if (existsSync(postgresBinary())) {
      log.ok('PostgreSQL 已安装（项目内）')
      return
    }
  }
  log.step('系统未检测到 PostgreSQL，下载便携版到项目内')
  const src = postgresSource()
  if (!src) throw new Error('当前平台没有可用的 PostgreSQL 分发：' + process.platform)
  if (src.unsupported) {
    throw new Error(
      'macOS / Linux 暂无免编译的 PostgreSQL 便携包。请用系统包管理器安装（brew install postgresql@16 / apt install postgresql-16），' +
        '或把二进制放到 ' + PATHS.postgres + '/bin/ 下。',
    )
  }

  log.step('安装 PostgreSQL ' + src.version)
  const archive = join(PATHS.cache, src.archive)
  if (!existsSync(archive) || fileSize(archive) === 0) {
    const { download } = await import('./util.mjs')
    await download(src.url, archive, { label: 'PostgreSQL ' + src.version })
  } else {
    log.dim('复用缓存 ' + src.archive)
  }
  rmSync(PATHS.postgres, { recursive: true, force: true })
  ensureDir(PATHS.postgres)
  await extract(archive, PATHS.postgres)
  normalizeLayout()
  if (!existsSync(postgresBinary())) throw new Error('解压后找不到 postgres 可执行文件')
  log.ok('PostgreSQL 安装完成')
}

/** 数据目录是否已初始化 */
export function isInitialized() {
  return existsSync(join(PATHS.postgresData, 'PG_VERSION'))
}

/** 初始化数据库集群 */
export async function initCluster({ force = false } = {}) {
  if (isInitialized() && !force) {
    log.ok('数据库集群已初始化')
    return
  }
  if (force) rmSync(PATHS.postgresData, { recursive: true, force: true })
  // initdb 要求目标目录为空或不存在，所以先不建目录，密码文件放临时位置
  rmSync(PATHS.postgresData, { recursive: true, force: true })
  log.step('初始化数据库集群 → ' + PATHS.postgresData)

  ensureDir(PATHS.cache)
  const pwFile = join(PATHS.cache, '.pg-pw.tmp')
  writeFileSync(pwFile, PG_PASSWORD + '\n')
  const code = await run(pgBin('initdb'), [
    '-D', PATHS.postgresData,
    '-U', PG_USER,
    '--pwfile', pwFile,
    '--auth-host=scram-sha-256',
    '--auth-local=trust',
    '--encoding=UTF8',
    '--locale=C',
  ])
  rmSync(pwFile, { force: true })
  if (code !== 0) throw new Error('initdb 失败')

  // 只监听本机，端口用非默认值避免与系统 PG 冲突
  const confPath = join(PATHS.postgresData, 'postgresql.conf')
  const extra = [
    '',
    '# ---- devstack 自动生成 ----',
    "listen_addresses = '127.0.0.1'",
    'port = ' + DEFAULT_PORTS.postgres,
    "unix_socket_directories = ''",
    'max_connections = 50',
    // Windows 上 shared_buffers 过大或路径过长会触发共享内存映射失败（错误 1314），
    // 开发场景用较小值即可；dynamic_shared_memory_type=windows 显式指定。
    'shared_buffers = 32MB',
    'dynamic_shared_memory_type = windows',
    'fsync = off',
    'synchronous_commit = off',
    'full_page_writes = off',
  ].join('\n')
  writeFileSync(confPath, extra, { flag: 'a' })

  log.ok('数据库集群初始化完成')
}

/** 集群是否正在运行（能连上端口即视为运行） */
export async function isRunning() {
  return waitForPort(DEFAULT_PORTS.postgres, { timeoutMs: 800 })
}

/** 启动 PostgreSQL */
export async function startPostgres({ timeoutMs = 60000 } = {}) {
  if (await isRunning()) {
    log.ok('PostgreSQL 已在运行（端口 ' + DEFAULT_PORTS.postgres + '）')
    return
  }
  ensureDir(PATHS.logs)
  const logFile = join(PATHS.logs, 'postgres.log')
  log.step('启动 PostgreSQL（端口 ' + DEFAULT_PORTS.postgres + '）')

  const code = await run(pgCtlBinary(), [
    '-D', PATHS.postgresData,
    '-l', logFile,
    '-o', '-p ' + DEFAULT_PORTS.postgres,
    'start',
  ])
  if (code !== 0) throw new Error('pg_ctl start 失败，见 ' + logFile)

  const ready = await waitForPort(DEFAULT_PORTS.postgres, { timeoutMs, label: 'PostgreSQL' })
  if (!ready) throw new Error('PostgreSQL 启动超时，见 ' + logFile)
  log.ok('PostgreSQL 已启动')
}

/** 停止 PostgreSQL */
export async function stopPostgres() {
  if (!(await isRunning())) {
    log.dim('PostgreSQL 未运行')
    return
  }
  log.step('停止 PostgreSQL')
  const code = await run(pgCtlBinary(), ['-D', PATHS.postgresData, '-m', 'fast', 'stop'])
  if (code !== 0) log.warn('pg_ctl stop 返回非 0，可能已停止')
  else log.ok('PostgreSQL 已停止')
}

/** 确保业务数据库存在 */
export async function ensureDatabase() {
  // 密码走环境变量，避免命令行明文；Windows 上 psql 不接受交互式输入
  const env = {
    ...process.env,
    PGHOST: '127.0.0.1',
    PGPORT: String(DEFAULT_PORTS.postgres),
    PGUSER: PG_USER,
    PGPASSWORD: PG_PASSWORD,
    PGCONNECT_TIMEOUT: '5',
  }
  const args = ['-h', '127.0.0.1', '-p', String(DEFAULT_PORTS.postgres), '-U', PG_USER, '-d', 'postgres', '-tAc',
    "SELECT 1 FROM pg_database WHERE datname='" + PG_DB + "'"]

  const check = await capture(pgBin('psql'), args, { env })
  if ((check.stdout || '').trim() === '1') {
    log.ok('数据库 ' + PG_DB + ' 已存在')
    return
  }
  if (check.code !== 0) {
    log.warn('查询数据库列表失败：' + (check.stderr || '').trim().slice(0, 200))
  }

  log.step('创建数据库 ' + PG_DB)
  const created = await capture(pgBin('createdb'), ['-h', '127.0.0.1', '-p', String(DEFAULT_PORTS.postgres), '-U', PG_USER, PG_DB], { env })
  if (created.code !== 0) {
    // 并发/已存在时不视为失败
    if (/already exists/i.test(created.stderr || '')) {
      log.ok('数据库 ' + PG_DB + ' 已存在')
      return
    }
    throw new Error('创建数据库失败：' + (created.stderr || '').trim().slice(0, 200))
  }
  log.ok('数据库 ' + PG_DB + ' 创建完成')
}

export const POSTGRES_CONN = {
  host: '127.0.0.1',
  port: DEFAULT_PORTS.postgres,
  user: PG_USER,
  password: PG_PASSWORD,
  dbname: PG_DB,
  sslmode: 'disable',
}
