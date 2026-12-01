/**
 * scripts/devstack/redis.mjs —— 项目自带的 Redis
 * =============================================
 *
 * Windows 下载 tporadowski 的官方移植版到 `.devstack/redis/`，数据在 `.devstack/redis-data/`。
 * **始终使用项目自带的这一份**，端口固定 56379，不碰系统的 6379。
 *
 * macOS / Linux 没有免编译的 Redis 预编译包（官方只发源码），这两个平台在项目内
 * 二进制不存在时退化为使用 PATH 里的 `redis-server`（仅此一处例外，会在日志里说明）。
 */

import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_PORTS, PATHS, exe, getPort } from './paths.mjs'
import { redisBinary, redisSource } from './registry.mjs'
import { githubUrls } from './mirrors.mjs'
import { ensureDir, extract, fileSize, log, run, waitForPort } from './util.mjs'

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

export async function installRedis({ force = false } = {}) {
  if (!force && existsSync(redisBinary())) {
    log.ok('Redis 已安装（项目内）')
    return
  }
  const src = redisSource()
  if (!src) {
    // macOS / Linux：无预编译包，只能借助系统安装
    const sys = findSystemRedis()
    if (sys) {
      log.warn('当前平台无 Redis 预编译包，改用系统 redis-server：' + sys)
      return
    }
    throw new Error(
      '当前平台没有 Redis 便携包，且系统未安装 Redis。请先安装（brew install redis / apt install redis-server）后重试。',
    )
  }

  log.step('安装 Redis ' + src.version)
  const archive = join(PATHS.cache, src.archive)
  if (!existsSync(archive) || fileSize(archive) === 0) {
    const { download } = await import('./util.mjs')
    await download(githubUrls(src.url), archive, { label: 'Redis ' + src.version })
  } else {
    log.dim('复用缓存 ' + src.archive)
  }
  rmSync(PATHS.redis, { recursive: true, force: true })
  ensureDir(PATHS.redis)
  await extract(archive, PATHS.redis)
  normalizeLayout()
  if (!existsSync(redisBinary())) throw new Error('解压后找不到 redis-server')
  log.ok('Redis 安装完成（项目内）')
}

/** 仅在 macOS/Linux 无预编译包时作为兜底 */
function findSystemRedis() {
  const pathDirs = (process.env.PATH || '').split(':').filter(Boolean)
  for (const dir of pathDirs) {
    if (existsSync(join(dir, 'redis-server'))) return join(dir, 'redis-server')
  }
  return null
}

/** 实际使用的 redis-server 路径 */
function redisServerBin() {
  if (existsSync(redisBinary())) return redisBinary()
  const sys = findSystemRedis()
  if (sys) return sys
  throw new Error('找不到 redis-server，请先运行 pnpm devstack install')
}

function redisCliBin() {
  const local = join(PATHS.redis, exe('redis-cli'))
  if (existsSync(local)) return local
  return null
}

export async function isRunning() {
  return waitForPort(getPort('redis'), { timeoutMs: 800, quiet: true })
}

/** 某个端口上是不是 Redis（发 PING 看有没有 PONG） */
export async function pingOn(port) {
  const net = await import('node:net')
  return new Promise((resolvePromise) => {
    const socket = net.createConnection({ host: '127.0.0.1', port })
    let reply = ''
    const done = (ok) => {
      socket.destroy()
      resolvePromise(ok)
    }
    socket.setTimeout(800)
    socket.on('connect', () => socket.write('PING\r\n'))
    socket.on('data', (chunk) => {
      reply += chunk.toString()
      if (reply.includes('PONG')) done(true)
    })
    socket.on('timeout', () => done(false))
    socket.on('error', () => done(false))
  })
}

/** 从 redis.conf 读上次用的端口（没有就返回首选值） */
export function readRedisPort() {
  try {
    const conf = readFileSync(join(PATHS.redisData, 'redis.conf'), 'utf8')
    const match = conf.match(/^\s*port\s+(\d+)\s*$/m)
    if (match) return Number(match[1])
  } catch {
    /* 配置还没生成 */
  }
  return DEFAULT_PORTS.redis
}

let redisProcess = null

export async function startRedis({ timeoutMs = 30000 } = {}) {
  if (await isRunning()) {
    log.ok('Redis 已在运行（端口 ' + getPort('redis') + '）')
    return
  }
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

  log.step('启动 Redis（端口 ' + getPort('redis') + '）')
  const { spawn } = await import('node:child_process')
  redisProcess = spawn(redisServerBin(), [confPath], { stdio: 'ignore', detached: true })
  redisProcess.on('error', (err) => log.err('Redis 启动失败：' + err.message))
  redisProcess.unref()

  const ready = await waitForPort(getPort('redis'), { timeoutMs, label: 'Redis' })
  if (!ready) throw new Error('Redis 启动超时')
  log.ok('Redis 已启动')
}

export async function stopRedis() {
  if (!(await isRunning())) {
    log.dim('Redis 未运行')
    return
  }
  log.step('停止 Redis')
  const cli = redisCliBin()
  if (cli) {
    await run(cli, ['-h', '127.0.0.1', '-p', String(getPort('redis')), 'shutdown', 'nosave'])
  }
  if (redisProcess) {
    try {
      redisProcess.kill()
    } catch {
      /* 已退出 */
    }
    redisProcess = null
  }
  log.ok('Redis 已停止')
}

/** Redis 连接信息（端口在启动时解析，所以用 getter 而不是常量快照） */
export function redisConn() {
  return { host: '127.0.0.1', port: getPort('redis'), db: 0 }
}
