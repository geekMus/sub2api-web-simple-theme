/**
 * scripts/devstack/progress.mjs —— 启动进度（固定几行，原地刷新）
 * ==============================================================
 *
 * 不依赖任何进度库。需求只是「N 行原地更新」：上移 N 行 + 清到屏尾 + 重写。
 *
 * 设计约束（改这里之前先读）：
 *   1. 绝不碰 process.stdin —— 只写 stdout；
 *   2. 不隐藏光标，退出时补发一次「显示光标」兜底（子进程可能藏过）；
 *   3. 非 TTY（CI / 管道）自动降级为逐行输出，不发任何控制序列；
 *   4. 编排与渲染分离：runPlan 只管阶段调度，画面交给 renderer。
 *
 * 任务形状：{ name, title, run({ status, title }) }
 *   - status(s, text?)  更新状态 pending/running/ok/fail/skip + 可选文字
 *   - title(text)       只更新本行文字
 * 外层数组是依次执行的阶段，内层数组是同一阶段内**并发**执行的任务。
 * 任一任务失败：同阶段其余任务继续收尾，后续阶段全部跳过。
 */

import color from 'picocolors'
import type {
  PlanPhase, PlanResult, ProgressStream, Renderer, RunPlanOptions, SetDownloadProgressSink, Task, TaskBoard, TaskStatus,
} from './types.ts'

const ESC = '\x1b['

/** 任务板里每一行的状态 */
interface TaskState {
  status: TaskStatus
  text: string
}

/** attachDownloadProgress 的入参 */
interface AttachDownloadProgressOptions {
  board?: TaskBoard | null
  setDownloadProgressSink?: SetDownloadProgressSink | null
}

/** 是否走原地刷新（TTY 且未显式禁用） */
export function isInteractive(stream: ProgressStream = process.stdout): boolean {
  return Boolean(stream.isTTY) && process.env.STACK_NO_PROGRESS !== '1'
}

/** 文本进度条（下载/预热用） */
export function bar(percent: number | null | undefined, width = 14): string {
  const clamped = Math.max(0, Math.min(100, Math.round(percent ?? 0)))
  const filled = Math.round((clamped / 100) * width)
  return color.dim('█'.repeat(filled) + '░'.repeat(width - filled))
}

/**
 * 多行原地刷新渲染器。
 * render(lines) 先擦掉上一次画的行再重画；行数变化安全（按上次实际行数擦）。
 */
export function createRenderer(stream: ProgressStream = process.stdout): Renderer {
  const enabled = isInteractive(stream)
  let painted = 0
  let finished = false
  let lastFlatLine = ''

  function erase() {
    if (painted === 0) return
    stream.write(ESC + painted + 'A' + ESC + '0J')
    painted = 0
  }

  return {
    render(lines) {
      if (finished) return
      if (!enabled) {
        // 非 TTY：只在最后一行变化时输出一行，避免同一状态刷屏
        const last = lines[lines.length - 1]
        if (last != null && last !== lastFlatLine) {
          lastFlatLine = last
          stream.write(last + '\n')
        }
        return
      }
      erase()
      if (!lines.length) return
      stream.write(lines.join('\n') + '\n')
      painted = lines.length
    },
    /** 收尾：擦掉任务区（结果由调用方另行总结），确保光标可见。可重复调用。 */
    done({ clear = true } = {}) {
      if (finished) return
      finished = true
      if (!enabled) return
      if (clear) erase()
      stream.write(ESC + '?25h')
    },
  }
}

const ICON: Record<TaskStatus, () => string> = {
  pending: () => color.dim('○'),
  running: () => color.yellow('◐'),
  ok: () => color.green('✔'),
  fail: () => color.red('✘'),
  skip: () => color.dim('⊘'),
}

/** 任务板：登记任务、维护每行状态、驱动重绘 */
export function createTaskBoard(renderer: Renderer): TaskBoard {
  const order: string[] = []
  const state = new Map<string, TaskState>()

  function redraw(): void {
    renderer.render(order.map((name) => {
      // order 里的名字都由 add() 同时登记进 state，必然查得到
      const t = state.get(name)!
      return ICON[t.status]() + ' ' + t.text
    }))
  }

  return {
    add(name, title) {
      if (state.has(name)) return
      order.push(name)
      state.set(name, { status: 'pending', text: title })
    },
    setStatus(name, status, text) {
      const t = state.get(name)
      if (!t) return
      t.status = status
      if (text != null) t.text = text
      redraw()
    },
    setText(name, text) {
      const t = state.get(name)
      if (!t || t.text === text) return
      t.text = text
      redraw()
    },
    /** 任务正常返回时补默认完成态；已自报 ok/skip 的不覆盖 */
    finishOk(name) {
      const t = state.get(name)
      if (!t || t.status === 'ok' || t.status === 'skip') return
      t.status = 'ok'
      redraw()
    },
    redraw,
  }
}

/**
 * 按阶段执行任务。
 * @returns {Promise<{ failed: boolean, errors: unknown[] }>}  errors 是任务原样抛出的值
 */
export async function runPlan(phases: PlanPhase[], { stream = process.stdout, renderer = createRenderer(stream), keep = false, onBoard }: RunPlanOptions = {}): Promise<PlanResult> {
  const board = createTaskBoard(renderer)
  const resolvePhase = (phase: PlanPhase): Task[] | null => (typeof phase === 'function' ? phase() : phase)
  for (const phase of phases) {
    // 惰性阶段（函数）在执行时才展开，检测结果决定它是否存在
    if (typeof phase === 'function') continue
    for (const task of phase) board.add(task.name, task.title)
  }
  board.redraw()
  onBoard?.(board)

  const errors: unknown[] = []
  for (const rawPhase of phases) {
    const phase = resolvePhase(rawPhase) ?? []
    for (const task of phase) board.add(task.name, task.title)
    if (phase.length) board.redraw()
    await Promise.all(phase.map(async (task: Task) => {
      if (errors.length) {
        board.setStatus(task.name, 'skip', task.title + '  已跳过')
        return
      }
      board.setStatus(task.name, 'running', task.title)
      try {
        await task.run({
          title: (t) => board.setText(task.name, t),
          status: (s, t) => board.setStatus(task.name, s, t),
        })
        // 任务自己没写终态时补默认完成态（自报 ok/skip 的不覆盖）
        board.finishOk(task.name)
      } catch (error) {
        errors.push(error)
        board.setStatus(task.name, 'fail', task.title + '  ' + (error instanceof Error ? error.message : String(error)))
      }
    }))
    if (errors.length) break
  }

  renderer.done({ clear: !keep && errors.length === 0 })
  return { failed: errors.length > 0, errors }
}

/** 下载行标题（与 run.mjs 的任务 title 一致，进度回调只改后半段） */
const ROW_LABEL = { 'dl-postgres': '下载 PostgreSQL', 'dl-redis': '下载 Redis', 'dl-backend': '下载后端' }

/**
 * 把 util.mjs 的下载进度回调接到任务板的对应行上。
 * 下载标签形如「PostgreSQL 16.9.0」「Redis …」「后端 v0.2.26」，映射到 dl-* 任务。
 * @returns {() => void} 还原函数
 */
export function attachDownloadProgress({ board, setDownloadProgressSink }: AttachDownloadProgressOptions): () => void {
  setDownloadProgressSink?.(({ label, percent, detail, done }) => {
    const name = label.startsWith('Redis')
      ? 'dl-redis'
      : label.startsWith('后端')
        ? 'dl-backend'
        : label.startsWith('PostgreSQL')
          ? 'dl-postgres'
          : null
    if (!name || !board) return
    const suffix = (percent != null && !done ? bar(percent) + '  ' : '') + (detail || '')
    board.setText(name, ROW_LABEL[name] + '  ' + suffix)
  })
  return () => setDownloadProgressSink?.(null)
}
