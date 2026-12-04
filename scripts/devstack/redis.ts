/**
 * scripts/devstack/redis.ts —— 项目自带的 Redis
 * =============================================
 *
 * Windows 下载 tporadowski 官方移植版到 .devstack/redis/，端口固定 56379。
 * macOS / Linux 无免编译预编译包，项目内没有二进制时用系统的 redis-server
 * （唯一例外，启动时会说明）。
 */

import { existsSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PATHS, exe, getPort } from './paths.ts'
import { redisBinary, redisSource } from './registry.ts'
import { githubUrls } from './mirrors.ts'
import { createService } from './process.ts'
import { download, ensureDir, extract, fileSize, log, verifyFileSha256 } from './util.ts'
import type { ServiceOptions } from './types.ts'

/** start*() 只接收 ServiceOptions 的取消/日志/超时子集（command 等由各服务自己构造） */
type ServiceStartOptions = Pick<ServiceOptions, 'timeoutMs' | 'signal' | 'onOutput' | 'onExit'>

function normalizeLayout() {
  if (existsSync(redisBinary())) return
  for (const entry of readdirSync(PATHS.redis, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const candidate = join(PATHS.redis, entry.name)
    if (existsSync(join(candidate, exe('redis-server')))) {
      for (const child of readdirSync(candidate)) {
        renameSync(join(candidate, child), join(PATHS.redis, child))
      }
      rmSync(candidate, { recursive: true, force: true })
      return
    }
  }
}

export async function installRedis({ force = false }: { force?: boolean } = {}) {
  if (!force && existsSync(redisBinary())) return
  const src = redisSource()
  if (!src) {
    const sys = findSystemRedis()
    if (sys) {
      log.warn('当前平台无 Redis 预编译包，改用系统 redis-server：' + sys)
      return
    }
    throw new Error('当前平台没有 Redis 便携包，且系统未安装 Redis。请先安装（brew install redis / apt install redis-server）后重试。')
  }

  const archive = join(PATHS.cache, src.archive)
  if (existsSync(archive) && fileSize(archive) > 0 && src.sha256 && !verifyFileSha256(archive, src.sha256)) {
    log.dim('缓存校验失败，重新下载 ' + src.archive)
    rmSync(archive, { force: true })
  }
  if (!existsSync(archive) || fileSize(archive) === 0) {
    await download(githubUrls(src.url), archive, { label: 'Redis ' + src.version, sha256: src.sha256 })
  } else {
    log.dim('复用缓存 ' + src.archive)
  }
  rmSync(PATHS.redis, { recursive: true, force: true })
  ensureDir(PATHS.redis)
  await extract(archive, PATHS.redis)
  normalizeLayout()
  if (!existsSync(redisBinary())) throw new Error('解压后找不到 redis-server')
}

function findSystemRedis(): string | null {
  const pathDirs = (process.env.PATH || '').split(process.platform === 'win32' ? ';' : ':').filter(Boolean)
  for (const dir of pathDirs) {
    if (existsSync(join(dir, exe('redis-server')))) return join(dir, exe('redis-server'))
  }
  return null
}

function redisServerBin(): string {
  if (existsSync(redisBinary())) return redisBinary()
  const sys = findSystemRedis()
  if (sys) return sys
  throw new Error('找不到 redis-server（开发栈尚未安装）')
}

const redis = createService('redis', 'Redis')

export async function startRedis({ timeoutMs = 30000, signal, onOutput, onExit }: ServiceStartOptions = {}) {
  signal?.throwIfAborted()
  ensureDir(PATHS.redisData)
  ensureDir(PATHS.logs)
  const confPath = join(PATHS.redisData, 'redis.conf')
  writeFileSync(
    confPath,
    [
      'bind 127.0.0.1',
      'port ' + getPort('redis'),
      'dir "' + PATHS.redisData.replace(/\\/g, '/') + '"',
      'save ""',
      'appendonly no',
      'protected-mode yes',
      'daemonize no',
      'logfile ""',
    ].join('\n') + '\n',
  )

  await redis.start({
    command: redisServerBin(),
    args: [confPath],
    logFile: join(PATHS.logs, 'redis.log'),
    signal,
    onOutput,
    onExit,
    timeoutMs,
    readyPattern: /ready to accept connections/i,
  })
}

export async function stopRedis() {
  await redis.stop()
}

export function redisConn(): { host: string; port: number; db: number } {
  return { host: '127.0.0.1', port: getPort('redis'), db: 0 }
}
