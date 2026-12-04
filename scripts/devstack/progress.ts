/**
 * scripts/devstack/progress.ts —— 启动进度（固定几行，原地刷新）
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
 * 任务形状：{ name, title, run({ status, title, detail }) }
 *   - status(s, text?)  更新状态 pending/running/ok/fail/skip + 可选文字
 *   - title(text)       只更新本行文字
 *   - detail(text)      只更新本行右侧的次要信息（端口、大小、耗时）
 * 外层数组是依次执行的阶段，内层数组是同一阶段内**并发**执行的任务。
 * 任一任务失败：同阶段其余任务继续收尾，后续阶段全部跳过。
 */

import { ICON, c, bar, icon, padEnd, runningIcon, visibleWidth } from './ui.ts'
import type {
  PlanPhase, PlanResult, ProgressStream, Renderer, RunPlanOptions, SetDownloadProgressSink, Task, TaskBoard, TaskKind, TaskStatus,
} from './types.ts'

const ESC = '\x1b['

/** 运行中任务的动画刷新间隔（毫秒）。太小会闪，太大会显得卡。 */
const TICK_MS = 90

/** 任务行缩进：和横幅的「  ● 」对齐 */
const INDENT = '  '

/** 任务板里每一行的状态 */
interface TaskState {
  status: TaskStatus
  text: string
  /** 右侧次要信息（端口 / 文件大小 / 耗时） */
  detail: string
  /** 进入 running 的时刻，用来显示已耗时 */
  startedAt: number | null
  /** 任务类型：决定运行中的图标 */
  kind: TaskKind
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

export { bar }

/** 秒数格式化：小于 10s 保留一位小数，之后取整 */
function seconds(ms: number): string {
  const s = ms / 1000
  return (s < 10 ? s.toFixed(1) : String(Math.round(s))) + 's'
}

/** 已耗时文本；不足 100ms 不显示（「0.0s」这种没信息量，只会闪一下） */
function elapsedText(startedAt: number | null): string {
  if (startedAt == null) return ''
  const ms = Date.now() - startedAt
  return ms < 100 ? '' : seconds(ms)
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

  function erase(): void {
    if (painted === 0) return
    stream.write(ESC + painted + 'A' + ESC + '0J')
    painted = 0
  }

  return {
    get enabled() {
      return enabled
    },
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

/**
 * 一行的排版：图标 + 标题（补齐到统一的列宽）+ 次要信息。
 *
 * 用「所有标题里最长的那个」当列宽，而不是贴到终端右边缘 —— 后者在宽终端上会把
 * 一行拉成「名字 —— 一大段空白 —— 进度条」，读起来很散。
 */
function layout(state: TaskState, tick: number, textWidth: number, animated: boolean): string {
  // 逐行输出模式没有动画：运行中用静态箭头，比定格在某一帧更明确
  const glyph =
    state.status === 'running'
      ? (animated ? runningIcon(tick, state.kind) : c.cyan(ICON.arrow))
      : icon(state.status)
  const text = state.status === 'pending' ? c.dim(state.text) : state.text
  const detail = state.detail ? c.dim(state.detail) : ''
  // 图标列固定 2 列宽：emoji（双宽）和 ✔ ✖ ◍（单宽）混用时，标题列仍然对齐
  const cell = padEnd(glyph, 2)
  // 与横幅的 2 空格缩进对齐
  if (!detail) return INDENT + cell + ' ' + text
  return INDENT + cell + ' ' + padEnd(text, textWidth + 2) + detail
}

/**
 * 启动前的单行等待态：任务板要等阶段规划完成才出现，中间这段（开会话、查端口）
 * 不能让用户对着一片空白。返回 stop()，任务板接手前调用。
 */
export function startBootSpinner(renderer: Renderer, text: string): () => void {
  if (!renderer.enabled) return () => {}
  let tick = 0
  const paint = (): void => renderer.render([INDENT + runningIcon(tick, 'other') + ' ' + c.dim(text)])
  paint()
  const timer = setInterval(() => {
    tick += 1
    paint()
  }, TICK_MS)
  timer.unref?.()
  return () => clearInterval(timer)
}

/** 任务板：登记任务、维护每行状态、驱动重绘 */
export function createTaskBoard(renderer: Renderer): TaskBoard {
  const order: string[] = []
  const state = new Map<string, TaskState>()
  let tick = 0
  let timer: ReturnType<typeof setInterval> | null = null
  // 标题列宽：取所有标题里最长的，细节列紧跟其后。任务陆续登记时自动变宽。
  let textWidth = 0

  function measure(text: string): void {
    const width = visibleWidth(text)
    if (width > textWidth) textWidth = width
  }

  function stopTimer(): void {
    if (!timer) return
    clearInterval(timer)
    timer = null
  }

  function hasRunning(): boolean {
    for (const name of order) if (state.get(name)?.status === 'running') return true
    return false
  }

  /**
   * 只有存在运行中的任务、并且确实在原地刷新时才转。
   * 非 TTY（CI / 管道）下转动画只会把日志刷成一屏，直接关掉。
   */
  function syncTimer(): void {
    if (!renderer.enabled) {
      stopTimer()
      return
    }
    if (hasRunning() && !timer) {
      timer = setInterval(() => {
        tick += 1
        redraw()
      }, TICK_MS)
      timer.unref?.()
    } else if (!hasRunning()) {
      stopTimer()
    }
  }

  function redraw(): void {
    renderer.render(order.map((name) => {
      // order 里的名字都由 add() 同时登记进 state，必然查得到
      const t = state.get(name) as TaskState
      // 运行中的行显示实时耗时，让「卡住了」和「在干活」一眼可分。
      // 只在原地刷新时显示：逐行输出模式每秒一行「0.4s / 0.5s」没有意义。
      if (renderer.enabled && t.status === 'running' && t.startedAt != null && !t.detail) {
        const elapsed = elapsedText(t.startedAt)
        if (elapsed) return layout({ ...t, detail: elapsed }, tick, textWidth, renderer.enabled)
      }
      return layout(t, tick, textWidth, renderer.enabled)
    }))
  }

  return {
    add(name, title, kind = 'other') {
      if (state.has(name)) return
      order.push(name)
      measure(title)
      state.set(name, { status: 'pending', text: title, detail: '', startedAt: null, kind })
    },
    setStatus(name, status, text) {
      const t = state.get(name)
      if (!t) return
      if (status === 'running' && t.status !== 'running') t.startedAt = Date.now()
      const wasRunning = t.status === 'running'
      t.status = status
      if (text != null) {
        // 状态行里出现「标题  细节」两段时，后半段单独放右侧，行内更整齐
        const split = splitDetail(text)
        t.text = split.text
        measure(split.text)
        if (split.detail) t.detail = split.detail
        // 任务收尾时没给新的右侧信息，就清掉上一阶段留下的（例如下载进度条），
        // 否则完成行会一直挂着「42%」这种过期数据
        else if (status !== 'running' || wasRunning) t.detail = ''
      }
      syncTimer()
      redraw()
    },
    setText(name, text) {
      const t = state.get(name)
      if (!t || t.text === text) return
      t.text = text
      measure(text)
      redraw()
    },
    setDetail(name, detail) {
      const t = state.get(name)
      if (!t || t.detail === detail) return
      t.detail = detail
      redraw()
    },
    /** 任务正常返回时补默认完成态；已自报 ok/skip 的不覆盖状态，只补耗时 */
    finishOk(name) {
      const t = state.get(name)
      if (!t) return
      const elapsed = elapsedText(t.startedAt)
      if (t.status !== 'ok' && t.status !== 'skip') t.status = 'ok'
      t.startedAt = null
      if (elapsed && !t.detail) t.detail = elapsed
      syncTimer()
      redraw()
    },
    redraw,
    dispose() {
      stopTimer()
    },
  }
}

/**
 * 把「标题  细节」拆成两段：约定的分隔是**两个空格**，只拆第一处。
 * 没有分隔符就整行当标题（例如「环境检测」这种一句话状态）。
 */
function splitDetail(text: string): { text: string; detail: string } {
  const at = text.indexOf('  ')
  if (at <= 0) return { text, detail: '' }
  return { text: text.slice(0, at), detail: text.slice(at).trim() }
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
    for (const task of phase) board.add(task.name, task.title, task.kind)
  }
  board.redraw()
  onBoard?.(board)

  const errors: unknown[] = []
  try {
    for (const rawPhase of phases) {
      const phase = resolvePhase(rawPhase) ?? []
      for (const task of phase) board.add(task.name, task.title, task.kind)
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
            detail: (d) => board.setDetail(task.name, d),
          })
          // 任务自己没写终态时补默认完成态（自报 ok/skip 的不覆盖）
          board.finishOk(task.name)
        } catch (error) {
          errors.push(error)
          board.setStatus(task.name, 'fail', task.title)
          board.setDetail(task.name, error instanceof Error ? error.message : String(error))
        }
      }))
      if (errors.length) break
    }
  } finally {
    board.dispose()
  }

  renderer.done({ clear: !keep && errors.length === 0 })
  return { failed: errors.length > 0, errors }
}

/**
 * 把 util.ts 的下载进度回调接到任务板的对应行上。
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
    // 进度条固定在右侧，宽度不变，行内文字就不会抖
    const progress = done ? '' : bar(percent) + (percent != null ? ' ' + String(percent).padStart(3) + '%' : '')
    board.setDetail(name, [progress, detail].filter(Boolean).join('  '))
  })
  return () => setDownloadProgressSink?.(null)
}
