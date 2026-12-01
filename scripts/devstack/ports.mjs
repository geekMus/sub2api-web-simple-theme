/**
 * scripts/devstack/ports.mjs —— 端口解析（被占用就顺延）
 * =====================================================
 *
 * 原来四个端口是写死的（8080 / 55432 / 56379 / 3000），只要有一个被别的程序占着，
 * `pnpm dev` 就直接起不来。这里在启动前统一解析一次：
 *
 *   - 首选值来自 `.devstack/ports.json`（上次解析的结果），没有就用默认值；
 *   - 端口空着 → 直接用；
 *   - 端口被占着：
 *       · 是我们自己上次留下的实例（PG 看 pg_ctl status / Redis 看 PING / 后端看 /health）→ 复用；
 *       · 是别人的程序 → 往后 +1 找到空位，并记进 ports.json。
 *
 * 结果写回 `.devstack/ports.json`，下次启动沿用同一组端口，不会每次漂。
 * 想重新挑端口：`pnpm devstack reset` / `clean`（会连 ports.json 一起删）。
 *
 * 后端 config.yaml 里记着数据库 / 缓存 / 自身端口，端口变了以后
 * `syncConfigPorts()`（backend.mjs）会把那三行改掉，保证配置和实际一致。
 */

import { DEFAULT_PORTS, PATHS, getPorts, setPorts } from './paths.mjs'
import { isPortBusy, log, readJson, writeJson } from './util.mjs'
import { isClusterRunning, readClusterPort } from './postgres.mjs'
import { pingOn as redisPingOn, readRedisPort } from './redis.mjs'

/** 往后找空位最多试多少个（防止极端情况下死循环） */
const MAX_STEP = 100

let resolved = false

/** 从 start 开始往后找第一个空闲端口 */
async function pickFree(start) {
  for (let port = start; port < start + MAX_STEP && port <= 65535; port += 1) {
    if (!(await isPortBusy(port))) return port
  }
  throw new Error('从 ' + start + ' 起连续 ' + MAX_STEP + ' 个端口都被占用，无法分配')
}

/** 端口上跑的是不是我们的后端（/health 能应答） */
async function servesHealth(port) {
  try {
    const res = await fetch('http://127.0.0.1:' + port + '/health', { signal: AbortSignal.timeout(800) })
    return res.ok
  } catch {
    return false
  }
}

/** 上次解析出来的端口（没有就返回空对象） */
function readSaved() {
  const saved = readJson(PATHS.portsFile, null)
  if (!saved || typeof saved !== 'object') return {}
  const clean = {}
  for (const name of Object.keys(DEFAULT_PORTS)) {
    const value = Number(saved[name])
    if (Number.isFinite(value) && value > 0 && value <= 65535) clean[name] = value
  }
  return clean
}

/**
 * 解析四个端口。幂等：同一次进程里重复调用直接返回上次结果。
 * @returns {Promise<{backend:number, postgres:number, redis:number, frontend:number}>}
 */
export async function resolvePorts({ force = false } = {}) {
  if (resolved && !force) return getPorts()

  const saved = readSaved()
  const next = {}

  // ---- PostgreSQL ----
  // pg_ctl status 能区分「我们的集群在跑」和「别人占着这个端口」，
  // 集群在跑时端口以 postgresql.conf 为准（那才是它真正监听的）。
  if (await isClusterRunning()) {
    next.postgres = readClusterPort()
  } else {
    next.postgres = await pickFree(saved.postgres || DEFAULT_PORTS.postgres)
  }

  // ---- Redis ----
  // 端口上有 PONG 就当成我们自己的实例（上次没停干净），直接复用。
  const redisPreferred = saved.redis || readRedisPort() || DEFAULT_PORTS.redis
  if (await redisPingOn(redisPreferred)) {
    next.redis = redisPreferred
  } else {
    next.redis = await pickFree(redisPreferred)
  }

  // ---- 后端 ----
  const backendPreferred = saved.backend || DEFAULT_PORTS.backend
  if (await servesHealth(backendPreferred)) {
    next.backend = backendPreferred
  } else {
    next.backend = await pickFree(backendPreferred)
  }

  // ---- 前端 ----
  // 3000 上可能是上次没停干净的 vite，也可能是别的程序；统一往后找空位
  // （vite 用 --strictPort 启动，端口被占会直接失败，所以必须换）。
  const frontendPreferred = saved.frontend || DEFAULT_PORTS.frontend
  next.frontend = (await isPortBusy(frontendPreferred))
    ? await pickFree(frontendPreferred + 1)
    : frontendPreferred

  setPorts(next)
  writeJson(PATHS.portsFile, next)

  // 只在真的换了端口时提示，避免正常启动多出噪音
  for (const name of Object.keys(DEFAULT_PORTS)) {
    if (next[name] !== DEFAULT_PORTS[name] && next[name] !== saved[name]) {
      log.dim(name + ' 端口 ' + DEFAULT_PORTS[name] + ' 被占用，改用 ' + next[name])
    }
  }

  resolved = true
  return getPorts()
}

/** 供测试/诊断用：清掉「已解析」标记，下次调用重新探测 */
export function resetPortsCache() {
  resolved = false
}
