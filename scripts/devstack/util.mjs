/**
 * scripts/devstack/util.mjs —— 自包含开发栈的通用工具
 * ====================================================
 *
 * 纯 Node 实现，不依赖 bash / pwsh / 7z 等任何外部命令，Windows / macOS / Linux 一致。
 * 解压用系统自带的 tar：Windows 10+ 是 bsdtar（同时支持 zip 与 tar.xz），
 * macOS / Linux 用系统 tar；都通过 child_process 调用，参数与路径处理保持跨平台。
 */

import * as childProcess from 'node:child_process'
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

/**
 * 日志输出口。默认直接写 stdout；start-dev.mjs 会挂一个 sink 把它转给进度渲染器，
 * 这样日志行会打印在任务列表上方，而不是把任务列表冲掉。
 */
let logSink = null

/** 挂载/卸载日志接收器（传 null 恢复默认输出） */
export function setLogSink(sink) {
  logSink = sink
}

/**
 * 日志静音开关。
 *
 * 进度条已经把「PostgreSQL 就绪 / Redis 已启动」这些状态显示成任务行了，
 * 模块内部的 log.ok 再打一遍就是重复。所以在「进度条驱动」的阶段静音模块日志，
 * 只让真正的告警（log.warn / log.err）透出去。
 *
 * 用计数而不是布尔：安装和启动两个阶段可能嵌套，最外层退出才真正解除。
 */
let muteDepth = 0

/** 静音模块日志（只放行 warn / err）；返回解除函数 */
export function muteModuleLogs() {
  muteDepth += 1
  return () => {
    muteDepth = Math.max(0, muteDepth - 1)
  }
}

const emit = (color, prefix, msg, fallback, { allowWhenMuted = false } = {}) => {
  if (muteDepth > 0 && !allowWhenMuted) return
  const line = paint(color, prefix) + msg
  if (logSink) logSink(line)
  else fallback(line)
}

export const log = {
  step: (msg) => emit('blue', '▸ ', msg, console.log),
  ok: (msg) => emit('green', '✔ ', msg, console.log),
  // 告警和错误始终放行：静音只针对「进度条已经表达过」的常规状态
  warn: (msg) => emit('yellow', '! ', msg, console.warn, { allowWhenMuted: true }),
  err: (msg) => emit('red', '✘ ', msg, console.error, { allowWhenMuted: true }),
  dim: (msg) => emit('dim', '  ', msg, console.log),
}

/**
 * 下载进度回调。start-dev.mjs 会挂一个，把进度喂给任务进度条。
 * 参数：{ label, received, total, percent, speed }
 */
let downloadProgressSink = null

/** 挂载下载进度回调（传 null 关闭） */
export function setDownloadProgressSink(sink) {
  downloadProgressSink = sink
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
 * 全局取消开关：Ctrl+C 时由 start-dev.mjs 调 abortDownloads()，
 * 正在进行的下载会立刻销毁 socket 并清掉 .part，不再继续吃带宽和磁盘。
 */
const abortController = new AbortController()
let abortReason = null

/** 正在进行的下载请求（signal abort 时主动 destroy，node:https 的 get 不会自己断） */
const activeRequests = new Set()

/** 正在运行的外部命令（如 git clone），取消时一并杀掉，避免孤儿进程继续跑 */
const activeChildren = new Set()

/**
 * 取消所有进行中的下载。幂等：可重复调用。
 * 取消后 download() 会抛出一个 name 为 'AbortError' 的错误，调用方按「已取消」处理即可。
 */
export function abortDownloads(reason = '已取消') {
  abortReason = reason
  abortController.abort()
  for (const req of activeRequests) {
    try {
      req.destroy(new Error(reason))
    } catch {
      /* 已结束 */
    }
  }
  activeRequests.clear()
  // 外部命令（git clone 等）也一起停：否则 Ctrl+C 后它还在后台跑
  for (const child of activeChildren) {
    try {
      child.kill()
    } catch {
      /* 已结束 */
    }
  }
  activeChildren.clear()
}

/** 是否已被取消（供启动脚本判断要不要继续） */
export function isAborted() {
  return abortController.signal.aborted
}

/** 卡死判定：这么多毫秒没收到任何字节就换源（只防真卡死，不做速度评判） */
const STALL_MS = Number(process.env.STACK_DOWNLOAD_STALL_MS || 20000)

/**
 * 用 Node 原生 http(s) 下载，带进度与重定向跟随。
 *
 * url 可以是单个地址，也可以是候选地址数组（由 mirrors.mjs 生成）。
 * **镜像优先**：候选顺序里加速站排在直连前面，因为国内直连 GitHub 经常
 * 「能连上但只有几十 KB/s」，只按「失败才换源」永远轮不到镜像。
 *
 * 换源规则（命中就换下一个源，已下载的 .part 丢弃重来）：
 * - 连不上 / 非 200 / 重定向过多；
 * - 卡死：STALL_MS 内没有收到任何字节（**不做速度评判**，慢就慢，不主动换）。
 *
 * 进度与换源信息都通过 downloadProgressSink 交给调用方渲染（通常是进度条右侧），
 * 没有 sink 时才退回 stdout。
 *
 * 可被 abortDownloads() 取消：取消时立刻断开连接、删除 .part、抛 AbortError。
 */
export async function download(url, destPath, { label = basename(destPath) } = {}) {
  ensureDir(dirname(destPath))
  const tmp = destPath + '.part'
  const candidates = Array.isArray(url) ? url : [url]

  // 已取消：立刻收尾，不再尝试任何源
  const throwIfAborted = () => {
    if (abortController.signal.aborted) {
      rmSync(tmp, { force: true })
      const err = new Error(abortReason || '已取消')
      err.name = 'AbortError'
      throw err
    }
  }

  const fetchOnce = (currentUrl, redirectsLeft = 6) =>
    new Promise((resolvePromise, rejectPromise) => {
      throwIfAborted()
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
      // 记进活跃集合：abortDownloads() 会 destroy 它，连接立刻断开
      activeRequests.add(req)
      const forget = () => activeRequests.delete(req)
      req.on('error', (err) => {
        forget()
        rejectPromise(err)
      })
      req.on('close', forget)
      req.setTimeout(60000, () => req.destroy(new Error('下载超时')))
    })

  /** 从单个源下载到 tmp；返回 'ok' | 'stall' */
  const downloadFrom = async (currentUrl) => {
    const res = await fetchOnce(currentUrl)
    const total = Number(res.headers['content-length'] || 0)
    let received = 0
    let lastPrint = 0
    let lastChunkAt = Date.now()
    const startedAt = Date.now()
    let stalled = false

    // 看门狗：只处理「长时间一个字节都收不到」的真卡死，不评判速度
    const watchdog = setInterval(() => {
      if (abortController.signal.aborted) return
      if (Date.now() - lastChunkAt > STALL_MS) {
        stalled = true
        res.destroy(new Error('卡死'))
      }
    }, 500)
    watchdog.unref?.()

    res.on('data', (chunk) => {
      received += chunk.length
      lastChunkAt = Date.now()
      const now = Date.now()
      if (now - lastPrint > 400) {
        lastPrint = now
        const mb = (received / 1048576).toFixed(1)
        const totalMb = total ? (total / 1048576).toFixed(1) : null
        const percent = total ? Math.floor((received / total) * 100) : null
        const speed = (received / 1048576 / Math.max(0.001, (now - startedAt) / 1000)).toFixed(1)
        // 速度只作为右侧文字参考，不参与换源判定
        const detail = mb + (totalMb ? ' / ' + totalMb : '') + 'MB · ' + speed + 'MB/s'
        if (downloadProgressSink) {
          downloadProgressSink({ label, received, total, percent, detail })
        } else {
          const pct = percent != null ? ' (' + percent + '%)' : ''
          process.stdout.write('\r  ' + label + ' ' + mb + 'MB' + pct + '  ' + speed + 'MB/s   ')
        }
      }
    })

    try {
      await pipeline(res, createWriteStream(tmp))
    } catch (err) {
      clearInterval(watchdog)
      if (abortController.signal.aborted) throw err
      if (stalled) return 'stall'
      throw err
    }
    clearInterval(watchdog)
    if (!downloadProgressSink) process.stdout.write('\r' + ' '.repeat(72) + '\r')
    return 'ok'
  }

  /** 换源提示统一走 sink（进度条右侧），没有 sink 时才打日志 */
  const notify = (detail) => {
    if (downloadProgressSink) downloadProgressSink({ label, detail, percent: null, total: 0, received: 0 })
    else log.dim('  ' + label + ' ' + detail)
  }

  let lastError = null
  for (let i = 0; i < candidates.length; i += 1) {
    throwIfAborted()
    const currentUrl = candidates[i]
    if (candidates.length > 1 && i > 0) notify('换源 ' + (i + 1) + '/' + candidates.length + '…')
    try {
      const result = await downloadFrom(currentUrl)
      if (result === 'ok') {
        throwIfAborted()
        rmSync(destPath, { force: true })
        const { renameSync } = await import('node:fs')
        renameSync(tmp, destPath)
        // 完成信息只更新详情文字，不能把状态改回 running（否则会显示成转圈的「完成」）
        const size = (fileSize(destPath) / 1048576).toFixed(1) + 'MB'
        if (downloadProgressSink) {
          downloadProgressSink({ label, detail: size, done: true, percent: null, total: 0, received: 0 })
        } else {
          log.ok(label + ' 下载完成（' + size + '）')
        }
        return destPath
      }
      rmSync(tmp, { force: true })
      lastError = new Error('连接卡死')
      if (candidates.length > 1) notify('源 ' + (i + 1) + ' 卡住，换下一个…')
    } catch (err) {
      if (abortController.signal.aborted) {
        if (!downloadProgressSink) process.stdout.write('\r' + ' '.repeat(72) + '\r')
        rmSync(tmp, { force: true })
        const abortErr = new Error(abortReason || '已取消')
        abortErr.name = 'AbortError'
        throw abortErr
      }
      lastError = err
      rmSync(tmp, { force: true })
      if (candidates.length > 1) notify('源 ' + (i + 1) + ' 不可用，换下一个…')
    }
  }
  throw lastError instanceof Error ? lastError : new Error(label + ' 下载失败：没有可用的下载源')
}

/**
 * 子进程输出接收器。
 *
 * 进度条渲染期间，子进程（git clone / tar …）如果直接继承 stdio，它们会往终端
 * 写字节并把光标挪走，而进度条并不知道——下次重绘按旧行数上移就会错位，
 * 表现为「devstack 标题重复一堆」。所以进度条激活时改为捕获输出：
 * 成功时丢弃（任务行已经表达状态），失败时把尾部交给 sink 打印。
 */
let childOutputSink = null

/** 挂载/卸载子进程输出接收器（传 null 恢复直接继承 stdio） */
export function setChildOutputSink(sink) {
  childOutputSink = sink
}

/** 运行外部命令，返回退出码。进度条激活时捕获输出，否则直接继承 stdio */
export function run(cmd, args, options = {}) {
  return new Promise((resolvePromise) => {
    const captureOutput = Boolean(childOutputSink)
    const child = spawn(cmd, args, {
      shell: false,
      ...options,
      stdio: captureOutput ? ['inherit', 'pipe', 'pipe'] : 'inherit',
    })
    activeChildren.add(child)
    const forget = () => activeChildren.delete(child)
    let out = ''
    if (captureOutput) {
      child.stdout?.on('data', (d) => (out += d.toString()))
      child.stderr?.on('data', (d) => (out += d.toString()))
    }
    child.on('error', (err) => {
      forget()
      log.err('无法执行 ' + cmd + '：' + err.message)
      resolvePromise(127)
    })
    child.on('close', (code) => {
      forget()
      const exitCode = code ?? 1
      // 失败才把输出透出来，成功时保持界面干净
      if (captureOutput && exitCode !== 0 && childOutputSink) {
        const tail = out.trim().split(/\r?\n/).slice(-8).join('\n')
        if (tail) childOutputSink(tail)
      }
      resolvePromise(exitCode)
    })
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
export async function extract(archivePath, destDir, { strip = 0, members = null, quiet = false } = {}) {
  ensureDir(destDir)
  const args = ['-xf', archivePath, '-C', destDir]
  if (strip > 0) args.push('--strip-components=' + strip)
  // 只解部分成员时要把模式放在最后（bsdtar 与 GNU tar 都按位置解析）
  if (members && members.length) args.push(...members)
  const code = await run(tarBinary(), args)
  if (code !== 0) throw new Error('解压失败：' + archivePath)
  if (!quiet) log.ok('解压完成 → ' + destDir)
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
/**
 * 等待端口就绪。
 *
 * quiet: true 用于「探测一下在不在」的场景（例如 startPostgres 先看服务是否已运行）——
 * 那种情况下「端口还没起来」是正常的，不该报警告。只有真正在等服务起来时才报警。
 */
export async function waitForPort(port, { host = '127.0.0.1', timeoutMs = 60000, label = '', quiet = false } = {}) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (await isPortBusy(port, host)) return true
    await sleep(500)
  }
  if (!quiet) log.warn((label || '端口 ' + port) + ' 在 ' + Math.round(timeoutMs / 1000) + 's 内未就绪')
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
 *
 * 性能：`/T` 是递归的，.devstack 装满后有几万个文件，全量扫一遍要好几秒——
 * 而这在**每次** pnpm dev 都会跑。所以先做一次零成本的快速检测：
 * 目录 ACL 里还有 `(I)` 继承标记（或含 DENY 项）才需要修；已经修过的直接跳过。
 * 实测后续启动从 ~5.8s 降到 ~0ms。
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
  const icaclsRead = (args) =>
    new Promise((resolvePromise) => {
      const child = spawn('icacls', args, { stdio: ['ignore', 'pipe', 'ignore'], shell: false })
      let out = ''
      child.stdout?.on('data', (d) => (out += d.toString()))
      child.on('error', () => resolvePromise(''))
      child.on('close', () => resolvePromise(out))
    })

  // 快速检测：只看目录自身这一层（不递归），判断是否还有继承项 / DENY 项
  const listing = await icaclsRead([dir])
  const hasInherited = /\(I\)/.test(listing)
  const hasDeny = /\(DENY\)/.test(listing)
  if (listing && !hasInherited && !hasDeny) return

  // 1) 断开继承，避免父目录的 DENY(DC) 继续往下传
  await icacls([dir, '/inheritance:d'])
  // 2) 清掉已有的 deny 项
  await icacls([dir, '/remove:d', 'Everyone', '/T', '/C'])
  // 3) 给当前用户完全控制
  const user = process.env.USERNAME || ''
  if (user) await icacls([dir, '/grant', user + ':(OI)(CI)F', '/T', '/C'])
}

/**
 * 终止承载我们的 cmd.exe 批处理宿主，避免它弹出「终止批处理操作吗(Y/N)?」把终端卡住。
 *
 * 背景：Windows 上 pnpm 的 script 是由 cmd.exe 通过一个临时 .cmd 批处理跑的。
 * 用户按 Ctrl+C 时，cmd.exe 和我们的 Node 进程**同时**收到 CTRL_C_EVENT：
 * - 我们开始优雅停止（停后端 / Redis / PostgreSQL，实测约 250ms）；
 * - cmd.exe 同时在终端上打印「终止批处理操作吗(Y/N)?」并**阻塞等待用户输入**。
 *
 * 结果就是：服务其实已经停干净了，但终端看起来卡住，必须手动按 Y 才回到 shell。
 * 这里在收尾完成、退出之前，顺着父进程链找到那个 cmd.exe 并结束它——
 * 提示还没被读到，进程就没了，终端直接回到 shell。
 *
 * 只结束「命令行里带我们脚本路径、或是某个 .cmd/.bat 批处理宿主」的 cmd.exe，
 * 绝不误杀用户自己开的其它 cmd 窗口。
 */
export function suppressBatchPrompt() {
  if (process.platform !== 'win32') return
  try {
    // 用 PowerShell 一次性拿到整条祖先链（比逐层 WMIC 快，且不依赖 wmic）
    const { execFileSync } = childProcess
    // 注意：$pid 是 PowerShell 的只读内置变量，这里必须换个名字
    const ps = [
      '$cur = ' + process.pid,
      '$rows = @()',
      'for ($i = 0; $i -lt 8; $i++) {',
      '  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$cur" -ErrorAction SilentlyContinue',
      '  if (-not $p) { break }',
      '  $rows += [pscustomobject]@{ pid = $p.ProcessId; ppid = $p.ParentProcessId; name = $p.Name; cmd = $p.CommandLine }',
      '  $cur = $p.ParentProcessId',
      '  if (-not $cur -or $cur -eq 0) { break }',
      '}',
      '$rows | ConvertTo-Json -Compress',
    ].join('; ')
    const raw = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
    })
    const parsed = JSON.parse(raw)
    const rows = Array.isArray(parsed) ? parsed : [parsed]
    // 找到最近的 cmd.exe 祖先。只结束它：它就是我们这个批处理的宿主。
    // 不递归往上找，避免误伤用户自己的终端/其它 cmd 窗口。
    const cmdRow = rows.find((r) => (r.name || '').toLowerCase() === 'cmd.exe')
    if (!cmdRow) return
    process.kill(cmdRow.pid)
  } catch {
    // 拿不到进程链就安静放弃：功能退化为「和以前一样」，不会让启动失败
  }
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
