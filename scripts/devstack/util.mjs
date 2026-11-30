/**
 * scripts/devstack/util.mjs —— 自包含开发栈的通用工具
 * ====================================================
 *
 * 纯 Node 实现，不依赖 bash / pwsh / 7z 等任何外部命令，Windows / macOS / Linux 一致。
 * 解压用系统自带的 tar：Windows 10+ 是 bsdtar（同时支持 zip 与 tar.xz），
 * macOS / Linux 用系统 tar；都通过 child_process 调用，参数与路径处理保持跨平台。
 */

import { spawn } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { get as httpGet } from 'node:http'
import { get as httpsGet } from 'node:https'
import { basename, dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

const COLORS = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[36m',
}

const useColor = process.stdout.isTTY && !process.env.NO_COLOR

function paint(color, text) {
  return useColor ? COLORS[color] + text + COLORS.reset : text
}

export const log = {
  step: (msg) => console.log(paint('blue', '▸ ') + msg),
  ok: (msg) => console.log(paint('green', '✔ ') + msg),
  warn: (msg) => console.warn(paint('yellow', '! ') + msg),
  err: (msg) => console.error(paint('red', '✘ ') + msg),
  dim: (msg) => console.log(paint('dim', '  ' + msg)),
}

export function fail(message, code = 1) {
  log.err(message)
  process.exit(code)
}

export function ensureDir(dir) {
  mkdirSync(dir, { recursive: true })
}

export function readJson(path, fallback = null) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return fallback
  }
}

export function writeJson(path, value) {
  ensureDir(dirname(path))
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n')
}

export function fileSize(path) {
  try {
    return statSync(path).size
  } catch {
    return 0
  }
}

/**
 * 用 Node 原生 http(s) 下载，带进度与重定向跟随。
 *
 * url 可以是单个地址，也可以是候选地址数组（由 mirrors.mjs 生成）：
 * 按顺序尝试，某个源连不上、返回非 200 或超时就换下一个源；全部失败才抛错。
 * 这样国内网络不用手工改镜像也能装上。
 */
export async function download(url, destPath, { label = basename(destPath) } = {}) {
  ensureDir(dirname(destPath))
  const tmp = destPath + '.part'
  const candidates = Array.isArray(url) ? url : [url]

  const fetchOnce = (currentUrl, redirectsLeft = 6) =>
    new Promise((resolvePromise, rejectPromise) => {
      const mod = currentUrl.startsWith('https:') ? httpsGet : httpGet
      const req = mod(
        currentUrl,
        { headers: { 'User-Agent': 'sub2api-devstack/1.0', Accept: '*/*' } },
        (res) => {
          if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
            res.resume()
            if (redirectsLeft <= 0) return rejectPromise(new Error('重定向次数过多'))
            const next = new URL(res.headers.location, currentUrl).toString()
            return resolvePromise(fetchOnce(next, redirectsLeft - 1))
          }
          if (res.statusCode !== 200) {
            res.resume()
            return rejectPromise(new Error('HTTP ' + res.statusCode + '：' + currentUrl))
          }
          resolvePromise(res)
        },
      )
      req.on('error', rejectPromise)
      req.setTimeout(60000, () => req.destroy(new Error('下载超时')))
    })

  let res = null
  let lastError = null
  for (let i = 0; i < candidates.length; i += 1) {
    const currentUrl = candidates[i]
    if (candidates.length > 1) log.dim(label + ' 尝试源 ' + (i + 1) + '/' + candidates.length + '：' + currentUrl)
    try {
      res = await fetchOnce(currentUrl)
      break
    } catch (err) {
      lastError = err
      rmSync(tmp, { force: true })
      if (candidates.length > 1) {
        const reason = err instanceof Error ? err.message : String(err)
        log.warn(label + ' 该源不可用，换下一个：' + reason)
      }
    }
  }
  if (!res) {
    throw lastError instanceof Error ? lastError : new Error(label + ' 下载失败：没有可用的下载源')
  }
  const total = Number(res.headers['content-length'] || 0)
  let received = 0
  let lastPrint = 0

  res.on('data', (chunk) => {
    received += chunk.length
    const now = Date.now()
    if (now - lastPrint > 400) {
      lastPrint = now
      const mb = (received / 1048576).toFixed(1)
      const pct = total ? ' (' + Math.floor((received / total) * 100) + '%)' : ''
      process.stdout.write('\r  ' + label + ' ' + mb + 'MB' + pct + '   ')
    }
  })

  await pipeline(res, createWriteStream(tmp))
  process.stdout.write('\r' + ' '.repeat(60) + '\r')
  rmSync(destPath, { force: true })
  const { renameSync } = await import('node:fs')
  renameSync(tmp, destPath)
  log.ok(label + ' 下载完成（' + (fileSize(destPath) / 1048576).toFixed(1) + 'MB）')
  return destPath
}

/** 运行外部命令，继承 stdio，返回退出码 */
export function run(cmd, args, options = {}) {
  return new Promise((resolvePromise) => {
    const child = spawn(cmd, args, { stdio: 'inherit', shell: false, ...options })
    child.on('error', (err) => {
      log.err('无法执行 ' + cmd + '：' + err.message)
      resolvePromise(127)
    })
    child.on('close', (code) => resolvePromise(code ?? 1))
  })
}

/**
 * 运行外部命令，忽略其 stdio。
 * 用于 pg_ctl 这类会「派生常驻子进程」的命令：如果继承 stdout/stderr 管道，
 * 常驻的 postgres 会一直持有管道，导致调用方的命令迟迟不返回（看起来像卡死）。
 */
export function runQuiet(cmd, args, options = {}) {
  return new Promise((resolvePromise) => {
    const child = spawn(cmd, args, { stdio: 'ignore', shell: false, ...options })
    child.on('error', () => resolvePromise(127))
    child.on('close', (code) => resolvePromise(code ?? 1))
  })
}

/** 运行外部命令并捕获输出 */
export function capture(cmd, args, options = {}) {
  return new Promise((resolvePromise) => {
    const child = spawn(cmd, args, { shell: false, ...options })
    let stdout = ''
    let stderr = ''
    child.stdout?.on('data', (d) => (stdout += d.toString()))
    child.stderr?.on('data', (d) => (stderr += d.toString()))
    child.on('error', () => resolvePromise({ code: 127, stdout: '', stderr: 'spawn failed' }))
    child.on('close', (code) => resolvePromise({ code: code ?? 1, stdout, stderr }))
  })
}

/** 后台启动长驻进程，返回 child */
export function start(cmd, args, options = {}) {
  const child = spawn(cmd, args, { stdio: 'ignore', detached: false, shell: false, ...options })
  child.on('error', (err) => log.err('启动失败 ' + cmd + '：' + err.message))
  return child
}

/**
 * 解压 zip / tar.gz / tar.xz。
 *
 * Windows 上必须用系统自带的 bsdtar（%SystemRoot%\System32\tar.exe）：
 * - 在 Git Bash / MSYS 终端里直接 spawn('tar') 会命中 Git 安装的 GNU tar，
 *   它把 `D:\...` 当成「远程主机 D:」，报 `Cannot connect to D: resolve failed`；
 * - GNU tar 也不支持 zip（PostgreSQL 的 .jar、Redis / 后端的 .zip 都需要）。
 * 系统 bsdtar 两种格式都能解，且固定用绝对路径调用，不受 PATH 顺序影响。
 */
export async function extract(archivePath, destDir, { strip = 0 } = {}) {
  ensureDir(destDir)
  const args = ['-xf', archivePath, '-C', destDir]
  if (strip > 0) args.push('--strip-components=' + strip)
  const code = await run(tarBinary(), args)
  if (code !== 0) throw new Error('解压失败：' + archivePath)
  log.ok('解压完成 → ' + destDir)
}

/** 解压用的 tar 命令：Windows 固定用系统 bsdtar，避开 Git Bash 的 GNU tar */
function tarBinary() {
  if (process.platform !== 'win32') return 'tar'
  const systemRoot = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows'
  const systemTar = join(systemRoot, 'System32', 'tar.exe')
  if (existsSync(systemTar)) return systemTar
  throw new Error(
    '找不到系统自带的 tar（' + systemTar + '）。Windows 10 1803+ 自带；请升级系统，或在 PATH 中提供 bsdtar。',
  )
}

/** 端口是否被占用 */
export async function isPortBusy(port, host = '127.0.0.1') {
  const net = await import('node:net')
  return new Promise((resolvePromise) => {
    const socket = net.createConnection({ port, host })
    const done = (busy) => {
      socket.destroy()
      resolvePromise(busy)
    }
    socket.setTimeout(700)
    socket.on('connect', () => done(true))
    socket.on('timeout', () => done(false))
    socket.on('error', () => done(false))
  })
}

/** 等待端口可用（服务起来） */
export async function waitForPort(port, { host = '127.0.0.1', timeoutMs = 60000, label = '' } = {}) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (await isPortBusy(port, host)) return true
    await sleep(500)
  }
  log.warn((label || '端口 ' + port) + ' 在 ' + Math.round(timeoutMs / 1000) + 's 内未就绪')
  return false
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

/** 解析命令行 --key=value / --key value */
export function parseArgs(argv = process.argv.slice(2)) {
  const out = {}
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (!arg.startsWith('--')) continue
    const eq = arg.indexOf('=')
    if (eq !== -1) {
      out[arg.slice(2, eq)] = arg.slice(eq + 1)
    } else {
      const next = argv[i + 1]
      if (next !== undefined && !next.startsWith('--')) {
        out[arg.slice(2)] = next
        i++
      } else {
        out[arg.slice(2)] = true
      }
    }
  }
  return out
}

/** 读取 .env / .env.local（不引入 dotenv 依赖） */
export function loadEnvFiles(root) {
  const env = {}
  for (const name of ['.env', '.env.local']) {
    const file = join(root, name)
    if (!existsSync(file)) continue
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eq = trimmed.indexOf('=')
      if (eq === -1) continue
      const key = trimmed.slice(0, eq).trim()
      let value = trimmed.slice(eq + 1).trim()
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1)
      }
      env[key] = value
    }
  }
  return env
}

/**
 * 准备开发栈目录，并修掉可能从父目录继承下来的破坏性 ACL。
 *
 * 背景：部分 Windows 环境（含某些安全策略/沙箱）会给项目根目录挂一条
 * `Everyone:(CI)(DENY)(DC)`（禁止删除子项）的继承规则。新建的 .devstack 会继承它，
 * 导致 PostgreSQL 无法正常工作（initdb 改权限失败、启动报 shared memory error 1314）。
 * 这里只修我们自己这一层目录（/remove:d Everyone），不动项目里其它目录。
 */
export async function prepareStackDir(dir) {
  ensureDir(dir)
  if (process.platform !== 'win32') return
  const icacls = (args) =>
    new Promise((resolvePromise) => {
      const child = spawn('icacls', args, { stdio: 'ignore', shell: false })
      child.on('error', () => resolvePromise())
      child.on('close', () => resolvePromise())
    })
  // 1) 断开继承，避免父目录的 DENY(DC) 继续往下传
  await icacls([dir, '/inheritance:d'])
  // 2) 清掉已有的 deny 项
  await icacls([dir, '/remove:d', 'Everyone', '/T', '/C'])
  // 3) 给当前用户完全控制
  const user = process.env.USERNAME || ''
  if (user) await icacls([dir, '/grant', user + ':(OI)(CI)F', '/T', '/C'])
}

/** 把 .env / .env.local 读进 process.env（已有的不覆盖） */
export function applyEnvFiles(root) {
  const env = loadEnvFiles(root)
  for (const [key, value] of Object.entries(env)) {
    if (process.env[key] === undefined) process.env[key] = value
  }
  return env
}

export { basename, dirname, join, fileURLToPath }
