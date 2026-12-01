/**
 * scripts/devstack/postgres.mjs —— 项目自带的 PostgreSQL
 * =====================================================
 *
 * 二进制下载到 `.devstack/postgres/`，数据目录 `.devstack/postgres-data/`。
 * **始终使用项目自带的这一份**，不探测也不复用系统已装的 PostgreSQL：
 * - 端口固定 55432，不碰系统的 5432，天然不冲突；
 * - 版本固定（16.9），数据目录与二进制永远匹配，不会出现「系统升级 PG 后起不来」；
 * - 换机器/换系统都不改变行为，四种场景（装过/没装/后来装/后来卸）表现一致。
 */

import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PATHS, exe, getPort, isAsciiPath } from './paths.mjs'
import { postgresBinary, postgresSource } from './registry.mjs'
import { mavenUrls } from './mirrors.mjs'
import { createService, runControlCommand } from './service-process.mjs'
import { capture, ensureDir, extract, fileSize, log } from './util.mjs'

const PG_USER = 'sub2api'
/**
 * 用 initdb 自带的 postgres 库，不额外 CREATE DATABASE：
 * zonky 便携包只含 initdb / pg_ctl / postgres，不含 psql / createdb。
 * 这个集群由我们自己 initdb 出来（数据在 .devstack/postgres-data），用默认库不会污染别人。
 */
const PG_DB = 'postgres'
const PG_PASSWORD = 'sub2api'

function pgBin(name) {
  return join(PATHS.postgres, 'bin', exe(name))
}

/** 解压后目录可能多一层，归一化成 `.devstack/postgres/bin` */
function normalizeLayout() {
  if (existsSync(join(PATHS.postgres, 'bin', exe('postgres')))) return
  for (const entry of readdirSync(PATHS.postgres, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const candidate = join(PATHS.postgres, entry.name)
    if (existsSync(join(candidate, 'bin', exe('postgres')))) {
      for (const child of readdirSync(candidate)) {
        renameSync(join(candidate, child), join(PATHS.postgres, child))
      }
      rmSync(candidate, { recursive: true, force: true })
      return
    }
  }
}

/** 安装 PostgreSQL（下载 + 两次解压，始终装到项目内） */
export async function installPostgres({ force = false } = {}) {
  if (!force && existsSync(postgresBinary())) {
    log.ok('PostgreSQL 已安装（项目内）')
    return
  }
  const src = postgresSource()
  if (!src) throw new Error('当前平台没有可用的 PostgreSQL 分发：' + process.platform + '/' + process.arch)

  log.step('安装 PostgreSQL ' + src.version)
  const archive = join(PATHS.cache, src.archive)
  if (!existsSync(archive) || fileSize(archive) === 0) {
    const { download } = await import('./util.mjs')
    await download(mavenUrls(src.url), archive, { label: 'PostgreSQL ' + src.version })
  } else {
    log.dim('复用缓存 ' + src.archive)
  }

  rmSync(PATHS.postgres, { recursive: true, force: true })
  ensureDir(PATHS.postgres)
  if (src.kind === 'jar+xz') {
    // zonky 包是 jar（zip）里套一层 .txz，需要两次解压
    const stage = join(PATHS.cache, 'pg-stage')
    rmSync(stage, { recursive: true, force: true })
    ensureDir(stage)
    await extract(archive, stage)
    let member = src.member
    if (!existsSync(join(stage, member))) {
      const found = readdirSync(stage).find((f) => f.endsWith('.txz'))
      if (found) member = found
    }
    if (!existsSync(join(stage, member))) throw new Error('PostgreSQL 包内找不到 .txz：' + member)
    await extract(join(stage, member), PATHS.postgres)
    rmSync(stage, { recursive: true, force: true })
  } else {
    await extract(archive, PATHS.postgres)
  }

  normalizeLayout()
  if (!existsSync(postgresBinary())) throw new Error('解压后找不到 postgres 可执行文件')
  log.ok('PostgreSQL 安装完成（项目内）')
}

/** 数据目录是否已初始化 */
export function isInitialized() {
  return existsSync(join(PATHS.postgresData, 'PG_VERSION'))
}

/** 初始化数据库集群（只改监听地址与端口，其余用 initdb 默认值） */
export async function initCluster({ force = false } = {}) {
  if (isInitialized() && !force) {
    log.ok('数据库集群已初始化')
    return
  }
  // initdb 要求目标目录为空或不存在
  rmSync(PATHS.postgresData, { recursive: true, force: true })
  log.step('初始化数据库集群 → ' + PATHS.postgresData)

  ensureDir(PATHS.cache)
  const pwFile = join(PATHS.cache, '.pg-pw.tmp')
  writeFileSync(pwFile, PG_PASSWORD + '\n')
  try {
    const result = await capture(pgBin('initdb'), [
      '-D', PATHS.postgresData,
      '-U', PG_USER,
      '--pwfile', pwFile,
      '--auth-host=scram-sha-256',
      '--auth-local=trust',
      '--encoding=UTF8',
      '--locale=C',
    ], { cancelOnShutdown: true })
    if (result.code !== 0) {
      const tail = (result.stdout + result.stderr)
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .slice(-6)
        .join('\n')
      const hint = isAsciiPath(PATHS.devstack)
        ? ''
        : '\n提示：开发栈目录含非 ASCII 字符，PostgreSQL 无法在此初始化；' +
          '请把项目放到纯 ASCII 路径，或用 STACK_DIR 指定一个纯 ASCII 目录。'
      throw new Error('initdb 失败' + (tail ? '：\n' + tail : '') + hint)
    }

    // 只加最小必要配置：监听本机 + 我们的端口。其余保持默认，
    // 额外调 shared_buffers / fsync 等参数在部分 Windows 机器上会触发共享内存错误 1314。
    const conf = [
      '',
      '# ---- devstack 自动生成 ----',
      "listen_addresses = '127.0.0.1'",
      'port = ' + getPort('postgres'),
      "unix_socket_directories = ''",
    ].join('\n')
    writeFileSync(join(PATHS.postgresData, 'postgresql.conf'), conf, { flag: 'a' })
  } catch (error) {
    // initdb 会提前写入 PG_VERSION，清掉本次未完成的数据目录后才能重试。
    rmSync(PATHS.postgresData, { recursive: true, force: true, maxRetries: 3 })
    throw error
  } finally {
    rmSync(pwFile, { force: true })
  }
  log.ok('数据库集群初始化完成')
}

/** 用数据目录里的进程信息检查旧版 PostgreSQL 集群是否仍在运行。 */
export async function isClusterRunning() {
  if (!isInitialized()) return false
  const result = await capture(pgBin('pg_ctl'), ['-D', PATHS.postgresData, 'status'])
  return result.code === 0
}

const postgres = createService('postgres', 'PostgreSQL')

function readPostmaster() {
  try {
    return readFileSync(join(PATHS.postgresData, 'postmaster.pid'), 'utf8').split(/\r?\n/)
  } catch {
    return []
  }
}

export async function startPostgres({ timeoutMs = 60000, signal, onOutput, onExit } = {}) {
  signal?.throwIfAborted()
  const port = getPort('postgres')
  ensureDir(PATHS.logs)
  log.step('启动 PostgreSQL（端口 ' + port + '）')
  await postgres.start({
    command: pgBin('postgres'),
    args: ['-D', PATHS.postgresData, '-h', '127.0.0.1', '-p', String(port)],
    logFile: join(PATHS.logs, 'postgres.log'),
    signal,
    onOutput,
    onExit,
    timeoutMs,
    isReady({ pid }) {
      const [owner, , , boundPort, , , , status] = readPostmaster()
      return Number(owner) === pid && Number(boundPort) === port && status?.trim() === 'ready'
    },
    gracefulStop({ pid }) {
      // pg_ctl 从数据目录读取 PID；仅允许它向本次启动的子进程发信号。
      if (Number(readPostmaster()[0]) !== pid) return false
      return runControlCommand(pgBin('pg_ctl'), ['-D', PATHS.postgresData, '-m', 'fast', '-W', 'stop'])
    },
  })
  log.ok('PostgreSQL 已启动')
}

export async function stopPostgres() {
  await postgres.stop()
}

/** 使用 initdb 自带的 postgres 库，无需建库 */
export async function ensureDatabase() {
  log.ok('使用内置数据库 ' + PG_DB)
}

/** PostgreSQL 连接信息（端口在启动时解析，所以用 getter 而不是常量快照） */
export function postgresConn() {
  return {
    host: '127.0.0.1',
    port: getPort('postgres'),
    user: PG_USER,
    password: PG_PASSWORD,
    dbname: PG_DB,
    sslmode: 'disable',
  }
}
