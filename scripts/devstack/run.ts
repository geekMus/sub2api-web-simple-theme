#!/usr/bin/env node
/**
 * scripts/devstack/run.ts —— 开发启动统一入口
 * ============================================
 *
 * 本文件负责后端栈；前端由 `bun server`（原生 vite）独立启动：
 *   bun dev          后端栈（PG + Redis + 后端）
 *   bun dev:web      前端（兼容别名，等价 bun server）
 *   bun dev:backend  同 bun dev（兼容别名）
 *
 * 启动流程（后端栈）：
 *   1. 检测：端口 / 路径 / 组件是否已就位（纯本地，不联网）；
 *   2. 需要下载 → 三个组件**并行**下载（PG 下完立刻 initdb），全部就绪才继续；
 *      不需要 → 跳过整个下载阶段，直接启动；
 *   3. 启动：PG 与 Redis 并行 → 后端（首次初始化自动预置三个开发账号）；
 *      前端不依赖后端栈，从第一阶段就并行启动。
 *
 * Setup 模式：.env 里 STACK_SETUP=1 且后端尚未初始化时，不自动创建任何账号，
 * 后端停在 /setup 安装向导；完成后自动重启到正常模式。
 */

import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { assertDevstackPath, getPort, wantsSetup } from './paths.ts'
import { assertStackPortsFree, getFrontendPort } from './ports.ts'
import { detectComponents } from './registry.ts'
import { attachDownloadProgress, bar, createRenderer, isInteractive, runPlan, startBootSpinner } from './progress.ts'
import { banner, c, icon, row, summaryBox } from './ui.ts'
import { startRunLog } from './run-log.ts'
import { openSession } from './session.ts'
import { startFrontend } from './frontend.ts'
import { startMock, stopMock } from './mock-upstream.ts'
import { installPostgres, initCluster, startPostgres, stopPostgres } from './postgres.ts'
import { installRedis, startRedis, stopRedis } from './redis.ts'
import { installBackend, startBackend, stopBackend, isSetupPending, restartBackend, setupWizardUrl, waitForSetupComplete } from './backend.ts'
import { prepareStackDir } from './util.ts'
import {
  abortAll, log, parseArgs, setChildOutputSink, setDownloadProgressSink,
  setLogSink, writeJson,
} from './util.ts'
import { PATHS, PORTS } from './paths.ts'
import type { PlanPhase, ServiceName, ServiceOptions, Task, TaskBoard, TaskContext } from './types.ts'

/** runDev 的入参 */
export interface RunDevOptions {
  /** 启动前端（dev / dev:web） */
  frontend?: boolean
  /** 启动后端栈（dev / dev:backend） */
  stack?: boolean
  /** Setup 模式（由 .env STACK_SETUP 决定，不是命令行参数） */
  setup?: boolean
  /** 强制重新下载组件 */
  force?: boolean
  /** 前端起始端口（vite 自行顺延）；CLI --port 不带值时为空串 */
  port?: string | number
  showBackendLogs?: boolean
  command?: string
  /** 摘要里额外标注的数据来源（例如演示站的「浏览器内存」）；不传则不显示 */
  dataSource?: string
}

/**
 * 传给各服务 start() 的钩子：取消信号 + 输出/退出回调。
 * startFrontend 要求三者必填，backend / postgres / redis 只取其中一部分。
 */
type ServiceHooks = Required<Pick<ServiceOptions, 'signal' | 'onOutput' | 'onExit'>>

/** 收到停止信号后最多等这么久，超时强制退出（防收尾卡死占住终端） */
const SHUTDOWN_TIMEOUT_MS = 20000

const START_TIME = performance.now()

function trace(message: string): void {
  if (!process.env.STACK_DEBUG) return
  process.stderr.write('[trace +' + Math.round(performance.now() - START_TIME) + 'ms] ' + message + '\n')
}

/** 恢复终端光标（子进程可能藏过；重复发送无害） */
function restoreCursor(stream: NodeJS.WriteStream = process.stdout): void {
  if (!stream.isTTY) return
  try {
    stream.write('\x1b[?25h')
  } catch {
    // 终端已关闭
  }
}

/**
 * 接管 Ctrl+C / SIGTERM。只依赖标准信号，绝不碰 stdin/raw 模式
 * （那会让 Windows 终端进入异常状态）。第二次触发直接硬退出；
 * 看门狗兜底：收尾卡住时 20s 后强杀，不把用户终端锁死。
 */
function handleInterrupt(interrupt: () => void): () => void {
  const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM', 'SIGHUP']
  if (process.platform === 'win32') signals.push('SIGBREAK')
  let handled = false
  const onSignal = () => {
    if (handled) {
      restoreCursor()
      process.exit(130)
    }
    handled = true
    const watchdog = setTimeout(() => {
      restoreCursor()
      process.stderr.write('\n停止超时，强制退出。\n')
      process.exit(130)
    }, SHUTDOWN_TIMEOUT_MS)
    watchdog.unref?.()
    interrupt()
  }
  for (const signal of signals) process.on(signal, onSignal)
  return () => {
    for (const signal of signals) process.removeListener(signal, onSignal)
    restoreCursor()
  }
}

/** 首屏预热：vite 按需编译，先请求关键模块，首次访问从 ~5s 降到 ~0.4s */
async function warmupFrontend({ status, detail, port, signal }: { status: TaskContext['status']; detail: TaskContext['detail']; port: number; signal: AbortSignal }): Promise<void> {
  const urls = ['/', '/src/main.ts', '/src/App.vue', '/src/style.css', '/src/router/index.ts']
  let warmed = 0
  for (const [i, path] of urls.entries()) {
    signal.throwIfAborted()
    status('running', '前端')
    detail(bar((i / urls.length) * 100) + '  预热 ' + (i + 1) + '/' + urls.length)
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
  status('ok', '前端')
  detail('localhost:' + port + (warmed === urls.length ? '' : '  预热 ' + warmed + '/' + urls.length))
}

const SERVICE_LABEL: Record<ServiceName, string> = { postgres: 'PostgreSQL', redis: 'Redis', mock: 'Mock 上游', backend: '后端', frontend: '前端' }

/**
 * @param {object} options
 *   frontend  启动前端（dev / dev:web）
 *   stack     启动后端栈（dev / dev:backend）
 *   setup     Setup 模式（由 .env STACK_SETUP 决定，不是命令行参数）
 *   force     强制重新下载组件
 */
export async function runDev({ frontend = true, stack = true, setup = false, force = false, port, showBackendLogs = false, command = 'bun dev', dataSource }: RunDevOptions = {}): Promise<number> {
  const controller = new AbortController()
  const { signal } = controller
  function cancel(reason: Error = new DOMException('已收到停止请求', 'AbortError')): void {
    if (signal.aborted) return
    controller.abort(reason)
    abortAll(reason.message)
  }
  const restoreTerminal = handleInterrupt(() => cancel())
  let releaseSession: (() => Promise<void>) | undefined
  let runLog: ReturnType<typeof startRunLog> | undefined
  let vite: ReturnType<typeof startFrontend> | undefined
  let stackStarted = false
  let exitCode = 0
  let detachProgress: () => void = () => {}
  const unmute: () => void = () => {}
  // 等待态的单行动画：任务板接手前要停，异常退出时在 finally 里兜底停
  let stopBoot: () => void = () => {}
  // 任务板渲染期间，服务日志只落盘不上屏（否则会冲掉原地刷新的任务区）
  let boardActive = false

  function write(line: string, stream: NodeJS.WriteStream = process.stdout): void {
    runLog?.write(line + '\n')
    stream.write(line + '\n')
  }

  // name 在运行时只会是 createService / startFrontend 传入的服务名，这里按 ServiceName 读取标签表
  const labelOf = (name: string): string => SERVICE_LABEL[name as ServiceName] || name
  const serviceOptions: ServiceHooks = {
    signal,
    onOutput(name, text, stream) {
      const isFrontend = name === 'frontend'
      if (!showBackendLogs && !isFrontend) return
      const line = showBackendLogs ? '[' + labelOf(name) + '] ' + text : text
      if (boardActive) runLog?.write(line + '\n')
      else write(line, stream === 'stderr' ? process.stderr : process.stdout)
    },
    onExit(name, code, exitSignal, error) {
      cancel(new Error(labelOf(name) + ' 意外退出（' + (error?.message ?? exitSignal ?? code ?? '未知原因') + '）'))
    },
  }

  try {
    // 横幅尽早打：openSession / 端口检测都要等，这段时间不能是一片空白
    if (isInteractive()) write(banner(command + '  ·  按 Ctrl+C 停止'))
    // 同一条渲染器一路用到底：这里先画一行等待态，任务板接手时按已画行数擦掉
    const renderer = createRenderer()
    stopBoot = startBootSpinner(renderer, '正在准备开发栈')
    const preferredPort = frontend ? getFrontendPort(port) : undefined
    if (stack) releaseSession = await openSession('stack', () => cancel())
    signal.throwIfAborted()
    const started = Date.now()
    let actualPort: number | undefined
    let detected: ReturnType<typeof detectComponents> | null = null
    // 首次初始化（非 Setup 模式）会在后端就绪后预置账号；结束后把账号表打给开发者
    const willSeed = stack && !setup && isSetupPending()

    const phases: PlanPhase[] = []
    // 阶段 1 的任务数组：stack 时先装检测任务，frontend 再把前端任务并进来（两者全程并行）
    const detectPhase: Task[] = []

    if (stack) {
      // 阶段 1：检测（端口 / 路径 / 目录 / 组件），纯本地不联网
      const detectTask: Task = {
        name: 'detect',
        title: '环境检测',
        kind: 'detect',
        run: async ({ status, detail }) => {
          status('running', '环境检测  检查端口与路径')
          await assertStackPortsFree()
          assertDevstackPath()
          runLog = startRunLog(command)
          await prepareStackDir(PATHS.devstack)
          detected = detectComponents()
          // 上一行刚赋值；filter 回调是新的函数边界，TS 不保留 let 的收窄，这里 non-null 断言补上
          const missing = (['postgres', 'redis', 'backend'] as const).filter((name) => !detected![name])
          status('ok', '环境检测')
          detail(
            missing.length || force
              ? '需下载 ' + (force ? '全部（--force）' : missing.map((n) => SERVICE_LABEL[n]).join('、'))
              : '组件已就绪，直接启动',
          )
        },
      }
      detectPhase.push(detectTask)
      phases.push(detectPhase)

      // 阶段 2：仅当需要下载时才存在；三个组件并行，PG 下完立刻 initdb
      const needInstall = (): boolean => force || !detected || detected.needDownload
      const installPhase: Task[] = [
        {
          name: 'dl-postgres',
          title: '下载 PostgreSQL',
          kind: 'download',
          run: async ({ status, detail }) => {
            if (!force && detected?.postgres) { status('skip', 'PostgreSQL'); detail('已就绪'); return }
            status('running', 'PostgreSQL  下载中')
            await installPostgres({ force })
            signal.throwIfAborted()
            status('running', 'PostgreSQL  初始化数据目录')
            await initCluster({ force, signal })
            status('ok', 'PostgreSQL')
          },
        },
        {
          name: 'dl-redis',
          title: '下载 Redis',
          kind: 'download',
          run: async ({ status, detail }) => {
            if (!force && detected?.redis) { status('skip', 'Redis'); detail('已就绪'); return }
            status('running', 'Redis  下载中')
            await installRedis({ force })
            status('ok', 'Redis')
          },
        },
        {
          name: 'dl-backend',
          title: '下载后端',
          kind: 'download',
          run: async ({ status, detail }) => {
            if (!force && detected?.backend) { status('skip', '后端'); detail('已就绪'); return }
            status('running', '后端  下载中')
            await installBackend({ force })
            status('ok', '后端')
          },
        },
      ]

      // 阶段 3：PG 与 Redis 并行启动
      const startTask = (name: ServiceName, run: (options: ServiceHooks) => Promise<void>): Task => ({
        name,
        title: SERVICE_LABEL[name],
        kind: 'service',
        run: async ({ status, detail }) => {
          status('running', SERVICE_LABEL[name])
          await run(serviceOptions)
          status('ok', SERVICE_LABEL[name])
          detail('127.0.0.1:' + getPort(name))
        },
      })
      // mock 上游与 PG / Redis 同批起：后端首次初始化铺数据时要调它，必须先就绪
      const corePhase = [startTask('postgres', startPostgres), startTask('redis', startRedis), startTask('mock', startMock)]

      // 阶段 4：后端（依赖 PG/Redis；首次初始化自动预置账号，Setup 模式除外）
      const setupMode = setup && isSetupPending()
      const backendPhase: Task[] = [startTask('backend', (options) => startBackend({ ...options, setup: setupMode }))]

      // detect 之后才知道要不要下载：用惰性阶段（runPlan 支持函数返回任务数组）
      phases.push(() => (needInstall() ? installPhase : []), corePhase, backendPhase)

      if (setup && !setupMode) log.dim('检测到已初始化，跳过安装向导')
    }

    if (!stack) runLog = startRunLog(command, { standaloneFrontend: true })

    if (frontend) {
      const frontendTask: Task = {
        name: 'frontend',
        title: '前端',
        kind: 'frontend',
        run: async ({ status, detail }) => {
          // frontendTask 只在 frontend 为 true 时进入，此时 preferredPort 一定已算出
          status('running', '前端  启动 vite')
          vite = startFrontend(preferredPort!, serviceOptions)
          actualPort = await vite.ready
          signal.throwIfAborted()
          if (!stack) releaseSession = await openSession('frontend:' + actualPort, () => cancel())
          await warmupFrontend({ status, detail, port: actualPort, signal })
        },
      }
      // 前端不依赖后端栈：与检测/下载/初始化全程并行
      if (stack) detectPhase.push(frontendTask)
      else phases.push([frontendTask])
    }

    boardActive = true
    // 渲染期间模块日志/子进程输出只落盘：上屏会冲掉原地刷新的任务区
    setLogSink((line: string) => { if (boardActive) runLog?.write(line + '\n'); else write(line) })
    setChildOutputSink((text: string) => { if (boardActive) runLog?.write(text + '\n'); else write(text) })
    try {
      stopBoot()
      const result = await runPlan(phases, {
        renderer,
        onBoard: (board: TaskBoard) => { detachProgress = attachDownloadProgress({ board, setDownloadProgressSink }) },
      })
      if (result.failed) throw result.errors[0]
      signal.throwIfAborted()
      if (stack) {
        writeJson(PATHS.manifest, {
          installedAt: new Date().toISOString(),
          ports: { backend: PORTS.backend, postgres: PORTS.postgres, redis: PORTS.redis },
          platform: process.platform,
          arch: process.arch,
        })
        stackStarted = true
      }
    } finally {
      boardActive = false
      detachProgress()
      setLogSink(null)
      setChildOutputSink(null)
      unmute()
    }

    if (willSeed) {
      const { printSeedAccounts } = await import('./seed-users.ts')
      setLogSink((line: string) => write(line))
      try {
        printSeedAccounts()
      } finally {
        setLogSink(null)
      }
    }

    // Setup 模式：等开发者完成向导，然后重启后端到正常模式（不建任何账号）
    if (stack && setup && isSetupPending()) {
      write('安装向导  ' + setupWizardUrl())
      write('PostgreSQL  127.0.0.1:' + getPort('postgres') + '  user/pass/db: sub2api / sub2api / postgres')
      write('Redis      127.0.0.1:' + getPort('redis'))
      write('完成向导后自动重启后端（不会自动创建账号）。按 Ctrl+C 停止本次会话。')
      await waitForSetupAndRestart({ signal, serviceOptions })
    }

    const entries: Array<[string, string]> = []
    if (actualPort) entries.push(['前端', 'http://localhost:' + actualPort])
    if (stack) entries.push(['后端', 'http://127.0.0.1:' + getPort('backend')])
    if (stack) {
      entries.push(['PostgreSQL', '127.0.0.1:' + getPort('postgres')])
      entries.push(['Redis', '127.0.0.1:' + getPort('redis')])
    }
    if (dataSource) entries.push(['数据', dataSource])
    if (runLog) entries.push(['日志', runLog.path.startsWith(PATHS.root) ? runLog.path.slice(PATHS.root.length + 1) : runLog.path])
    entries.push(['停止', 'Ctrl+C'])
    write('')
    write(summaryBox('就绪  ·  耗时 ' + ((Date.now() - started) / 1000).toFixed(1) + 's', entries))
    write('')

    signal.throwIfAborted()
    await new Promise((resolveWait) => signal.addEventListener('abort', resolveWait, { once: true }))
    signal.throwIfAborted()
  } catch (error) {
    // 原代码直接按 Error 读 name / message（取消信号抛的是 name 为 AbortError 的 DOMException）
    const err = error as Error
    if (err.name !== 'AbortError') {
      write('', process.stderr)
      write('  ' + icon('fail') + ' ' + c.red(err.message), process.stderr)
      if (runLog) write(row('日志', runLog.path, 6), process.stderr)
      write('', process.stderr)
      exitCode = 1
    }
  } finally {
    trace('进入收尾')
    stopBoot()
    // Ctrl+C 之后终端一个字都不再打：mintty 下 bash 在收到 Ctrl+C 的瞬间就把提示符
    // 还给用户了，这时任何输出都会落在提示符后面、和用户敲的字混在一起。
    // 收尾结果只进日志，进程尽快退出。
    restoreTerminal()
    detachProgress()
    const quiet = (line: string) => runLog?.write(line + '\n')
    try {
      const ownsStack = stack && Boolean(releaseSession)
      if (vite || stackStarted || ownsStack) {
        const stopped: string[] = []
        const failed: string[] = []
        const stopOne = async (label: string, stop: () => Promise<void>): Promise<void> => {
          const t = performance.now()
          try {
            await stop()
            stopped.push(label)
            trace(label + ' 已停止，耗时 ' + Math.round(performance.now() - t) + 'ms')
            quiet('  ' + label + '  已停止')
          } catch (error) {
            const message = (error as { message?: string } | null | undefined)?.message ?? String(error)
            failed.push(label + '：' + message)
            quiet('  ' + label + '  停止失败：' + message)
          }
        }
        // 四个服务**全部并发**停。vite 的 stop 走 IPC 让 worker 自己 server.close()，
        // 不需要等后端；后端 / Redis / PostgreSQL 彼此独立。
        const all: Array<Promise<void>> = []
        if (vite) all.push(stopOne('前端', () => vite!.stop()))
        if (stackStarted || ownsStack) {
          all.push(stopOne('后端', stopBackend), stopOne('Redis', stopRedis), stopOne('PostgreSQL', stopPostgres), stopOne('Mock 上游', stopMock))
        }
        await Promise.all(all)
        trace('全部服务已停止')
        if (failed.length) {
          exitCode = 1
          for (const item of failed) log.err(item)
        }
        quiet('  ' + icon('ok') + ' 已停止：' + stopped.join(' / ') + (failed.length ? '（' + failed.length + ' 个失败）' : ''))
      }
    } finally {
      try {
        await runLog?.close()
        await releaseSession?.()
      } catch (error) {
        log.warn('收尾失败：' + (error as Error).message)
      }
    }
  }
  return exitCode
}

async function waitForSetupAndRestart({ signal, serviceOptions }: { signal: AbortSignal; serviceOptions: ServiceHooks }): Promise<void> {
  await waitForSetupComplete({ signal })
  const restartTask: Task = {
    name: 'backend-restart',
    title: '重启后端',
    run: async ({ status }) => {
      status('running', '后端  重启到正常模式')
      await restartBackend(serviceOptions)
      status('ok', '后端  端口 ' + getPort('backend'))
    },
  }
  const result = await runPlan([[restartTask]])
  if (result.failed) throw result.errors[0]
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = parseArgs()
  const frontendOnly = Boolean(args['frontend-only'])
  const backendOnly = Boolean(args['backend-only'])
  const port = args.port
  const command = frontendOnly ? 'bun dev:web' : backendOnly ? 'bun dev:backend' : 'bun dev'
  try {
    process.exitCode = await runDev({
      frontend: frontendOnly || !backendOnly,
      stack: !frontendOnly,
      // 是否走安装向导由 .env 的 STACK_SETUP 决定，不做成命令行参数
      setup: wantsSetup(),
      force: Boolean(args.force),
      port: port === true ? '' : port,
      showBackendLogs: Boolean(args['backend-logs'] || args.verbose),
      command,
    })
  } catch (error) {
    restoreCursor()
    log.err(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
