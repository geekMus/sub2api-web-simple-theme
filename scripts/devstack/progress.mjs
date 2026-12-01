/**
 * scripts/devstack/progress.mjs —— 启动进度（bun 风格）
 * ====================================================
 *
 * 设计参考 bun：极简、小写、对齐、耗时放右列，不堆框线和感叹号。
 *
 *   devstack
 *
 *     ✓ postgres    55432           45ms
 *     ✓ redis       56379           12ms
 *     ⠿ backend     ████░░░░░░      12.4/39.2MB
 *     · frontend
 *
 * 为什么不用现成的库：scripts/devstack/** 的前提是**零依赖**（只用 Node 内置模块），
 * 这样 clone 下来在 pnpm install 之前就能跑。这里只用 ANSI 转义序列，
 * 非 TTY 自动降级成逐行输出。
 *
 * 渲染规则：只要 stdout 是 TTY，就是**整块原地重绘**（光标上移 + 清行后重画任务列表），
 * 保证同一任务的 spinner 和进度条在同一行上连续变化；只有非 TTY（重定向到文件、CI）
 * 或 STACK_NO_PROGRESS=1 才退化成逐行追加。
 */

/** NO_COLOR 只管颜色；进度条是否显示由 TTY 与 STACK_NO_PROGRESS 决定 */
const useColor = !process.env.NO_COLOR

const ESC = '\x1b['
const C = {
  hideCursor: ESC + '?25l',
  showCursor: ESC + '?25h',
  up: (n) => (n > 0 ? ESC + n + 'A' : ''),
  clearDown: ESC + 'J',
  reset: ESC + '0m',
  dim: ESC + '2m',
  bold: ESC + '1m',
  green: ESC + '32m',
  red: ESC + '31m',
  yellow: ESC + '33m',
}

function paint(code, text) {
  return useColor ? code + text + C.reset : text
}

const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']
const SPINNER_RE = new RegExp('[' + SPINNER.join('') + ']', 'g')

const ANSI_PATTERN = new RegExp('\\x1b\\[[0-9;?]*[a-zA-Z]', 'g')

/** 去掉 ANSI 后的可见宽度（CJK 按 2 格） */
function displayWidth(text) {
  let w = 0
  for (const ch of String(text).replace(ANSI_PATTERN, '')) {
    w += /[\u4e00-\u9fa5\uff00-\uffef]/.test(ch) ? 2 : 1
  }
  return w
}

function padEnd(text, width) {
  return text + ' '.repeat(Math.max(0, width - displayWidth(text)))
}

function padStart(text, width) {
  return ' '.repeat(Math.max(0, width - displayWidth(text))) + text
}

/** 耗时格式：<1s 用 ms，否则保留一位小数的 s（bun 的写法） */
function formatDuration(ms) {
  // 太快（<5ms）不显示耗时，避免出现一排 "0ms" 的噪音
  if (ms == null || ms < 5) return ''
  return ms < 1000 ? Math.round(ms) + 'ms' : (ms / 1000).toFixed(1) + 's'
}

/** 细进度条：bun 不喜欢粗块，用 10 格 */
function bar(percent) {
  const width = 10
  const filled = Math.max(0, Math.min(width, Math.round((percent / 100) * width)))
  return paint(C.dim, '█'.repeat(filled)) + paint(C.dim, '░'.repeat(width - filled))
}

/**
 * 创建进度渲染器。
 * @param {{ title?: string, stream?: NodeJS.WriteStream, onRender?: (text: string) => void }} options
 */
export function createProgress({ title = 'devstack', stream = process.stdout, onRender = null } = {}) {
  const interactive = Boolean(stream.isTTY) && process.env.STACK_NO_PROGRESS !== '1'
  // 交互终端里整块原地重绘：spinner 才会转、进度条才会走；非 TTY 降级成逐行输出。
  // 不要再按 process.platform 关掉重绘——那样 Windows 上只剩「每次涨 20% 打一行」，
  // 同一任务的进度看起来被拆成一条条独立日志，用户看到的就不是进度条了。
  const redraw = interactive

  const tasks = new Map()
  const order = []
  let renderedLines = 0
  let timer = null
  let frame = 0
  let stopped = false
  let lastLines = new Map()
  const printedStates = new Map()
  const startedAt = Date.now()

  const write = (text) => stream.write(text)

  function ensureTask(name) {
    if (!tasks.has(name)) {
      tasks.set(name, {
        name,
        status: 'pending',
        detail: '',
        percent: null,
        startedAt: null,
        endedAt: null,
      })
      order.push(name)
    }
    return tasks.get(name)
  }

  function icon(task) {
    if (task.status === 'done') return paint(C.green, '✓')
    if (task.status === 'fail') return paint(C.red, '✗')
    if (task.status === 'running') return SPINNER[frame % SPINNER.length]
    return paint(C.dim, '·')
  }

  function nameWidth() {
    return Math.max(...order.map((n) => displayWidth(n)), 6)
  }

  /** 右列信息：进行中显示进度/详情，完成后显示耗时 */
  function rightColumn(task) {
    // 只在结束时显示耗时；进行中的累计时间会不停跳变，看着乱也没信息量
    const dur = formatDuration(
      task.endedAt != null && task.startedAt != null ? task.endedAt - task.startedAt : null,
    )
    const parts = []
    if (task.status === 'running' && task.percent != null) parts.push(bar(task.percent))
    if (task.detail) parts.push(task.detail)
    if (dur) parts.push(paint(C.dim, dur))
    return parts.join('  ')
  }

  function formatTask(task) {
    const name = padEnd(task.name, nameWidth())
    const right = rightColumn(task)
    if (!right) return '  ' + icon(task) + ' ' + name
    return '  ' + icon(task) + ' ' + name + '  ' + right
  }

  function clearProgress() {
    return renderedLines > 0 ? C.up(renderedLines) + C.clearDown : ''
  }

  function draw() {
    if (stopped) return
    const lines = []
    if (title) lines.push(paint(C.dim, title))
    for (const name of order) lines.push(formatTask(tasks.get(name)))

    if (redraw) {
      write(clearProgress() + (lines.length ? lines.join('\n') + '\n' : ''))
      renderedLines = lines.length
    } else {
      for (const name of order) {
        const task = tasks.get(name)
        if (task.status === 'pending') continue
        // 非 TTY 没有重绘，只能靠「状态变化」决定要不要补一行
        const state = task.status
        if (printedStates.get(name) === state) continue
        printedStates.set(name, state)
        write(formatTask(task).replace(ANSI_PATTERN, '') + '\n')
      }
    }

    // 日志文件：只上报变化的行，且把 spinner 帧过滤掉（否则每 90ms 刷一行）
    if (onRender) {
      const current = new Map()
      for (const name of order) {
        current.set(name, formatTask(tasks.get(name)).replace(ANSI_PATTERN, '').trim().replace(SPINNER_RE, '⠿'))
      }
      const changed = []
      for (const [name, text] of current) {
        if (lastLines.get(name) !== text) changed.push(text)
      }
      if (changed.length > 0) {
        lastLines = current
        onRender(changed.join('\n'))
      }
    }
  }

  function tick() {
    if (stopped || !redraw || stream.writableNeedDrain) return
    frame += 1
    draw()
  }

  const api = {
    /** 进度条是否真的在渲染（TTY 且未禁用） */
    isInteractive() {
      return interactive
    },

    start() {
      if (!redraw) return api
      write(C.hideCursor)
      renderedLines = 0
      draw()
      timer = setInterval(tick, 90)
      timer.unref()
      return api
    },

    add(name, detail = '') {
      const t = ensureTask(name)
      if (detail && !t.detail) t.detail = detail
      draw()
      return api
    },

    update(name, { detail, percent, status = 'running' } = {}) {
      const t = ensureTask(name)
      if (t.startedAt == null && status === 'running') t.startedAt = Date.now()
      t.status = status
      if (detail !== undefined) t.detail = detail
      if (percent !== undefined) t.percent = percent
      draw()
      return api
    },

    /**
     * 只更新右侧文字，不改状态（用于下载完成这类「补充信息」）。
     * 同时清掉进度百分比——下载已结束，不该再显示转圈和进度条。
     */
    detail(name, text) {
      const t = ensureTask(name)
      if (t.status !== 'done' && t.status !== 'fail') {
        t.detail = text
        t.percent = null
      }
      draw()
      return api
    },

    done(name, detail) {
      const t = ensureTask(name)
      if (t.startedAt == null) t.startedAt = Date.now()
      t.status = 'done'
      t.endedAt = Date.now()
      t.percent = null
      if (detail !== undefined) t.detail = detail
      draw()
      return api
    },

    fail(name, detail) {
      const t = ensureTask(name)
      if (t.startedAt == null) t.startedAt = Date.now()
      t.status = 'fail'
      t.endedAt = Date.now()
      t.percent = null
      if (detail !== undefined) t.detail = detail
      draw()
      return api
    },

    /** 在任务块上方打印一行（vite 输出等） */
    logAbove(text) {
      if (!redraw) {
        stream.write(text + '\n')
        onRender?.(text)
        return
      }
      write(clearProgress())
      renderedLines = 0
      stream.write(text + '\n')
      if (onRender) onRender(text)
      draw()
    },

    /** 收尾：画出最终状态、恢复光标 */
    stop() {
      if (stopped) return
      if (redraw) draw()
      stopped = true
      if (timer) clearInterval(timer)
      if (redraw) write(C.showCursor)
    },

    /** 总耗时（用于最后的 ready 提示） */
    elapsed() {
      return Date.now() - startedAt
    },
  }

  return api
}

export { formatDuration, paint, C }
