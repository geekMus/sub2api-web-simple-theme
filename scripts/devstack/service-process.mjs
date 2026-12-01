import { spawn } from 'node:child_process'
import { closeSync, createWriteStream, openSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { log } from './util.mjs'

const windows = process.platform === 'win32'

/** 优雅停止（pg_ctl stop 之类的外部命令）最多等这么久，超时改走强杀 */
const GRACEFUL_STOP_TIMEOUT_MS = 8000

function isAlive(child) {
  return child.pid !== undefined && child.exitCode === null && child.signalCode === null
}

/** Run a short process-control command with a deadline and no inherited console handles. */
export function runControlCommand(command, args, timeoutMs = 4000) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: 'ignore', windowsHide: true })
    const done = (ok) => {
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

/** Signal the tree of an owned child. On Unix the child must lead its own process group. */
export async function terminateProcessTree(child, signal = 'SIGKILL') {
  if (!child.pid) return
  if (windows) {
    if (!isAlive(child)) return
    const root = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows'
    const killed = await runControlCommand(join(root, 'System32', 'taskkill.exe'), ['/PID', String(child.pid), '/T', '/F'])
    if (!killed && isAlive(child)) child.kill('SIGKILL')
    return
  }
  try {
    process.kill(-child.pid, signal)
  } catch (error) {
    if (error.code !== 'ESRCH') throw error
  }
}

async function completedWithin(promise, timeoutMs) {
  let timer
  try {
    return await Promise.race([
      promise.then(() => true),
      new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs, false) }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

function spawnOwnedService(name, label, options) {
  const { command, args = [], cwd, env, logFile, signal, onOutput, onExit, readyPattern, gracefulStop } = options
  const fd = openSync(logFile, 'a')
  let child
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
  for (const stream of ['stdout', 'stderr']) {
    const pipe = child[stream]
    pipe.on('data', (chunk) => {
      if (!output.destroyed && !output.write(chunk)) {
        pipe.pause()
        output.once('drain', () => pipe.resume())
      }
    })
    const lines = createInterface({ input: pipe, crlfDelay: Infinity })
    lines.on('line', (text) => {
      if (!sawReadyOutput) sawReadyOutput = readyPattern.test(text)
      onOutput?.(name, text, stream)
    })
    lines.on('error', (error) => log.warn(label + ' 日志读取失败：' + error.message))
  }
  output.once('error', (error) => {
    log.warn(label + ' 日志写入失败：' + error.message)
    child.stdout.resume()
    child.stderr.resume()
  })

  let ready = false
  let stopping
  let exitResult
  const exited = new Promise((resolve) => {
    const recordExit = (code, exitSignal, error) => {
      exitResult = { code, exitSignal, error }
      resolve(exitResult)
      if (ready && !stopping && !signal?.aborted) onExit?.(name, code, exitSignal)
    }
    child.once('exit', recordExit)
    child.on('error', (error) => {
      if (!child.pid) recordExit(null, null, error)
    })
  })
  const logClosed = new Promise((resolve) => output.once('close', resolve))
  const closed = new Promise((resolve) => {
    child.once('close', () => {
      output.end()
      resolve(logClosed)
    })
  })

  function startupError({ code, exitSignal, error }) {
    return new Error(label + ' 启动失败：' + (error?.message || '进程提前退出（' + (exitSignal ?? code) + '）') + '，见 ' + logFile, { cause: error })
  }

  async function waitForStartup({ timeoutMs, isReady = () => true, afterReady }) {
    const startup = new AbortController()
    const abort = () => startup.abort(signal.reason)
    signal?.addEventListener('abort', abort, { once: true })
    if (signal?.aborted) abort()
    const timer = setTimeout(() => startup.abort(new Error(label + ' 启动超时，见 ' + logFile)), timeoutMs)
    const interrupted = new Promise((_, reject) => {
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
    if (isAlive(child)) {
      // gracefulStop 可能是外部命令（pg_ctl stop），它自己不受 AbortSignal 控制。
      // 不加超时的话，命令挂住就会把整个收尾流程拖死，进程永远不退出。
      const signaled = await completedWithin(Promise.resolve(gracefulStop?.(child)), GRACEFUL_STOP_TIMEOUT_MS)
        .catch(() => false)
      if (!signaled) await terminateProcessTree(child, 'SIGTERM')
    }
    const finished = await completedWithin(closed, gracefulStop ? 8000 : 2500)
    if (finished && windows) return
    // On Unix descendants may still exist after their group leader has exited.
    await terminateProcessTree(child)
    if (!finished && !(await completedWithin(closed, 3000))) {
      throw new Error(label + ' 停止超时（PID ' + child.pid + '），见 ' + logFile)
    }
  }

  return {
    waitForStartup,
    stop() {
      stopping ??= stopChild().catch((error) => {
        stopping = undefined
        throw error
      })
      return stopping
    },
  }
}

/** Keep one owned child per service, including while it is starting or stopping. */
export function createService(name, label) {
  let current
  async function stopRun(run) {
    await run.stop()
    if (run === current) current = undefined
  }
  return {
    async start(options) {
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
          throw new AggregateError([error, stopError], error.message + '\n' + stopError.message)
        }
        throw error
      }
    },
    async stop() {
      if (current) await stopRun(current)
    },
  }
}
