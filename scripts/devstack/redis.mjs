/**
 * scripts/devstack/redis.mjs —— 项目内自包含 Redis
 * ===============================================
 *
 * 二进制装在 `.devstack/redis/`，持久化文件在 `.devstack/redis-data/`。
 * 端口默认 56379 避免与系统 Redis 冲突。
 */

import { existsSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_PORTS, PATHS, exe } from './paths.mjs'
import { redisBinary, redisSource } from './registry.mjs'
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

/** 在系统里找已安装的 Redis（含可执行文件的目录） */
function findSystemRedis() {
  const candidates = []
  if (process.env.STACK_REDIS_BIN) candidates.push(process.env.STACK_REDIS_BIN)
  const pathDirs = (process.env.PATH || '').split(process.platform === 'win32' ? ';' : ':').filter(Boolean)
  for (const dir of pathDirs) {
    if (existsSync(join(dir, exe('redis-server')))) candidates.push(dir)
  }
  if (process.platform === 'win32') {
    candidates.push('D:\\Env\\redis')
    candidates.push('C:\\Program Files\\Redis')
    candidates.push('C:\\Redis')
  } else if (process.platform === 'darwin') {
    candidates.push('/opt/homebrew/bin')
    candidates.push('/usr/local/bin')
  } else {
    candidates.push('/usr/bin')
    candidates.push('/usr/local/bin')
  }
  for (const dir of candidates) {
    if (!dir) continue
    if (existsSync(join(dir, exe('redis-server')))) return dir
  }
  return null
}

/** 解析实际要用的 Redis bin 目录 */
export function resolveRedisBin() {
  if (existsSync(redisBinary())) return PATHS.redis
  return findSystemRedis()
}

function redisBin(name) {
  const dir = resolveRedisBin()
  if (!dir) throw new Error('找不到 Redis 可执行文件，请先安装 Redis 或运行 pnpm devstack install')
  return join(dir, exe(name))
}

export async function installRedis({ force = false } = {}) {
  if (!force) {
    const systemBin = findSystemRedis()
    if (systemBin) {
      log.ok('复用系统已安装的 Redis → ' + systemBin)
      return
    }
    if (existsSync(redisBinary())) {
      log.ok('Redis 已安装（项目内）')
      return
    }
  }
  log.step('系统未检测到 Redis，下载便携版到项目内')
  const src = redisSource()
  if (!src) throw new Error('当前平台没有可用的 Redis 分发：' + process.platform)
  if (src.unsupported) {
    throw new Error(
      'macOS / Linux 暂无免编译的 Redis 便携包。请用系统包管理器安装（brew install redis / apt install redis-server），' +
        '或把二进制放到 ' + PATHS.redis + '/ 下。',
    )
  }

  log.step('安装 Redis ' + src.version)
  const archive = join(PATHS.cache, src.archive)
  if (!existsSync(archive) || fileSize(archive) === 0) {
    const { download } = await import('./util.mjs')
    await download(src.url, archive, { label: 'Redis ' + src.version })
  } else {
    log.dim('复用缓存 ' + src.archive)
  }
  rmSync(PATHS.redis, { recursive: true, force: true })
  ensureDir(PATHS.redis)
  await extract(archive, PATHS.redis)
  normalizeLayout()
  if (!existsSync(redisBinary())) throw new Error('解压后找不到 redis-server')
  log.ok('Redis 安装完成')
}

export async function isRunning() {
  return waitForPort(DEFAULT_PORTS.redis, { timeoutMs: 800 })
}

let redisProcess = null

export async function startRedis({ timeoutMs = 30000 } = {}) {
  if (await isRunning()) {
    log.ok('Redis 已在运行（端口 ' + DEFAULT_PORTS.redis + '）')
    return
  }
  ensureDir(PATHS.redisData)
  ensureDir(PATHS.logs)
  const confPath = join(PATHS.redisData, 'redis.conf')
  writeFileSync(
    confPath,
    [
      'bind 127.0.0.1',
      'port ' + DEFAULT_PORTS.redis,
      'dir "' + PATHS.redisData.replace(/\\/g, '/') + '"',
      'save ""',
      'appendonly no',
      'protected-mode yes',
      'daemonize no',
      'logfile ""',
    ].join('\n') + '\n',
  )

  log.step('启动 Redis（端口 ' + DEFAULT_PORTS.redis + '）')
  const { spawn } = await import('node:child_process')
  redisProcess = spawn(redisBin('redis-server'), [confPath], { stdio: 'ignore', detached: true })
  redisProcess.on('error', (err) => log.err('Redis 启动失败：' + err.message))
  redisProcess.unref()

  const ready = await waitForPort(DEFAULT_PORTS.redis, { timeoutMs, label: 'Redis' })
  if (!ready) throw new Error('Redis 启动超时')
  log.ok('Redis 已启动')
}

export async function stopRedis() {
  if (!(await isRunning())) {
    log.dim('Redis 未运行')
    return
  }
  log.step('停止 Redis')
  await run(redisBin('redis-cli'), ['-h', '127.0.0.1', '-p', String(DEFAULT_PORTS.redis), 'shutdown', 'nosave'])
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

export const REDIS_CONN = { host: '127.0.0.1', port: DEFAULT_PORTS.redis, db: 0 }
