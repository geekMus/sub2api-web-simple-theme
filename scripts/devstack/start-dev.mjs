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
import { abortDownloads, log, parseArgs, setChildOutputSink, setDownloadProgressSink, setLogSink, suppressBatchPrompt } from './util.mjs'

/**
 * 收到停止信号后最多等这么久，超时强制退出。
 *
 * 为什么要看门狗：注册 SIGINT 处理器后，Node 不再执行默认终止流程，
 * 进程能否退出完全取决于我们的收尾代码。只要任一环节卡住（服务不响应
 * 停止、日志流没关闭、会话套接字没释放），进程就会一直挂着，并继续
 * 占着控制台进程组——用户那个终端从此敲不进任何字，且无法自行恢复。
 * 正常收尾在 2～3 秒内完成，20 秒是足够宽裕的上限。
 */
const SHUTDOWN_TIMEOUT_MS = 20000

/**
 * 接管 Ctrl+C / SIGTERM 等停止信号。
 *
 * 历史做法是在 Windows 上 setRawMode(true) 后自己从字节流里找 \x03，用来绕开
 * cmd.exe 的「终止批处理操作吗(Y/N)?」。但这会把终端切进 raw 模式却不立刻恢复：
 * 停止时要先停掉 PG / Redis / 后端 / Vite 才会跑到恢复那行，而 Git Bash (mintty)
 * 下 raw 是跨进程的 pty 行规程状态，残留下来会让之后新开的 shell 收不到键盘输入。
 * 现在改为：
 *   1. 只依赖标准信号（Node 在 Windows 控制台能收到 SIGINT）；
 *   2. 给 mintty 这类可能不发 SIGINT 的终端留一个字节兜底，但**不改 raw 模式**，
 *      只在用户真的敲键时才可能触发，不会给终端留下任何持久状态；
 *   3. 连续第二次触发直接硬退出，避免收尾卡住时用户无从下手。
 */
function handleInterrupt(interrupt) {
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP']
  if (process.platform === 'win32') signals.push('SIGBREAK')

  const input = process.stdin
  let handled = false
  const onSignal = () => {
    // 收尾是异步的（要停整套服务），第二次按键不再排队，直接放弃清理退出。
    if (handled) {
      suppressBatchPrompt()
      process.exit(130)
    }
    handled = true
    // 看门狗：注册了 SIGINT 处理器后 Node 不再走默认终止流程，一旦收尾卡住
    // （某个服务不响应、日志流没关、会话套接字没释放），进程会一直挂着，
    // 继续占着控制台进程组，用户那个终端就再也敲不进字。这里兜底强杀。
    const watchdog = setTimeout(() => {
      process.stderr.write('\n停止超时，强制退出。\n')
      process.exit(130)
    }, SHUTDOWN_TIMEOUT_MS)
    watchdog.unref?.()
    interrupt()
  }
  for (const signal of signals) process.on(signal, onSignal)

  // mintty 等终端把 Ctrl+C 作为字节交给前台进程，Node 可能收不到 SIGINT。
  // 监听 data 但不设 raw 模式：终端保持行规程，恢复时无需任何操作。
  const onInput = (data) => { if (data.includes(3)) onSignal() }
  if (input.isTTY) input.on('data', onInput)

  return () => {
    for (const signal of signals) process.removeListener(signal, onSignal)
    if (input.isTTY) input.removeListener('data', onInput)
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

    // 启动流程按阶段推进：每个阶段内部用 listr2 并行跑自己的任务，
    // 阶段之间严格串行。这样既满足「initdb 必须先于 startPostgres」的顺序要求，
    // 又让每个服务在界面上独占一行，不会被折叠成一句「启动后端栈」。
    const phases = []
    const ctx = {}
    let frontendTask = null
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

      // 依赖链：端口检查 → 准备目录 → 安装组件 → 起 PG/Redis → 建库 → 起后端。
      //
      // 这里用【分阶段顺序执行】而不是 listr2 的嵌套子任务来表达先后关系。
      // 嵌套有个致命问题：listr2 会把子任务折叠进父任务，界面上只剩一行
      // 「启动后端栈」，用户看不到数据库 / 缓存 / 后端各自的状态——而这三个
      // 恰恰是最需要看清楚的。非 TTY 的 simple 渲染器更是连子任务都不输出。
      // 拆成扁平任务后，每个服务天然占一行，启动和停止都一目了然。
      phases.push(
        async () => runTasks([portsTask, prepareTask], { concurrent: false }),
        async () => runTasks(installTasks({ force, signal }), { concurrent: true }),
        async () => runTasks(coreTasks, { concurrent: true }),
        async () => {
          serviceSignal.throwIfAborted()
          if (!backendTask) return
          await runTasks(
            [
              taskOf('backend', async () => {
                await ensureDb()
                await backendTask.task({}, ctx)
              }, '后端'),
            ],
          )
        },
      )
    }

    // 只起前端（dev:frontend / dev:web）时没有 prepare 任务，日志要在这里单独建
    if (!stack) runLog = startRunLog(command, { standaloneFrontend: true })

    if (frontend) {
      frontendTask = taskOf('frontend', async ({ task }) => {
        task.title = '前端  启动 Vite'
        vite = startFrontend(preferredPort, serviceOptions)
        actualPort = await vite.ready
        signal.throwIfAborted()
        if (!stack) releaseSession = await openSession('frontend:' + actualPort, () => cancel())
        await warmupFrontend({ task, port: actualPort, signal })
      }, '前端')
    }

    attachUi()
    try {
      // 后端栈各阶段串行推进；前端不依赖后端，和整条后端链并行跑，
      // 这样 vite 预热和数据库初始化能重叠，就绪时间不增加。
      const frontendPhase = frontendTask ? runTasks([frontendTask]) : Promise.resolve()
      const stackPhase = (async () => {
        for (const phase of phases) {
          signal.throwIfAborted()
          await phase()
        }
        if (stack) {
          finishInstall()
          // 服务已经起来了，收尾时必须把它们停掉。漏掉这一句会让 PG / Redis /
          // 后端在按 Ctrl+C 后变成孤儿进程：它们继承着同一个控制台，主进程退出后
          // 仍占着进程组，导致终端里的输入被吞掉（表现为新 shell 敲不进字）。
          stackStarted = true
        }
      })()
      await Promise.all([stackPhase, frontendPhase])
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
    // 先把终端控制权还给用户再收尾：停 PG / Redis / 后端 / Vite 可能要十几秒，
    // 期间终端必须立刻可用（否则 Git Bash 里会出现「新 shell 敲不进字」的现象）。
    restoreTerminal()
    detachUi()
    try {
      // ownsStack：本进程确实拿到了开发栈的独占会话锁（openSession('stack') 成功）。
      // 只要拿到了，就说明这些服务是本次启动的，收尾必须停掉它们——即使
      // stackStarted 因为中途抛错没被置上。遗留的 PG / Redis / 后端会继续占着
      // 控制台进程组，主进程退出后终端输入会被吞掉。
      const ownsStack = stack && Boolean(releaseSession)
      if (vite || stackStarted || ownsStack) {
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
        if (stackStarted || ownsStack) shutdown.push(...stopTasks({ withBackend: backend }))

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
      // restoreTerminal() 已在 finally 开头执行，这里只负责关闭日志与会话
      try {
        await runLog?.close()
        await releaseSession?.()
      } catch (error) {
        // 收尾阶段的失败不应该盖掉真正的退出原因
        log.warn('收尾失败：' + error.message)
      }
      // 服务全部停完之后，结束承载我们的 cmd.exe：它在 Ctrl+C 时正阻塞在
      // 「终止批处理操作吗(Y/N)?」上，不结束它终端就一直卡着不回 shell。
      suppressBatchPrompt()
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
