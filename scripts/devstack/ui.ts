/**
 * scripts/devstack/ui.ts —— 终端输出的视觉词汇（图标 / 颜色 / 进度条 / 横幅）
 * ======================================================================
 *
 * 所有「长什么样」的判断都集中在这里，progress.ts 只负责排版与重绘。
 * 换图标、换配色、换进度条字符，只改这个文件。
 *
 * 图标口径：**以 Bun 的 emoji 为主体，状态位用文本符号**。
 *
 * Bun 的 `ProgressStrings.rs` 在终端支持 ANSI 时就是用 emoji 打头的：
 *
 *   🔍 Resolving   🚚 Extracting   📦 Installing   🔒 Saving lockfile   ⚙️ Running script
 *
 * 这里沿用同一套语义，只在「状态」上换掉 emoji 对勾：
 *   🔍 检测 / 🚚 下载 / 📦 安装与初始化 / ⚙️ 启动服务 / 🌐 前端   ← Bun 的 phase emoji
 *   ⚪ 等待 / ➖ 跳过                                          ← 也用 emoji（形状简单，字重轻）
 *   ✔ 完成 / ✖ 失败                                            ← 文本符号，比 ✅/❌ 细一圈
 *
 * 运行中的动画：
 *   - 环境检测：`◍ ◎ ◉ ○` 圆点脉冲（1 字符宽，最克制）
 *   - 下载：固定 🚚（Bun 的「小车」）配进度条
 *   - 启服务 / 前端：固定阶段 emoji（⚙️ / 🌐），靠右侧实时耗时体现「在动」
 *
 * 不喜欢 emoji 或终端字体不支持时，设 `STACK_ASCII=1` 退回几何符号版本。
 */

import color from 'picocolors'
import type { TaskKind } from './types.ts'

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

/**
 * 任务图标：**全部 emoji、全部双宽**。
 *
 * 混用 emoji 和 ✔ ✖ 这类文本符号会踩「东亚宽度歧义」的坑：同一个字符在不同
 * 终端是 1 列还是 2 列不一定，标题列就会错位。统一用 emoji 后宽度固定为 2，
 * 不需要任何补位也能对齐。
 */
const EMOJI = {
  pending: '⚪',
  ok: '🟢',
  fail: '🔴',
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

/** 纯文本模式的转轮：同一个几何字形的四个方向（仅 STACK_ASCII=1 时用） */
const GEOMETRY_FRAMES = ['◐', '◓', '◑', '◒']

/**
 * 运行中的图标：沿用 Bun 的做法——**运行中不换字形**，用该阶段的固定 emoji。
 *
 *   🔍 检测 / 🚚 下载 / 📦 安装 / ⚙️ 启动服务 / 🌐 前端
 *
 * 「在动」的感觉由右侧的实时耗时和下载进度条提供；Bun 自己也没有逐行 spinner。
 * 只有 STACK_ASCII=1 时才用几何字符转轮。
 */
export function runningIcon(tick: number, kind: TaskKind = 'other'): string {
  if (asciiOnly) {
    return c.yellow(GEOMETRY_FRAMES[((tick % GEOMETRY_FRAMES.length) + GEOMETRY_FRAMES.length) % GEOMETRY_FRAMES.length])
  }
  switch (kind) {
    case 'download':
      return ICON.download
    case 'detect':
      return ICON.detect
    case 'service':
      return ICON.service
    case 'frontend':
      return ICON.frontend
    default:
      return ICON.install
  }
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
 * 不落在 emoji 主区、但在多数终端里按双宽渲染的符号。
 * ⚪ / ➖ / ⚠ 这类「符号型 emoji」都在 U+2600 区，按码点区间判断会误伤
 * ✔ ✖ ◍ ◎ 这些我们同样在用的单宽文本符号，所以单独列出来。
 */
const WIDE_SYMBOLS = new Set<string>(['⚪', '⚫', '➖', '⚠', '⚠️', '⚙', '⚙️', '✅', '❌', '➡', '➡️', '🟢', '🔴'])

/** 判断一个码点是否按 2 列显示（CJK + emoji） */
function isWideCode(code: number, ch: string): boolean {
  if (WIDE_SYMBOLS.has(ch)) return true
  // U+FE0F（变体选择符）本身 0 宽，由调用方跳过
  if (code === 0xfe0f) return false
  return (
    (code >= 0x1100 && code <= 0x115f) ||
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
    width += isWideCode(code, ch) ? 2 : 1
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
