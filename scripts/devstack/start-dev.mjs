#!/usr/bin/env node
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { getPort } from './paths.mjs'
import { assertBackendPortsFree, getFrontendPort } from './ports.mjs'
import { createProgress } from './progress.mjs'
import { startRunLog } from './run-log.mjs'
import { openSession } from './session-control.mjs'
import { startFrontend } from './frontend.mjs'
import { attachProgress, prepareStack, startStack, stopStack } from './lifecycle.mjs'
import { isSetupPending, restartBackend, setupWizardUrl, waitForSetupComplete } from './backend.mjs'
import { abortDownloads, log, parseArgs, setChildOutputSink, setDownloadProgressSink, setLogSink } from './util.mjs'

/** 在 Windows 交互终端直接读取 Ctrl+C，避免 cmd.exe 把它当成中止批处理。 */
function handleInterrupt(interrupt) {
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP']
  if (process.platform === 'win32') signals.push('SIGBREAK')
  for (const signal of signals) process.on(signal, interrupt)

  const input = process.stdin
  const wasRaw = input.isRaw
  let raw = false
  const onInput = (data) => { if (data.includes(3)) interrupt() }
  if (process.platform === 'win32' && input.isTTY) {
    try {
      input.setRawMode(true)
      raw = !wasRaw
      input.on('data', onInput)
    } catch {
      // 有的终端只提供只读控制台句柄，继续依赖系统信号。
    }
  }
  return () => {
    if (input.listenerCount('data') && input.listeners('data').includes(onInput)) {
      input.removeListener('data', onInput)
      if (raw) input.setRawMode(false)
      input.pause()
    }
    for (const signal of signals) process.removeListener(signal, interrupt)
  }
}

async function warmupFrontend(progress, port, signal) {
  const urls = ['/', '/src/main.ts', '/src/App.vue', '/src/style.css', '/src/router/index.ts']
  let warmed = 0
  for (const [i, path] of urls.entries()) {
    signal.throwIfAborted()
    progress.update('frontend', { detail: '预热 ' + (i + 1) + '/' + urls.length, percent: (i / urls.length) * 100 })
    try {
      const response = await fetch('http://127.0.0.1:' + port + path, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      })
      await response.arrayBuffer()
      if (response.ok) warmed += 1
    } catch {
      signal.throwIfAborted()
    }
  }
  signal.throwIfAborted()
  progress.done('frontend', 'port ' + port + '  预热 ' + warmed + '/' + urls.length)
}

export async function runDev({ frontend = true, stack = true, backend = true, setup = false, force = false, port, command = 'pnpm dev' } = {}) {
  const controller = new AbortController()
  const { signal } = controller
  function cancel(reason = new DOMException('已收到停止请求', 'AbortError')) {
    if (signal.aborted) return
    controller.abort(reason)
    abortDownloads(reason.message)
  }
  const restoreTerminal = handleInterrupt(() => cancel())
  let releaseSession
  let runLog
  let progress
  let detachProgress
  let vite
  let stackStarted = false
  let exitCode = 0

  function write(line, stream = process.stdout) {
    runLog?.write(line + '\n')
    stream.write(line + '\n')
  }

  function startProgress(title) {
    progress = createProgress({ title, onRender: (text) => runLog?.write(text + '\n') })
    progress.start()
    detachProgress = attachProgress(progress, setLogSink, setDownloadProgressSink, setChildOutputSink)
    return progress
  }

  function stopProgress() {
    if (!progress) return
    detachProgress()
    progress.stop()
    progress = null
  }

  const serviceOptions = {
    signal,
    onOutput(name, text, stream) {
      const line = '[' + name + '] ' + text
      if (progress) runLog?.write(line + '\n')
      else write(line, stream === 'stderr' ? process.stderr : process.stdout)
    },
    onExit(name, code, exitSignal, error) {
      cancel(new Error(name + ' 意外退出（' + (error?.message ?? exitSignal ?? code ?? '未知原因') + '）'))
    },
  }

  try {
    const preferredPort = frontend ? getFrontendPort(port) : undefined
    if (stack) releaseSession = await openSession('stack', () => cancel())
    signal.throwIfAborted()
    const started = Date.now()
    const starting = startProgress('devstack')
    let actualPort

    if (stack) {
      starting.update('ports', { detail: '检查固定端口' })
      try {
        await assertBackendPortsFree({ backend })
        starting.done('ports', '固定端口可用')
      } catch (error) {
        starting.fail('ports', error.message)
        throw error
      }
      signal.throwIfAborted()
      runLog = startRunLog(command)
      await prepareStack(starting, { force, signal })
      const needsSetup = setup && backend && isSetupPending()
      if (setup && !needsSetup) log.dim('检测到已初始化，跳过安装向导')
      signal.throwIfAborted()
      stackStarted = true
      await startStack(starting, { withBackend: backend, setup, ...serviceOptions })

      if (needsSetup) {
        stopProgress()
        write('安装向导  ' + setupWizardUrl())
        write('数据库    127.0.0.1:' + getPort('postgres') + '  user/pass/db: sub2api / sub2api / postgres')
        write('缓存      127.0.0.1:' + getPort('redis'))
        write('完成向导后自动重启后端。按 Ctrl+C 停止本次会话。')
        await waitForSetupComplete({ signal })
        const restarting = startProgress('安装已完成')
        restarting.update('backend', { detail: '重启到正常模式' })
        await restartBackend(serviceOptions)
        restarting.done('backend', 'port ' + getPort('backend'))
      }
    }

    if (!stack) runLog = startRunLog(command, { standaloneFrontend: true })

    if (frontend) {
      progress.update('frontend', { detail: '启动 Vite' })
      vite = startFrontend(preferredPort, serviceOptions)
      actualPort = await vite.ready
      signal.throwIfAborted()
      if (!stack) releaseSession = await openSession('frontend:' + actualPort, () => cancel())
      await warmupFrontend(progress, actualPort, signal)
    }

    stopProgress()
    write('✓ ready in ' + ((Date.now() - started) / 1000).toFixed(1) + 's')
    if (actualPort) write('  frontend  http://localhost:' + actualPort)
    if (stack && backend) write('  backend   http://127.0.0.1:' + getPort('backend'))
    if (stack) {
      write('  postgres  127.0.0.1:' + getPort('postgres'))
      write('  redis     127.0.0.1:' + getPort('redis'))
    }
    write('  log       ' + runLog.path)
    write('  Ctrl+C    停止本次会话')

    signal.throwIfAborted()
    await new Promise((resolveWait) => signal.addEventListener('abort', resolveWait, { once: true }))
    signal.throwIfAborted()
  } catch (error) {
    stopProgress()
    if (error.name !== 'AbortError') {
      write('✘ ' + error.message, process.stderr)
      if (runLog) write('  日志  ' + runLog.path, process.stderr)
      exitCode = 1
    }
  } finally {
    stopProgress()
    try {
      if (vite || stackStarted) {
        const stopping = startProgress('正在停止')
        if (vite) {
          stopping.update('frontend', { detail: '停止中' })
          try {
            await vite.stop()
            stopping.done('frontend', '已停止')
          } catch (error) {
            stopping.fail('frontend', error.message)
            exitCode = 1
          }
        }
        if (stackStarted) {
          try {
            await stopStack(stopping, { withBackend: backend })
          } catch (error) {
            stopping.logAbove('✘ ' + error.message)
            exitCode = 1
          }
        }
        stopProgress()
        if (!exitCode) write('✓ stopped')
      }
    } finally {
      stopProgress()
      try {
        await runLog?.close()
        await releaseSession?.()
      } finally {
        restoreTerminal()
      }
    }
  }
  return exitCode
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = parseArgs()
  const frontendOnly = Boolean(args['frontend-only'] || args['skip-devstack'])
  const backendOnly = Boolean(args['backend-only'])
  const port = args.port
  const command = frontendOnly ? 'pnpm dev:frontend' : backendOnly ? 'pnpm dev:backend' : args.setup ? 'pnpm dev:setup' : 'pnpm dev'
  process.exitCode = await runDev({
    frontend: frontendOnly || !backendOnly,
    stack: !frontendOnly,
    backend: !args['no-backend'],
    setup: Boolean(args.setup) && !args['no-backend'],
    force: Boolean(args.force),
    port: port === true ? '' : port,
    command,
  })
}
