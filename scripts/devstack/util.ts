/**
 * scripts/devstack/util.ts —— 通用工具（下载 / 解压 / 进程 / 日志）
 * ================================================================
 *
 * 纯 Node 实现，不依赖 bash / pwsh / 7z；解压用系统自带 tar
 * （Windows 10+ 是 bsdtar，同时支持 zip 与 tar.xz）。
 */

import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import type { ChildProcess, SpawnOptions } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'
import mri from 'mri'
import color from 'picocolors'
import type { DownloadProgressSink, Logger } from './types.ts'

/** 单行文本输出口（日志 / 子进程输出） */
type TextSink = (text: string) => void

/** 运行外部命令并捕获输出的结果 */
export interface CaptureResult {
  code: number
  stdout: string
  stderr: string
}

/** capture() 的选项：cancelOnShutdown 时 Ctrl+C 一并杀掉该命令，其余透传 spawn */
interface CaptureOptions extends SpawnOptions {
  cancelOnShutdown?: boolean
}

/** extract() 的选项 */
interface ExtractOptions {
  strip?: number
  members?: string[] | null
  quiet?: boolean
}

/** 日志输出口。默认写 stdout；进度渲染期间可挂 sink 转发。 */
let logSink: TextSink | null = null
export function setLogSink(sink: TextSink | null): void {
  logSink = sink
}

/**
 * 日志静音：任务板已经表达了常规状态，模块内部 log.ok 再打一遍就是重复。
 * 用计数支持嵌套；warn / err 始终放行。
 */
let muteDepth = 0
export function muteModuleLogs() {
  muteDepth += 1
  return () => { muteDepth = Math.max(0, muteDepth - 1) }
}

const emit = (colorFn: (text: string) => string, prefix: string, msg: string, fallback: (line: string) => void, { allowWhenMuted = false }: { allowWhenMuted?: boolean } = {}): void => {
  if (muteDepth > 0 && !allowWhenMuted) return
  const line = colorFn(prefix) + msg
  if (logSink) logSink(line)
  else fallback(line)
}

export const log: Logger = {
  step: (msg) => emit(color.cyan, '🔹 ', msg, console.log),
  ok: (msg) => emit(color.green, '🟢 ', msg, console.log),
  warn: (msg) => emit(color.yellow, '⚠️ ', msg, console.warn, { allowWhenMuted: true }),
  err: (msg) => emit(color.red, '🔴 ', msg, console.error, { allowWhenMuted: true }),
  dim: (msg) => emit(color.dim, '  ', msg, console.log),
}

export function fail(message: string, code = 1): void {
  log.err(message)
  process.exit(code)
}

/** 下载进度回调：{ label, received, total, percent, detail, done } */
let downloadProgressSink: DownloadProgressSink | null = null
export function setDownloadProgressSink(sink: DownloadProgressSink | null): void {
  downloadProgressSink = sink
}

export function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true })
}

/** 读 JSON 文件；不存在或解析失败返回 fallback。形状由调用方断言 */
export function readJson(path: string, fallback: unknown = null): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return fallback
  }
}

export function writeJson(path: string, value: unknown): void {
  ensureDir(dirname(path))
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n')
}

export function fileSize(path: string): number {
  try {
    return statSync(path).size
  } catch {
    return 0
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise<void>((r) => setTimeout(r, ms))
}

export function parseArgs(argv: string[] = process.argv.slice(2)) {
  return mri(argv)
}

/**
 * 全局取消：Ctrl+C 时由入口调用，进行中的下载立刻断连并清掉 .part，
 * 登记过的外部命令一并杀掉，不留孤儿进程。
 */
const abortController = new AbortController()
const activeChildren = new Set<ChildProcess>()

export function abortAll(reason = '已取消'): void {
  if (abortController.signal.aborted) return
  abortController.abort(new Error(reason))
  const children = [...activeChildren]
  if (children.length) {
    void import('./process.ts').then(({ terminateProcessTree }) =>
      Promise.allSettled(children.map((child) => terminateProcessTree(child, 'SIGKILL', { tree: true }))),
    )
  }
}

/** 兼容旧调用名（upstream.ts 等） */
export const abortDownloads = abortAll

/**
 * 卡死判定：这么多毫秒没收到**任何字节**才认为连接死了（只防真卡死，不评判速度）。
 *
 * 60 秒是刻意放宽的：国内连 Maven Central / GitHub 实测只有 0.1~0.6MB/s，
 * 接收过程常出现短暂停顿。原来的 20 秒阈值在这种网络下会误判——一个大包
 * 下到一半被判定「卡死」然后丢弃重来，反而永远下不完。真正断开的连接一般
 * 几秒内就报错，不需要靠 20 秒去判。
 */
const STALL_MS = Number(process.env.STACK_DOWNLOAD_STALL_MS || 60000)

/**
 * 下载（带进度、重定向跟随、候选源回退）。
 *
 * url 可为候选地址数组（mirrors.ts 生成，镜像优先、官方兜底）。
 * 换源条件：连不上 / 非 200 / STALL_MS 内一个字节都没收到。
 * 卡死检测用**本次尝试专属**的 controller——绝不能 abort 全局取消开关，
 * 否则一次卡死会让后续所有下载永远抛 AbortError。
 */
/** 计算文件 sha256（安装阶段文件通常 < 50MB，同步读取足够） */
export function sha256File(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

/** 校验文件 sha256；没有期望值时返回 true（是否提示由调用方决定） */
export function verifyFileSha256(file: string, expected?: string): boolean {
  if (!expected) return true
  try {
    return sha256File(file) === expected
  } catch {
    return false
  }
}

export async function download(url: string | string[], destPath: string, { label = basename(destPath), sha256 }: { label?: string; sha256?: string } = {}): Promise<string> {
  ensureDir(dirname(destPath))
  const tmp = destPath + '.part'
  const candidates = Array.isArray(url) ? url : [url]

  const abortError = () => {
    const err = new Error(abortController.signal.reason?.message || '已取消')
    err.name = 'AbortError'
    return err
  }
  const throwIfAborted = () => {
    if (abortController.signal.aborted) {
      rmSync(tmp, { force: true })
      throw abortError()
    }
  }

  const notify = (detail: string) => {
    if (downloadProgressSink) downloadProgressSink({ label, detail, percent: null, total: 0, received: 0 })
    else log.dim('  ' + label + ' ' + detail)
  }

  const downloadFrom = async (currentUrl: string): Promise<'ok' | 'stall'> => {
    let stalled = false
    let lastChunkAt = Date.now()
    const startedAt = Date.now()
    const stall = new AbortController()
    const signal = AbortSignal.any([abortController.signal, stall.signal])

    const watchdog = setInterval(() => {
      if (stall.signal.aborted) return
      if (Date.now() - lastChunkAt > STALL_MS) {
        stalled = true
        stall.abort(new Error('卡死'))
      }
    }, 500)
    watchdog.unref?.()

    let received = 0
    let lastPrint = 0
    try {
      // 用运行时自带的全局 fetch：它原生跟随重定向（GitHub release 的 302 链），
      // 不需要 undici 的 redirect interceptor。早期版本用 npm 包 undici 的 Agent.compose()，
      // 那是 Node 内置 undici 才有的 API，在 Bun 下不存在（启动器换成 bun 后首次下载直接炸）。
      const res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: { 'user-agent': 'sub2api-devstack/1.0', accept: '*/*' },
        signal,
      })
      if (res.status !== 200) {
        await res.body?.cancel()
        throw new Error('HTTP ' + res.status + '：' + currentUrl)
      }
      if (!res.body) throw new Error('响应没有 body：' + currentUrl)
      const total = Number(res.headers.get('content-length') || 0)
      const out = createWriteStream(tmp)

      // 背压交给 pipeline 处理。
      //
      // 手写 `for await (chunk) { if (!out.write(chunk)) await once(out,'drain') }`
      // 是错的：res.body 的迭代和可写流的 drain 不在同一个节奏上，drain 可能在
      // 我们挂上监听器之前就发过了，于是永久挂起——实测下载几十 MB 的文件会卡住
      // 不动（.part 停在某个大小），而同样的 URL 用 curl 几秒就下完。
      // pipeline 保证正确的暂停/恢复，并在任一端出错时一起报错。
      // fetch 的 res.body 是 Web ReadableStream，要用 Readable.fromWeb() 包一层才能进 pipeline
      // （早期用 undici 的 request() 时它是异步可迭代流，那时是 Readable.from()）。
      //
      // 进度统计必须走 Transform 而不是给 source 挂 'data' 监听：
      // 同时挂 'data' 又交给 pipeline，等于两个消费者抢同一个流，
      // 数据会被分流、速度掉到几乎不前进（实测 22MB 的文件卡在 29%）。
      const counted = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          received += chunk.length
          lastChunkAt = Date.now()
          const now = Date.now()
          if (now - lastPrint >= 400) {
            lastPrint = now
            const mb = (received / 1048576).toFixed(1)
            const totalMb = total ? (total / 1048576).toFixed(1) : null
            const percent = total ? Math.floor((received / total) * 100) : null
            const speed = (received / 1048576 / Math.max(0.001, (now - startedAt) / 1000)).toFixed(1)
            const detail = mb + (totalMb ? ' / ' + totalMb : '') + 'MB · ' + speed + 'MB/s'
            if (downloadProgressSink) downloadProgressSink({ label, received, total, percent, detail })
            else process.stdout.write('\r  ' + label + ' ' + mb + 'MB' + (percent != null ? ' (' + percent + '%)' : '') + '  ' + speed + 'MB/s   ')
          }
          callback(null, chunk)
        },
      })
      await pipeline(Readable.fromWeb(res.body as WebReadableStream<Uint8Array>), counted, out)
      return 'ok'
    } catch (err) {
      if (stalled && !abortController.signal.aborted) return 'stall'
      if (abortController.signal.aborted) throw abortError()
      throw err
    } finally {
      clearInterval(watchdog)
      if (!downloadProgressSink) process.stdout.write('\r' + ' '.repeat(72) + '\r')
    }
  }

  let lastError: unknown = null
  for (let i = 0; i < candidates.length; i += 1) {
    throwIfAborted()
    if (candidates.length > 1 && i > 0) notify('换源 ' + (i + 1) + '/' + candidates.length + '…')
    try {
      const result = await downloadFrom(candidates[i])
      if (result === 'ok') {
        throwIfAborted()
        if (sha256) {
          const actual = sha256File(tmp)
          if (actual !== sha256) {
            rmSync(tmp, { force: true })
            throw new Error(label + ' 完整性校验失败：sha256 不匹配（期望 ' + sha256 + '，实际 ' + actual + '）')
          }
        } else {
          log.dim('  ' + label + ' 未配置 sha256，跳过完整性校验')
        }
        rmSync(destPath, { force: true })
        renameSync(tmp, destPath)
        const size = (fileSize(destPath) / 1048576).toFixed(1) + 'MB'
        if (downloadProgressSink) downloadProgressSink({ label, detail: size, done: true, percent: null, total: 0, received: 0 })
        else log.ok(label + ' 下载完成（' + size + '）')
        return destPath
      }
      rmSync(tmp, { force: true })
      lastError = new Error('连接卡死')
      if (candidates.length > 1) notify('源 ' + (i + 1) + ' 卡住，换下一个…')
    } catch (err) {
      rmSync(tmp, { force: true })
      if (abortController.signal.aborted) throw abortError()
      lastError = err
      if (candidates.length > 1) notify('源 ' + (i + 1) + ' 不可用，换下一个…')
    }
  }
  throw lastError instanceof Error ? lastError : new Error(label + ' 下载失败：没有可用的下载源')
}

/**
 * 子进程输出接收器。进度渲染期间外部命令不能直接继承 stdio
 * （会把光标挪走导致任务区错位），改为捕获：成功丢弃，失败透出尾部。
 */
let childOutputSink: TextSink | null = null
export function setChildOutputSink(sink: TextSink | null): void {
  childOutputSink = sink
}

/** 运行外部命令，返回退出码 */
export function run(cmd: string, args: string[], options: SpawnOptions = {}): Promise<number> {
  abortController.signal.throwIfAborted()
  return new Promise<number>((resolvePromise) => {
    const captureOutput = Boolean(childOutputSink)
    const child = spawn(cmd, args, {
      shell: false,
      detached: process.platform !== 'win32',
      windowsHide: true,
      ...options,
      stdio: captureOutput ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    })
    activeChildren.add(child)
    let out = ''
    if (captureOutput) {
      child.stdout?.on('data', (d) => (out += d.toString()))
      child.stderr?.on('data', (d) => (out += d.toString()))
    }
    child.on('error', (err) => {
      activeChildren.delete(child)
      log.err('无法执行 ' + cmd + '：' + err.message)
      resolvePromise(127)
    })
    child.on('close', (code) => {
      activeChildren.delete(child)
      const exitCode = code ?? 1
      if (captureOutput && exitCode !== 0 && childOutputSink) {
        const tail = out.trim().split(/\r?\n/).slice(-8).join('\n')
        if (tail) childOutputSink(tail)
      }
      resolvePromise(exitCode)
    })
  })
}

/** 运行外部命令并捕获输出（initdb / git ls-remote 等短命令） */
export function capture(cmd: string, args: string[], { cancelOnShutdown = false, ...options }: CaptureOptions = {}): Promise<CaptureResult> {
  if (cancelOnShutdown) abortController.signal.throwIfAborted()
  return new Promise<CaptureResult>((resolvePromise) => {
    const child = spawn(cmd, args, {
      shell: false,
      detached: cancelOnShutdown && process.platform !== 'win32',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      ...options,
    })
    if (cancelOnShutdown) activeChildren.add(child)
    let stdout = ''
    let stderr = ''
    let spawnError: Error | undefined
    child.stdout?.on('data', (d) => (stdout += d.toString()))
    child.stderr?.on('data', (d) => (stderr += d.toString()))
    child.on('error', (error) => { if (!child.pid) spawnError = error })
    child.once('close', (code) => {
      activeChildren.delete(child)
      resolvePromise({ code: code ?? (spawnError ? 127 : 1), stdout, stderr: stderr || spawnError?.message || '' })
    })
  })
}

/**
 * 解压 zip / tar.gz / tar.xz。
 * Windows 固定用系统 bsdtar（%SystemRoot%\System32\tar.exe）：
 * Git Bash 的 GNU tar 会把 D:\ 当远程主机，且不支持 zip。
 */
export async function extract(archivePath: string, destDir: string, { strip = 0, members = null, quiet = false }: ExtractOptions = {}): Promise<void> {
  ensureDir(destDir)
  const args = ['-xf', archivePath, '-C', destDir]
  if (strip > 0) args.push('--strip-components=' + strip)
  if (members && members.length) args.push(...members)
  const code = await run(tarBinary(), args)
  if (code !== 0) throw new Error('解压失败：' + archivePath)
  if (!quiet) log.ok('解压完成 → ' + destDir)
}

function tarBinary() {
  if (process.platform !== 'win32') return 'tar'
  const systemRoot = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows'
  const systemTar = join(systemRoot, 'System32', 'tar.exe')
  if (existsSync(systemTar)) return systemTar
  throw new Error('找不到系统自带的 tar（' + systemTar + '）。Windows 10 1803+ 自带；请升级系统，或在 PATH 中提供 bsdtar。')
}

/** 端口是否被占用 */
export async function isPortBusy(port: number, host = '127.0.0.1'): Promise<boolean> {
  const net = await import('node:net')
  return new Promise<boolean>((resolvePromise) => {
    const socket = net.createConnection({ port, host })
    const done = (busy: boolean) => {
      socket.destroy()
      resolvePromise(busy)
    }
    socket.setTimeout(700)
    socket.on('connect', () => done(true))
    socket.on('timeout', () => done(false))
    socket.on('error', () => done(false))
  })
}

/**
 * 准备开发栈目录，并修掉可能从父目录继承的破坏性 ACL。
 *
 * 部分 Windows 环境会给项目根挂 Everyone:(CI)(DENY)(DC) 的继承规则，
 * .devstack 继承后 PostgreSQL 无法工作（initdb 权限失败 / 共享内存 1314）。
 * 只修 .devstack 这一层；先零成本检测（看目录自身有无 (I)/DENY），修过就跳过。
 */
export async function prepareStackDir(dir: string): Promise<void> {
  ensureDir(dir)
  if (process.platform !== 'win32') return

  const icacls = (args: string[]) =>
    new Promise<void>((resolvePromise) => {
      const child = spawn('icacls', args, { stdio: 'ignore', shell: false })
      child.on('error', () => resolvePromise())
      child.on('close', () => resolvePromise())
    })
  const icaclsRead = (args: string[]) =>
    new Promise<string>((resolvePromise) => {
      const child = spawn('icacls', args, { stdio: ['ignore', 'pipe', 'ignore'], shell: false })
      let out = ''
      child.stdout?.on('data', (d) => (out += d.toString()))
      child.on('error', () => resolvePromise(''))
      child.on('close', () => resolvePromise(out))
    })

  const listing = await icaclsRead([dir])
  if (listing && !/\(I\)/.test(listing) && !/\(DENY\)/.test(listing)) return

  await icacls([dir, '/inheritance:d'])
  await icacls([dir, '/remove:d', 'Everyone', '/T', '/C'])
  const user = process.env.USERNAME || ''
  if (user) await icacls([dir, '/grant', user + ':(OI)(CI)F', '/T', '/C'])
}

// 注：早期还有个 suppressBatchPrompt()，用来结束承载脚本的 cmd.exe（旧的包管理器在 Windows 上
// 用 cmd 跑脚本，Ctrl+C 时它会卡在「终止批处理操作吗(Y/N)?」）。启动器换成 bun 后
// 脚本被直接 exec，中间没有 cmd.exe，这个函数连同它 1~2s 的 powershell 开销一起退役。
