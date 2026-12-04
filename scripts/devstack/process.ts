/**
 * scripts/devstack/process.ts —— 受管子进程
 * ==========================================
 *
 * 每个服务一个受管子进程：日志落盘、就绪探测、优雅停止 + 强杀兜底。
 * 服务意外退出时通过 onExit 通知入口，由入口取消整个会话。
 */

import { spawn } from 'node:child_process'
import type { ChildProcess, ChildProcessByStdio } from 'node:child_process'
import { closeSync, createWriteStream, openSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import type { Interface as ReadlineInterface } from 'node:readline'
import type { Readable } from 'node:stream'
import { setTimeout as delay } from 'node:timers/promises'
import type { ServiceName, ServiceOptions } from './types.ts'
import { log } from './util.ts'

const windows = process.platform === 'win32'

/** 子进程退出结果 */
interface ExitResult {
  code: number | null
  exitSignal: NodeJS.Signals | null
  error?: Error
}

/** createService() 返回的服务句柄：一个服务同时只允许一个受管实例 */
export interface Service {
  start(options: ServiceOptions): Promise<void>
  stop(): Promise<void>
}

/** 一个已启动的受管子进程实例 */
interface OwnedService {
  waitForStartup(options: Pick<ServiceOptions, 'timeoutMs' | 'isReady' | 'afterReady'>): Promise<void>
  stop(): Promise<void>
}

/** 优雅停止（pg_ctl stop 之类的外部命令）最多等这么久，超时改走强杀 */
const GRACEFUL_STOP_TIMEOUT_MS = 8000

function isAlive(child: ChildProcess): boolean {
  return child.pid !== undefined && child.exitCode === null && child.signalCode === null
}

/** 短命控制命令（pg_ctl / taskkill）：带超时，不继承控制台句柄 */
export function runControlCommand(command: string, args: string[], timeoutMs = 4000): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const child = spawn(command, args, { stdio: 'ignore', windowsHide: true })
    const done = (ok: boolean) => {
      clearTimeout(timer)
      resolve(ok)
    }
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      done(false)
    }, timeoutMs)
    child.once('error', () => done(false))
    child.once('exit', (code) => done(code === 0))
  })
}

/**
 * 杀掉受管子进程的整棵进程树（Unix 上子进程须自领进程组）。
 *
 * Windows 上先用 child.kill()（TerminateProcess，实测 4ms 内触发 'close'），
 * taskkill /T /F 只用来兜底扫掉它可能留下的子进程——那是外部进程，光启动就要
 * 120ms+，早期把它当主手段，三个服务串起来就是十几秒，Ctrl+C 后终端「卡一会儿」。
 */
export async function terminateProcessTree(child: ChildProcess, signal: NodeJS.Signals = 'SIGKILL', { tree = false }: { tree?: boolean } = {}): Promise<void> {
  if (!child.pid) return
  if (windows) {
    if (isAlive(child)) child.kill('SIGKILL')
    if (!tree) return
    const root = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows'
    await runControlCommand(join(root, 'System32', 'taskkill.exe'), ['/PID', String(child.pid), '/T', '/F'])
    return
  }
  try {
    process.kill(-child.pid, signal)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
  }
}

async function completedWithin(promise: Promise<unknown>, timeoutMs: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined
  try {
    return await Promise.race([
      promise.then(() => true),
      new Promise<boolean>((resolve) => { timer = setTimeout(resolve, timeoutMs, false) }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

function spawnOwnedService(name: ServiceName, label: string, options: ServiceOptions): OwnedService {
  const { command, args = [], cwd, env, logFile, signal, onOutput, onExit, readyPattern, gracefulStop } = options
  const fd = openSync(logFile, 'a')
  let child: ChildProcessByStdio<null, Readable, Readable>
  try {
    child = spawn(command, args, {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: !windows,
      windowsHide: true,
    })
  } catch (error) {
    closeSync(fd)
    throw error
  }

  const output = createWriteStream(logFile, { fd })
  let sawReadyOutput = !readyPattern
  const readers: ReadlineInterface[] = []
  for (const stream of ['stdout', 'stderr'] as const) {
    const pipe = child[stream]
    pipe.on('data', (chunk) => {
      if (!output.destroyed && !output.write(chunk)) {
        pipe.pause()
        output.once('drain', () => pipe.resume())
      }
    })
    const lines = createInterface({ input: pipe, crlfDelay: Infinity })
    readers.push(lines)
    lines.on('line', (text) => {
      if (!sawReadyOutput) sawReadyOutput = readyPattern!.test(text)
      onOutput?.(name, text, stream)
    })
    lines.on('error', (error: Error) => log.warn(label + ' 日志读取失败：' + error.message))
  }
  output.once('error', (error: Error) => {
    log.warn(label + ' 日志写入失败：' + error.message)
    child.stdout.resume()
    child.stderr.resume()
  })

  let ready = false
  let stopping: Promise<void> | undefined
  let exitResult: ExitResult | undefined
  const exited = new Promise<ExitResult>((resolve) => {
    const recordExit = (code: number | null, exitSignal: NodeJS.Signals | null, error?: Error) => {
      exitResult = { code, exitSignal, error }
      resolve(exitResult)
      if (ready && !stopping && !signal?.aborted) onExit?.(name, code, exitSignal, error ?? undefined)
    }
    child.once('exit', recordExit)
    child.on('error', (error) => {
      if (!child.pid) recordExit(null, null, error)
    })
  })
  const logClosed = new Promise<void>((resolve) => output.once('close', resolve))
  const closed = new Promise<void>((resolve) => {
    child.once('exit', () => {
      // 进程已退出：主动关掉 readline 接口并销毁管道，让 'close' 立刻触发。
      // Windows 上 readline 挂着的管道会拖住 close 事件整整 3 秒（实测），
      // 三个服务并发停也逃不掉这 3 秒——这正是 Ctrl+C 后终端「卡一会儿」的根因。
      for (const reader of readers) reader.close()
      child.stdout?.destroy()
      child.stderr?.destroy()
    })
    child.once('close', () => {
      // 日志流落盘交给线程池慢慢做，不阻塞收尾：这里在 'close'（管道全部关闭）时就
      // 认定服务已停。runLog.close() 最后会统一等它刷完。
      output.end()
      resolve()
      void logClosed
    })
  })

  function startupError({ code, exitSignal, error }: ExitResult): Error {
    return new Error(label + ' 启动失败：' + (error?.message || '进程提前退出（' + (exitSignal ?? code) + '）') + '，见 ' + logFile, { cause: error })
  }

  async function waitForStartup({ timeoutMs, isReady = () => true, afterReady }: Pick<ServiceOptions, 'timeoutMs' | 'isReady' | 'afterReady'>): Promise<void> {
    const startup = new AbortController()
    const abort = () => startup.abort(signal!.reason)
    signal?.addEventListener('abort', abort, { once: true })
    if (signal?.aborted) abort()
    const timer = setTimeout(() => startup.abort(new Error(label + ' 启动超时，见 ' + logFile)), timeoutMs)
    const interrupted = new Promise<never>((_, reject) => {
      if (startup.signal.aborted) reject(startup.signal.reason)
      else startup.signal.addEventListener('abort', () => reject(startup.signal.reason), { once: true })
    })
    const prepare = async () => {
      while (!sawReadyOutput || !(await isReady(child))) {
        await delay(100, undefined, { signal: startup.signal })
      }
      clearTimeout(timer)
      startup.signal.throwIfAborted()
      if (exitResult) throw startupError(exitResult)
      await afterReady?.(startup.signal)
    }
    try {
      await Promise.race([prepare(), interrupted, exited.then((result) => { throw startupError(result) })])
      startup.signal.throwIfAborted()
      if (exitResult) throw startupError(exitResult)
      if (stopping) throw new Error(label + ' 已停止启动')
      ready = true
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      startup.abort()
    }
  }

  async function stopChild() {
    const T0 = performance.now()
    const dbg = (m: string) => { if (process.env.STACK_DEBUG) process.stderr.write('[stop ' + label + ' +' + Math.round(performance.now() - T0) + 'ms] ' + m + '\n') }
    dbg('begin alive=' + isAlive(child) + ' graceful=' + Boolean(gracefulStop))
    if (isAlive(child)) {
      // 有优雅停止手段（pg_ctl stop）就先用它。注意：没有 gracefulStop 的服务
      // **必须**走强杀——早期写法把「gracefulStop 不存在」也算作 signaled=true，
      // 导致 terminateProcessTree 被整个跳过，进程根本没被杀，closed 要等到 3s
      // 兜底超时才放行。这就是 Ctrl+C 后后端 / Redis 各「卡 3 秒」的根因。
      let stopped = false
      if (gracefulStop) {
        stopped = await completedWithin(Promise.resolve(gracefulStop(child)), GRACEFUL_STOP_TIMEOUT_MS)
          .catch(() => false)
        dbg('graceful signaled=' + stopped + ' alive=' + isAlive(child))
      }
      if (!stopped && isAlive(child)) await terminateProcessTree(child, 'SIGTERM')
      dbg('after kill alive=' + isAlive(child) + ' exitCode=' + child.exitCode)
    }
    // 关键：等的是**真实的 close 事件**，不是固定超时。进程被杀后几百毫秒内就会 close，
    // 之前这里固定等 2.5s 才放行，三个服务串起来就是十几秒——这正是 Ctrl+C 后终端
    // 「卡一会儿」的来源。超时只是兜底。
    const finished = await completedWithin(closed, gracefulStop ? 8000 : 3000)
    if (finished && windows) return
    // Unix 或尚未收到 close：再补一次整树强杀（Windows 上带 /T，扫掉孙进程），然后等它真的退出
    await terminateProcessTree(child, 'SIGKILL', { tree: true })
    if (!(await completedWithin(closed, 3000))) {
      throw new Error(label + ' 停止超时（PID ' + child.pid + '），见 ' + logFile)
    }
  }

  return {
    waitForStartup,
    stop() {
      stopping ??= stopChild().catch((error: unknown) => {
        stopping = undefined
        throw error
      })
      return stopping
    },
  }
}

/** 一个服务同时只允许一个受管实例（含启动中 / 停止中） */
export function createService(name: ServiceName, label: string): Service {
  let current: OwnedService | undefined
  async function stopRun(run: OwnedService): Promise<void> {
    await run.stop()
    if (run === current) current = undefined
  }
  return {
    async start(options: ServiceOptions): Promise<void> {
      options.signal?.throwIfAborted()
      if (current) throw new Error(label + ' 已由当前开发栈启动')
      const run = spawnOwnedService(name, label, options)
      current = run
      try {
        await run.waitForStartup(options)
      } catch (error) {
        try {
          await stopRun(run)
        } catch (stopError) {
          throw new AggregateError(
            [error, stopError],
            (error instanceof Error ? error.message : String(error)) + '\n' + (stopError instanceof Error ? stopError.message : String(stopError)),
          )
        }
        throw error
      }
    },
    async stop(): Promise<void> {
      if (current) await stopRun(current)
    },
  }
}
