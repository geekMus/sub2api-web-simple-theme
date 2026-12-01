#!/usr/bin/env node
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { getPort } from './paths.mjs'
import { assertBackendPortsFree, getFrontendPort } from './ports.mjs'
import { attachProgress, bar, isInteractive, runTasks, taskOf } from './progress.mjs'
import { startRunLog } from './run-log.mjs'
import { openSession } from './session-control.mjs'
import { startFrontend } from './frontend.mjs'
import { beginPrepare, finishInstall, installTasks, serviceLabel, startServiceTasks, stopTasks } from './lifecycle.mjs'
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

/** 首屏预热：把关键模块先请求一遍，让 vite 提前编译 */
async function warmupFrontend({ task, port, signal }) {
  const urls = ['/', '/src/main.ts', '/src/App.vue', '/src/style.css', '/src/router/index.ts']
  let warmed = 0
  for (const [i, path] of urls.entries()) {
    signal.throwIfAborted()
    task.title = '前端  ' + bar((i / urls.length) * 100) + '  预热 ' + (i + 1) + '/' + urls.length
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
  task.title = '前端  端口 ' + port + '  预热 ' + warmed + '/' + urls.length
}

/**
 * 服务日志的输出策略。
 *
 * 默认（quiet）：只显示前端信息，且不加前缀——开发时最常看的是 vite 的
 * 编译结果、HMR 和报错，后端日志刷屏会盖住它们。
 *
 * 传 --backend-logs（或 --verbose）时：所有服务的日志都显示，并加上
 * [frontend] / [backend] / [postgres] / [redis] 前缀区分来源。
 */
export async function runDev({ frontend = true, stack = true, backend = true, setup = false, force = false, port, showBackendLogs = false, command = 'pnpm dev' } = {}) {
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
  let detachProgress
  let vite
  let stackStarted = false
  let exitCode = 0

  function write(line, stream = process.stdout) {
    runLog?.write(line + '\n')
    stream.write(line + '\n')
  }

  /** 进度渲染期间：模块日志与下载进度接到 listr2 的任务标题上 */
  function attachUi() {
    detachProgress = attachProgress({
      setLogSink,
      setDownloadProgressSink,
      setChildOutputSink,
      writeLine: (line) => write(line),
    })
  }

  function detachUi() {
    if (!detachProgress) return
    detachProgress()
    detachProgress = null
  }

  const serviceOptions = {
    signal,
    onOutput(name, text, stream) {
      const isFrontend = name === 'frontend'
      // 默认只放行前端日志；其余服务的输出仍会写进各自的日志文件
      if (!showBackendLogs && !isFrontend) return

      // 只显示前端时不加前缀（看的就是 vite 自己的输出）；
      // 开了全量日志必须加前缀，否则分不清哪行来自哪个服务。
      const line = showBackendLogs ? '[' + serviceLabel(name) + '] ' + text : text
      if (detachProgress) runLog?.write(line + '\n')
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
    let actualPort

    // 整段启动流程 = 一组 listr2 任务；进度、spinner、非 TTY 降级都由库负责。
    // PG/Redis 可并行；后端要等它们就绪；前端只依赖端口检查。
    const startupTasks = []
    let unmute = () => {}

    if (stack) {
      const portsTask = taskOf('ports', async ({ task }) => {
        task.title = '检查端口'
        await assertBackendPortsFree({ backend })
        task.title = '检查端口  可用'
      }, '检查端口')

      const prepareTask = taskOf('prepare', async ({ task }) => {
        task.title = '准备目录'
        runLog = startRunLog(command)
        unmute = await beginPrepare({ stream: process.stdout })
        task.title = '准备目录  完成'
      }, '准备目录')

      const { coreTasks, backendTask, ensureDatabase: ensureDb, signal: serviceSignal } =
        startServiceTasks({ withBackend: backend, setup, ...serviceOptions })

      // 启动 PG / Redis / 后端的顺序：端口检查 → 准备目录 → 并行起 PG+Redis → 建库 → 起后端
      startupTasks.push(portsTask, prepareTask, ...installTasks({ force, signal }), ...coreTasks)

      if (backendTask) {
        startupTasks.push(
          taskOf('backend', async ({ task }) => {
            serviceSignal.throwIfAborted()
            task.title = '后端  等待数据库'
            await ensureDb()
            await backendTask.task({}, task)
          }, '后端'),
        )
      }
    }

    // 只起前端（dev:frontend / dev:web）时没有 prepare 任务，日志要在这里单独建
    if (!stack) runLog = startRunLog(command, { standaloneFrontend: true })

    if (frontend) {
      startupTasks.push(
        taskOf('frontend', async ({ task }) => {
          task.title = '前端  启动 Vite'
          vite = startFrontend(preferredPort, serviceOptions)
          actualPort = await vite.ready
          signal.throwIfAborted()
          if (!stack) releaseSession = await openSession('frontend:' + actualPort, () => cancel())
          await warmupFrontend({ task, port: actualPort, signal })
        }, '前端'),
      )
    }

    attachUi()
    try {
      await runTasks(startupTasks, { concurrent: true })
      if (stack) finishInstall()
    } finally {
      detachUi()
      unmute()
    }

    if (stack) {
      const needsSetup = setup && backend && isSetupPending()
      if (setup && !needsSetup) log.dim('检测到已初始化，跳过安装向导')
      if (needsSetup) {
        write('安装向导  ' + setupWizardUrl())
        write('数据库    127.0.0.1:' + getPort('postgres') + '  user/pass/db: sub2api / sub2api / postgres')
        write('缓存      127.0.0.1:' + getPort('redis'))
        write('完成向导后自动重启后端。按 Ctrl+C 停止本次会话。')
        await waitForSetupComplete({ signal })
        await runTasks(
          [
            taskOf('backend', async ({ task }) => {
              task.title = '后端  重启到正常模式'
              await restartBackend(serviceOptions)
              task.title = '后端  端口 ' + getPort('backend')
            }, '后端'),
          ],
        )
      }
    }

    write('✓ 就绪，耗时 ' + ((Date.now() - started) / 1000).toFixed(1) + 's')
    if (actualPort) write('  前端      http://localhost:' + actualPort)
    if (stack && backend) write('  后端      http://127.0.0.1:' + getPort('backend'))
    if (stack) {
      write('  数据库    127.0.0.1:' + getPort('postgres'))
      write('  缓存      127.0.0.1:' + getPort('redis'))
    }
    if (runLog) write('  日志      ' + runLog.path)
    write('  Ctrl+C    停止本次会话')

    signal.throwIfAborted()
    await new Promise((resolveWait) => signal.addEventListener('abort', resolveWait, { once: true }))
    signal.throwIfAborted()
  } catch (error) {
    detachUi()
    if (error.name !== 'AbortError') {
      write('✘ ' + error.message, process.stderr)
      if (runLog) write('  日志  ' + runLog.path, process.stderr)
      exitCode = 1
    }
  } finally {
    detachUi()
    try {
      if (vite || stackStarted) {
        const shutdown = []
        if (vite) {
          shutdown.push(
            taskOf('frontend', async ({ task }) => {
              task.title = '前端  停止中'
              try {
                await vite.stop()
              } catch (error) {
                task.title = '前端  ' + error.message
                exitCode = 1
                throw error
              }
              task.title = '前端  已停止'
            }, '前端'),
          )
        }
        if (stackStarted) shutdown.push(...stopTasks({ withBackend: backend }))

        const shutdownErrors = []
        try {
          await runTasks(shutdown)
        } catch (error) {
          shutdownErrors.push(error)
        }
        // runTasks 内部吞掉了失败，这里用「是否还活着」判断，避免误报
        if (shutdownErrors.length) {
          exitCode = 1
          log.err(shutdownErrors[0].message)
        }
        if (!exitCode) write('✓ stopped')
      }
    } finally {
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
    // 默认只显示前端日志；--backend-logs / --verbose 打开全量日志（带前缀）
    showBackendLogs: Boolean(args['backend-logs'] || args.verbose),
    command,
  })
}
