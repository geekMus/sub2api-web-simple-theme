/**
 * scripts/devstack/ui.ts —— 终端输出的视觉词汇（图标 / 颜色 / 进度条 / 横幅）
 * ======================================================================
 *
 * 所有「长什么样」的判断都集中在这里，progress.ts 只负责排版与重绘。
 * 换图标、换配色、换进度条字符，只改这个文件。
 *
 * 设计口径（参考 Bun 的输出风格）：
 *   1. 图标只用**几何符号**（● ◐ ○ ✓ ✕ »），不用 emoji、不用装饰性字形；
 *      Windows 终端默认字体对盲文旋转符（⠋⣾）和 ⊘ 的渲染经常错位或变方框。
 *   2. 颜色只表达语义：绿=成功、红=失败、黄=进行中、青=标题、灰=次要信息。
 *   3. 进度条用块字符，宽度固定；百分比未知时画成空槽，避免行内跳动。
 */

import color from 'picocolors'

/** STACK_NO_COLOR=1 时连 picocolors 也绕开（NO_COLOR / TERM=dumb 由 picocolors 自己判断） */
const noColor = process.env.STACK_NO_COLOR === '1'
const paint = (fn: (text: string) => string): ((text: string) => string) => (noColor ? (text: string) => text : fn)

export const c = {
  green: paint(color.green),
  red: paint(color.red),
  yellow: paint(color.yellow),
  cyan: paint(color.cyan),
  dim: paint(color.dim),
  bold: paint(color.bold),
  gray: paint(color.gray),
}

/** 任务状态图标：纯几何符号，任何终端字体都能对齐 */
export const ICON = {
  pending: '○',
  running: '◐',
  ok: '✓',
  fail: '✕',
  skip: '–',
  bullet: '●',
  arrow: '»',
  bar: '│',
} as const

export type IconName = keyof typeof ICON

/** 带颜色的状态图标 */
export function icon(status: IconName): string {
  switch (status) {
    case 'ok':
      return c.green(ICON.ok)
    case 'fail':
      return c.red(ICON.fail)
    case 'running':
      return c.yellow(ICON.running)
    case 'skip':
      return c.dim(ICON.skip)
    case 'bullet':
      return c.green(ICON.bullet)
    case 'arrow':
      return c.cyan(ICON.arrow)
    default:
      return c.dim(ICON.pending)
  }
}

/**
 * 动画帧：只转同一个字形所在的一组几何符号（◐ ◓ ◑ ◒）。
 * 不换字形集合、不换宽度，任何字体下都不会让行内跳动。
 */
const FRAMES = ['◐', '◓', '◑', '◒']

/** 取一帧动画（tick 由调用方递增） */
export function frame(tick: number): string {
  return c.yellow(FRAMES[((tick % FRAMES.length) + FRAMES.length) % FRAMES.length])
}

/**
 * 文本进度条：实心块 + 空心块，宽度固定。
 * percent 为 null 表示总量未知（没有 content-length），画成空槽。
 */
export function bar(percent: number | null | undefined, width = 18): string {
  if (percent == null) return c.dim('░'.repeat(width))
  const clamped = Math.max(0, Math.min(100, Math.round(percent)))
  const filled = Math.round((clamped / 100) * width)
  return c.green('█'.repeat(filled)) + c.dim('░'.repeat(width - filled))
}

/**
 * 终端里的显示宽度：去掉 ANSI 序列，中文 / 全角字符按 2 列算。
 *
 * 画框线必须用这个而不是 .length —— 汉字在等宽字体里占两格，
 * 按字符数补空格会让右边框整列错位。
 */
export function visibleWidth(text: string): number {
  const plain = text.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '')
  let width = 0
  for (const ch of plain) {
    const code = ch.codePointAt(0) ?? 0
    // CJK 统一表意文字、全角标点、假名、谚文等按双宽处理
    width +=
      (code >= 0x1100 && code <= 0x115f) ||
      (code >= 0x2e80 && code <= 0xa4cf) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe30 && code <= 0xfe6f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x20000 && code <= 0x3fffd)
        ? 2
        : 1
  }
  return width
}

/** 右侧补空格到指定显示宽度 */
export function padEnd(text: string, width: number): string {
  const gap = width - visibleWidth(text)
  return gap > 0 ? text + ' '.repeat(gap) : text
}

/** 左侧补空格到指定可见宽度 */
export function padStart(text: string, width: number): string {
  const gap = width - visibleWidth(text)
  return gap > 0 ? ' '.repeat(gap) + text : text
}

/** 一行键值对：左标签对齐、右值高亮 */
export function row(label: string, value: string, width = 12): string {
  return '  ' + c.dim(padEnd(label, width)) + value
}

/** 一条淡色分隔线 */
export function divider(width = 46): string {
  return c.dim('─'.repeat(width))
}

/**
 * 顶部横幅：项目名 + 副标题。只在前台交互终端打印一次，非 TTY 不打。
 */
export function banner(subtitle: string, version?: string): string {
  const name = c.bold(c.cyan('sub2api-web-simple-theme'))
  const tail = version ? ' ' + c.dim(version) : ''
  return '\n  ' + icon('bullet') + ' ' + name + tail + '\n    ' + c.dim(subtitle) + '\n'
}

/**
 * 完成后的地址块：标题 + 圆角框，里面的地址高亮。
 */
export function summaryBox(title: string, entries: Array<[string, string]>): string {
  const labelWidth = Math.max(...entries.map(([label]) => visibleWidth(label))) + 2
  const bodyWidth = Math.max(
    ...entries.map(([, value]) => labelWidth + visibleWidth(value)),
    visibleWidth(title),
  )
  const lines: string[] = []
  lines.push('  ' + icon('ok') + ' ' + c.bold(title))
  lines.push('  ' + c.dim('╭' + '─'.repeat(bodyWidth + 2) + '╮'))
  for (const [label, value] of entries) {
    // 边框宽度按 bodyWidth 精确算：'  │ ' + 标签列 + 值列 + ' │'
    const left = padEnd(label, labelWidth)
    const right = padEnd(value, bodyWidth - labelWidth)
    lines.push('  ' + c.dim(ICON.bar) + ' ' + c.dim(left) + c.cyan(right) + ' ' + c.dim(ICON.bar))
  }
  lines.push('  ' + c.dim('╰' + '─'.repeat(bodyWidth + 2) + '╯'))
  return lines.join('\n')
}
