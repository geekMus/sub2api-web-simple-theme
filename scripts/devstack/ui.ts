/**
 * scripts/devstack/ui.ts —— 终端输出的视觉词汇（图标 / 颜色 / 进度条 / 横幅）
 * ======================================================================
 *
 * 所有「长什么样」的判断都集中在这里，progress.ts 只负责排版与重绘。
 * 换图标、换配色、换进度条字符，只改这个文件。
 *
 * 图标口径：**全程 emoji**，和 Bun 自己的包管理器输出保持一致。
 * Bun 的 `ProgressStrings.rs` 在终端支持 ANSI 时就是用 emoji 打头的：
 *
 *   🔍 Resolving   🚚 Extracting   📦 Installing   🔒 Saving lockfile   ⚙️ Running script
 *
 * 我们沿用同一套语义：
 *   🔍 检测 / 🚚 下载 / 📦 安装与初始化 / ⚙️ 启动服务 / 🌐 前端
 *   ✅ 完成 / ❌ 失败 / ➖ 跳过 / ⚪ 等待
 *
 * 运行中的动画：下载用 🚚（Bun 的「小车」，配进度条），其余任务用月相
 * 🕐🕑🕒…🕛 时钟转轮 —— 都是 emoji、都是双宽，行内不会跳。
 *
 * 不喜欢 emoji 或终端字体不支持时，设 `STACK_ASCII=1` 退回几何符号版本。
 */

import color from 'picocolors'

/** STACK_NO_COLOR=1 时连 picocolors 也绕开（NO_COLOR / TERM=dumb 由 picocolors 自己判断） */
const noColor = process.env.STACK_NO_COLOR === '1'
const paint = (fn: (text: string) => string): ((text: string) => string) => (noColor ? (text: string) => text : fn)

/** 纯文本模式：不用 emoji，退回几何符号（等宽字体下也能对齐） */
const asciiOnly = process.env.STACK_ASCII === '1'

export const c = {
  green: paint(color.green),
  red: paint(color.red),
  yellow: paint(color.yellow),
  cyan: paint(color.cyan),
  dim: paint(color.dim),
  bold: paint(color.bold),
  gray: paint(color.gray),
}

/** 任务的状态图标（emoji 版） */
const EMOJI = {
  pending: '⚪',
  ok: '✅',
  fail: '❌',
  skip: '➖',
  detect: '🔍',
  download: '🚚',
  install: '📦',
  service: '⚙️',
  frontend: '🌐',
  bullet: '📦',
  arrow: '➡️',
  bar: '│',
} as const

/** 纯文本模式的同一套图标 */
const ASCII = {
  pending: '○',
  ok: '✓',
  fail: '✕',
  skip: '–',
  detect: '?',
  download: '↓',
  install: '+',
  service: '»',
  frontend: '>',
  bullet: '●',
  arrow: '»',
  bar: '│',
} as const

export const ICON = asciiOnly ? ASCII : EMOJI

export type IconName = keyof typeof EMOJI

/** 带颜色的状态图标 */
export function icon(status: IconName): string {
  switch (status) {
    case 'ok':
      return c.green(ICON.ok)
    case 'fail':
      return c.red(ICON.fail)
    case 'skip':
      return c.dim(ICON.skip)
    case 'bullet':
      return c.green(ICON.bullet)
    case 'arrow':
      return c.cyan(ICON.arrow)
    case 'detect':
    case 'download':
    case 'install':
    case 'service':
    case 'frontend':
      return ICON[status]
    default:
      return c.dim(ICON.pending)
  }
}

/** 时钟转轮：12 帧，全部 emoji、全部双宽，任何字号下都能看清「在转」 */
const CLOCK_FRAMES = ['🕐', '🕑', '🕒', '🕓', '🕔', '🕕', '🕖', '🕗', '🕘', '🕙', '🕚', '🕛']
/** 纯文本模式的转轮：同一个几何字形的四个方向 */
const GEOMETRY_FRAMES = ['◐', '◓', '◑', '◒']

/**
 * 运行中的图标。
 * @param tick 帧序号
 * @param kind 任务类型：下载任务固定用 Bun 的 🚚，其余用月相转轮
 */
export function runningIcon(tick: number, kind: 'download' | 'other' = 'other'): string {
  if (asciiOnly) {
    return c.yellow(GEOMETRY_FRAMES[((tick % GEOMETRY_FRAMES.length) + GEOMETRY_FRAMES.length) % GEOMETRY_FRAMES.length])
  }
  if (kind === 'download') return ICON.download
  return CLOCK_FRAMES[((tick % CLOCK_FRAMES.length) + CLOCK_FRAMES.length) % CLOCK_FRAMES.length]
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

/** 判断一个码点是否按 2 列显示（CJK + emoji） */
function isWideCode(code: number): boolean {
  return (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2600 && code <= 0x27bf) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x1f000 && code <= 0x1faff) ||
    (code >= 0x20000 && code <= 0x3fffd)
  )
}

/**
 * 终端里的显示宽度：去掉 ANSI 序列，中文 / 全角 / emoji 按 2 列算。
 *
 * 画框线必须用这个而不是 .length —— 否则右边框整列错位。
 */
export function visibleWidth(text: string): number {
  const plain = text.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '')
  let width = 0
  for (const ch of plain) {
    const code = ch.codePointAt(0) ?? 0
    // U+FE0F 是变体选择符（把字符变成 emoji 呈现），本身不占宽度
    if (code === 0xfe0f) continue
    width += isWideCode(code) ? 2 : 1
  }
  return width
}

/** 右侧补空格到指定显示宽度 */
export function padEnd(text: string, width: number): string {
  const gap = width - visibleWidth(text)
  return gap > 0 ? text + ' '.repeat(gap) : text
}

/** 左侧补空格到指定显示宽度 */
export function padStart(text: string, width: number): string {
  const gap = width - visibleWidth(text)
  return gap > 0 ? ' '.repeat(gap) + text : text
}

/** 一行键值对：左标签对齐、右值高亮 */
export function row(label: string, value: string, width = 12): string {
  return '  ' + c.dim(padEnd(label, width)) + value
}

/** 一条淡色的分隔线 */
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
