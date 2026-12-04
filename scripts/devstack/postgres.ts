/**
 * scripts/devstack/postgres.ts —— 项目自带的 PostgreSQL
 * =====================================================
 *
 * 二进制在 .devstack/postgres/，数据在 .devstack/postgres-data/。
 * 始终用项目自带的这一份：端口固定 55432、版本固定 16.9，
 * 不探测也不复用系统安装，装过/没装/后来装/后来卸行为一致。
 */

import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PATHS, exe, getPort, isAsciiPath, isWindows } from './paths.ts'
import { postgresBinary, postgresSource } from './registry.ts'
import { mavenUrls } from './mirrors.ts'
import { createService, runControlCommand } from './process.ts'
import { capture, download, ensureDir, extract, fileSize, log, verifyFileSha256 } from './util.ts'
import type { ServiceOptions } from './types.ts'

/** start*() 只接收 ServiceOptions 的取消/日志/超时子集（command 等由各服务自己构造） */
type ServiceStartOptions = Pick<ServiceOptions, 'timeoutMs' | 'signal' | 'onOutput' | 'onExit'>

/** capture() 的返回形状（短命令退出码 + 输出） */
interface CaptureResult {
  code: number
  stdout: string
  stderr: string
}

const PG_USER = 'sub2api'
/** zonky 便携包只含 initdb / pg_ctl / postgres，没有 psql / createdb，用自带 postgres 库 */
const PG_DB = 'postgres'
const PG_PASSWORD = 'sub2api'

function pgBin(name: string): string {
  return join(PATHS.postgres, 'bin', exe(name))
}

/** 解压后可能多一层目录，归一化成 .devstack/postgres/bin */
function normalizeLayout() {
  if (existsSync(postgresBinary())) return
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

/** 安装（下载 + 两次解压），已装则直接复用 */
export async function installPostgres({ force = false } = {}) {
  if (!force && existsSync(postgresBinary())) return
  const src = postgresSource()
  if (!src) throw new Error('当前平台没有可用的 PostgreSQL 分发：' + process.platform + '/' + process.arch)

  const archive = join(PATHS.cache, src.archive)
  if (existsSync(archive) && fileSize(archive) > 0 && src.sha256 && !verifyFileSha256(archive, src.sha256)) {
    log.dim('缓存校验失败，重新下载 ' + src.archive)
    rmSync(archive, { force: true })
  }
  if (!existsSync(archive) || fileSize(archive) === 0) {
    await download(mavenUrls(src.url), archive, { label: 'PostgreSQL ' + src.version, sha256: src.sha256 })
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
}

/** 数据目录是否已初始化 */
export function isInitialized() {
  return existsSync(join(PATHS.postgresData, 'PG_VERSION'))
}

/** initdb（只改监听地址与端口，其余用默认值，避免部分 Windows 机器的共享内存 1314） */
export async function initCluster({ force = false, signal }: { force?: boolean; signal?: AbortSignal } = {}) {
  if (isInitialized() && !force) return
  signal?.throwIfAborted()
  rmSync(PATHS.postgresData, { recursive: true, force: true })
  ensureDir(PATHS.cache)
  const pwFile = join(PATHS.cache, '.pg-pw.tmp')
  writeFileSync(pwFile, PG_PASSWORD + '\n')
  try {
    // capture() 在 util.ts 类型化前返回 unknown；此处按实际形状收窄（断言在运行时为 no-op）
    const result = (await capture(pgBin('initdb'), [
      '-D', PATHS.postgresData,
      '-U', PG_USER,
      '--pwfile', pwFile,
      '--auth-host=scram-sha-256',
      '--auth-local=trust',
      '--encoding=UTF8',
      '--locale=C',
    ], { cancelOnShutdown: true })) as CaptureResult
    if (result.code !== 0) {
      const tail = (result.stdout + result.stderr).trim().split(/\r?\n/).filter(Boolean).slice(-6).join('\n')
      const hint = isAsciiPath(PATHS.devstack)
        ? ''
        : '\n提示：开发栈目录含非 ASCII 字符，PostgreSQL 无法在此初始化；请把项目放到纯 ASCII 路径。'
      throw new Error('initdb 失败' + (tail ? '：\n' + tail : '') + hint)
    }
    const conf = [
      '',
      '# ---- devstack 自动生成 ----',
      "listen_addresses = '127.0.0.1'",
      'port = ' + getPort('postgres'),
      "unix_socket_directories = ''",
    ].join('\n')
    writeFileSync(join(PATHS.postgresData, 'postgresql.conf'), conf, { flag: 'a' })
  } catch (error) {
    // initdb 会提前写 PG_VERSION，清掉半成品目录才能重试
    rmSync(PATHS.postgresData, { recursive: true, force: true, maxRetries: 3 })
    throw error
  } finally {
    rmSync(pwFile, { force: true })
  }
}

/** 数据目录里的进程信息是否表明有集群在运行 */
export async function isClusterRunning(): Promise<boolean> {
  if (!isInitialized()) return false
  const result = (await capture(pgBin('pg_ctl'), ['-D', PATHS.postgresData, 'status'])) as CaptureResult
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

export async function startPostgres({ timeoutMs = 60000, signal, onOutput, onExit }: ServiceStartOptions = {}) {
  signal?.throwIfAborted()
  const port = getPort('postgres')
  const args = ['-D', PATHS.postgresData, '-h', '127.0.0.1', '-p', String(port)]
  // Windows can reject large-page mappings with error 1314 even in try mode.
  if (isWindows) args.push('-c', 'huge_pages=off')
  ensureDir(PATHS.logs)
  await postgres.start({
    command: pgBin('postgres'),
    args,
    logFile: join(PATHS.logs, 'postgres.log'),
    signal,
    onOutput,
    onExit,
    timeoutMs,
    isReady({ pid }: { pid?: number }) {
      const [owner, , , boundPort, , , , status] = readPostmaster()
      return Number(owner) === pid && Number(boundPort) === port && status?.trim() === 'ready'
    },
    gracefulStop({ pid }: { pid?: number }) {
      // pg_ctl 从数据目录读 PID；仅允许它向本次启动的子进程发信号
      if (Number(readPostmaster()[0]) !== pid) return false
      return runControlCommand(pgBin('pg_ctl'), ['-D', PATHS.postgresData, '-m', 'fast', '-W', 'stop'])
    },
  })
}

export async function stopPostgres() {
  await postgres.stop()
}

/** PostgreSQL 连接信息 */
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
