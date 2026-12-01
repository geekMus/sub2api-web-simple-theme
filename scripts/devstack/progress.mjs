/**
 * scripts/devstack/progress.mjs —— 启动进度可视化
 * ==============================================
 *
 * 自包含开发栈有大量并行任务（首次启动 4 个下载并行、服务启动 2 个并行），
 * 单条进度条表达不了「谁在跑、谁完成了」。这里做一个多任务渲染器：
 *
 *   ▸ 启动开发环境
 *     ✔ PostgreSQL   就绪
 *     ⠹ Redis        ████████░░░░░░░░ 8.1 / 12.0MB · 3.1MB/s
 *     ⠹ 后端          ███░░░░░░░░░░░░░ 3.2 / 39.2MB · 1.8MB/s
 *     · 前端
 *
 * 为什么不用现成的库：scripts/devstack/** 的设计前提是**零依赖**（只用 Node 内置模块），
 * 这样 clone 下来在 pnpm install 之前就能跑。引入 ora / listr2 / cli-progress 会破坏这个前提。
 * 这个渲染器只用 ANSI 转义序列，跨平台（Windows 10+ 终端都支持），非 TTY 自动降级成逐行输出。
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
  green: ESC + '32m',
  red: ESC + '31m',
  cyan: ESC + '36m',
}

/** 按需上色；NO_COLOR 时原样返回 */
function paint(code, text) {
  return useColor ? code + text + C.reset : text
}

const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']

const ANSI_PATTERN = new RegExp('\\x1b\\[[0-9;?]*[a-zA-Z]', 'g')

/** 去掉 ANSI 转义后的可见宽度（CJK 按 2 格算） */
function displayWidth(text) {
  let w = 0
  for (const ch of String(text).replace(ANSI_PATTERN, '')) {
    w += /[\u4e00-\u9fa5\uff00-\uffef]/.test(ch) ? 2 : 1
  }
  return w
}

/** 右侧补空格到指定可见宽度 */
function padTo(text, width) {
  return text + ' '.repeat(Math.max(0, width - displayWidth(text)))
}

/**
 * 创建进度渲染器。
 * @param {{ title?: string, stream?: NodeJS.WriteStream }} options
 */
export function createProgress({ title = '', stream = process.stdout } = {}) {
  // 进度条只要求是 TTY；NO_COLOR 不该把进度也关掉。
  // STACK_NO_PROGRESS=1 可以显式关掉（例如把输出重定向到日志文件时）。
  const interactive = Boolean(stream.isTTY) && process.env.STACK_NO_PROGRESS !== '1'

  const tasks = new Map()
  const order = []
  let renderedLines = 0
  let timer = null
  let frame = 0
  let stopped = false

  const write = (text) => stream.write(text)

  function ensureTask(name) {
    if (!tasks.has(name)) {
      tasks.set(name, { name, status: 'pending', detail: '', percent: null })
      order.push(name)
    }
    return tasks.get(name)
  }

  function statusIcon(task) {
    if (task.status === 'done') return paint(C.green, '✔')
    if (task.status === 'fail') return paint(C.red, '✘')
    if (task.status === 'running') return paint(C.cyan, SPINNER[frame % SPINNER.length])
    return paint(C.dim, '·')
  }

  function bar(percent) {
    const width = 16
    const filled = Math.max(0, Math.min(width, Math.round((percent / 100) * width)))
    return paint(C.cyan, '█'.repeat(filled)) + paint(C.dim, '░'.repeat(width - filled))
  }

  function nameWidth() {
    return Math.max(...order.map((n) => displayWidth(n)), 8) + 2
  }

  function formatTask(task) {
    let line = '  ' + statusIcon(task) + ' ' + padTo(task.name, nameWidth())
    if (task.status === 'running' && task.percent != null) {
      line += bar(task.percent) + ' ' + task.detail
    } else if (task.detail) {
      line += paint(C.dim, task.detail)
    }
    return line
  }

  function draw() {
    if (stopped || !interactive) return
    // 回到已渲染区域顶部，整块重画（比逐行清更不容易错位）
    if (renderedLines > 0) write(C.up(renderedLines) + C.clearDown)
    const lines = []
    if (title) lines.push(paint(C.cyan, '▸ ') + title)
    for (const name of order) lines.push(formatTask(tasks.get(name)))
    if (lines.length > 0) write(lines.join('\n') + '\n')
    renderedLines = lines.length
  }

  function tick() {
    if (stopped || !interactive) return
    frame += 1
    draw()
  }

  const api = {
    /** 开始渲染（隐藏光标、画首帧、启动动画） */
    start() {
      if (!interactive) return api
      write(C.hideCursor)
      renderedLines = 0
      // 必须立刻画一帧，否则后续 add/update 回退重绘会错位
      draw()
      timer = setInterval(tick, 90)
      if (timer.unref) timer.unref()
      return api
    },

    /** 注册任务（幂等） */
    add(name, detail = '') {
      const t = ensureTask(name)
      if (detail && !t.detail) t.detail = detail
      draw()
      return api
    },

    /** 标记进行中；可带百分比与文字 */
    update(name, { detail, percent, status = 'running' } = {}) {
      const t = ensureTask(name)
      t.status = status
      if (detail !== undefined) t.detail = detail
      if (percent !== undefined) t.percent = percent
      draw()
      return api
    },

    /** 标记完成 */
    done(name, detail) {
      const t = ensureTask(name)
      t.status = 'done'
      t.percent = null
      if (detail !== undefined) t.detail = detail
      draw()
      return api
    },

    /** 标记失败 */
    fail(name, detail) {
      const t = ensureTask(name)
      t.status = 'fail'
      t.percent = null
      if (detail !== undefined) t.detail = detail
      draw()
      return api
    },

    /**
     * 在任务块上方打印一行普通日志（不破坏任务状态）。
     * 模块内部的 log.* 会经由 log sink 走到这里。
     */
    logAbove(text) {
      if (!interactive) {
        stream.write(text + '\n')
        return
      }
      if (renderedLines > 0) write(C.up(renderedLines) + C.clearDown)
      renderedLines = 0
      stream.write(text + '\n')
      draw()
    },

    /** 结束渲染（恢复光标、停动画、画最终状态） */
    stop() {
      if (stopped) return
      stopped = true
      if (timer) clearInterval(timer)
      if (interactive) {
        // stopped 之后 draw() 会直接返回，这里先手动画最后一帧
        stopped = false
        draw()
        stopped = true
        write(C.showCursor)
      }
    },
  }

  return api
}
