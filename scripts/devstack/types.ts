/**
 * scripts/devstack/types.ts —— devstack 脚本间共享的类型
 * ============================================
 *
 * 纯类型文件（无运行时代码）。只放多个模块共用的形状；
 * 只在一个文件里用的类型留在那个文件顶部。
 */

import type { ChildProcess } from 'node:child_process'

/** 受管服务名（createService / onOutput / onExit 的 name） */
export type ServiceName = 'postgres' | 'redis' | 'mock' | 'backend' | 'frontend'

/** 子进程输出流标识 */
export type ServiceStream = 'stdout' | 'stderr'

/** createService().start() 的选项：backend / postgres / redis 各自构造后传入 */
export interface ServiceOptions {
  /** 整个开发栈的取消信号：中止时停止等待启动 */
  signal?: AbortSignal
  /** 服务每输出一行日志时调用 */
  onOutput?: (name: string, text: string, stream: 'stdout' | 'stderr') => void
  /** 服务意外退出（已就绪且不在停止中）时调用，由入口取消整个会话 */
  onExit?: (name: string, code: number | null, signal: string | null, error?: Error) => void
  /** 输出里出现即认为服务已打印就绪信息 */
  readyPattern?: RegExp
  /** 就绪探测（轮询）：返回 true 才算启动完成 */
  isReady?: (child: ChildProcess) => boolean | Promise<boolean>
  /** 优雅停止手段（如 pg_ctl stop）：返回 true 表示已发出停止信号 */
  gracefulStop?: (child: ChildProcess) => boolean | Promise<boolean>
  /** 就绪后的附加步骤（如后端首次初始化预置账号）；startupSignal 在启动阶段结束时中止 */
  afterReady?: (startupSignal: AbortSignal) => void | Promise<void>
  /** 启动超时（毫秒） */
  timeoutMs?: number
  /** 可执行文件 */
  command: string
  args?: string[]
  cwd?: string
  env?: NodeJS.ProcessEnv
  /** 服务日志落盘路径 */
  logFile: string
}

/** 任务状态 */
export type TaskStatus = 'pending' | 'running' | 'ok' | 'fail' | 'skip'

/** 任务 run() 拿到的上下文 */
export interface TaskContext {
  /** 只更新本行文字 */
  title(text: string): void
  /** 更新状态 + 可选文字 */
  status(status: TaskStatus, text?: string): void
  /** 只更新本行右侧的次要信息（端口 / 大小 / 进度条），不影响左侧文字 */
  detail(text: string): void
}

/** 任务类型：决定运行中用哪个图标（下载 🚚 / 检测圆点脉冲 / 服务 ⚙️ / 前端 🌐） */
export type TaskKind = 'download' | 'detect' | 'service' | 'frontend' | 'other'

/** 任务板上的一项 */
export interface Task {
  name: string
  title: string
  /** 默认 other */
  kind?: TaskKind
  run(context: TaskContext): void | Promise<void>
}

/** 计划里的一项：同阶段并发执行的任务数组，或惰性阶段（执行到时才展开，返回 null 表示不存在） */
export type PlanPhase = Task[] | (() => Task[] | null)

/** 任务板：登记任务、维护每行状态、驱动重绘 */
export interface TaskBoard {
  add(name: string, title: string, kind?: TaskKind): void
  setStatus(name: string, status: TaskStatus, text?: string): void
  setText(name: string, text: string): void
  /** 右侧次要信息（端口 / 下载进度 / 耗时） */
  setDetail(name: string, detail: string): void
  /** 任务正常返回时补默认完成态；已自报 ok/skip 的不覆盖 */
  finishOk(name: string): void
  redraw(): void
  /** 停止动画定时器（runPlan 收尾时调用，防止进程被 interval 挂住） */
  dispose(): void
}

/** runPlan 的返回 */
export interface PlanResult {
  failed: boolean
  /** 任务原样抛出的值（不包装） */
  errors: unknown[]
}

/** 进度输出流：只用到 write、isTTY 与终端列数 */
export interface ProgressStream {
  isTTY?: boolean
  /** 终端列数；拿不到时为 undefined，此时不做右对齐 */
  columns?: number
  write(chunk: string): boolean
}

/** 多行原地刷新渲染器 */
export interface Renderer {
  /** 是否在原地刷新（TTY 且未禁用）。非交互时任务板不启动动画，只逐行输出状态变化 */
  readonly enabled: boolean
  render(lines: string[]): void
  /** 收尾：擦掉任务区并确保光标可见。可重复调用 */
  done(options?: { clear?: boolean }): void
}

/** runPlan 的选项 */
export interface RunPlanOptions {
  stream?: ProgressStream
  renderer?: Renderer
  /** 为 true 时收尾不清掉任务区（保留画面） */
  keep?: boolean
  /** 任务板建好后回调，用来把下载进度接到对应行 */
  onBoard?: (board: TaskBoard) => void
}

/** 下载进度回调的载荷 */
export interface DownloadProgress {
  label: string
  detail: string
  percent: number | null
  total: number
  received: number
  done?: boolean
}

export type DownloadProgressSink = (progress: DownloadProgress) => void
export type SetDownloadProgressSink = (sink: DownloadProgressSink | null) => void

/** log 对象形状 */
export interface Logger {
  step(msg: string): void
  ok(msg: string): void
  warn(msg: string): void
  err(msg: string): void
  dim(msg: string): void
}

/** startRunLog 的返回：后端启动日志落盘 */
export interface RunLog {
  path: string
  write(text: unknown): void
  close(): Promise<void>
}
