#!/usr/bin/env bun
/**
 * scripts/check-theme-surface.ts —— 用户端「底色 / 高度口径」守卫
 * ================================================================
 *
 * 防的是这类回归：页面底部漏出一条颜色不对的横条。
 *
 * 已发生过的真实 bug（2026-11-30）：
 *   body 用的是 Tailwind dark:bg-dark-950（#020617 深蓝），用户端画布 .st-root 用
 *   --st-canvas（#0b0c10 近黑）。移动端 100vh ≠ 100dvh（地址栏收放），.st-root 比 body
 *   矮一截，底部就漏出 body 那层蓝 —— 看起来像「布局漏底」。
 *
 * 四条规则（零依赖，Bun 直接跑 TS）：
 *
 *   R1 画布兜底：simple-theme.css 必须把 html / body 也刷成 --st-canvas。
 *   扫描范围：src/theme/** 与 src/upstream-ext/**（充值中心等用户端页面在后者）。
 *
 *   R2 高度口径：用户端里定高的 vh（height / min-height）必须给出同值 dvh，
 *      否则移动端会与 .st-root 产生高度差。max-height 是内滚容器上限，不在范围内。
 *   R3 禁止 h-screen / min-h-screen：它们写死 100vh。
 *   R4 全屏遮罩底色：fixed inset-0 的遮罩不要用浅色底且无暗色覆盖。
 *
 * 用法：
 *   bun scripts/check-theme-surface.ts            # 人类可读；有违规 exit 1
 *   bun scripts/check-theme-surface.ts --json     # 机器可读
 *   bun scripts/check-theme-surface.ts --help
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(SCRIPT_DIR, '..')
const THEME_DIR = join(ROOT, 'src', 'theme')
const EXT_DIR = join(ROOT, 'src', 'upstream-ext')
const THEME_CSS = join(THEME_DIR, 'styles', 'simple-theme.css')

/** 用户端扫描根：theme 与 upstream-ext（充值中心等页面在后者） */
const SCAN_ROOTS: Array<{ prefix: string; dir: string }> = [
  { prefix: 'src/theme/', dir: THEME_DIR },
  { prefix: 'src/upstream-ext/', dir: EXT_DIR },
]

/** 收集扫描文件，返回仓库相对路径（如 src/theme/views/HomeView.vue） */
function scanFiles(): string[] {
  const out: string[] = []
  for (const root of SCAN_ROOTS) {
    if (!existsSync(root.dir)) continue
    for (const rel of listFiles(root.dir)) out.push(root.prefix + rel)
  }
  return out.sort()
}

/** 按仓库相对路径读取扫描文件 */
function readScanFile(file: string): string {
  for (const root of SCAN_ROOTS) {
    if (file.startsWith(root.prefix)) return readFileSync(join(root.dir, file.slice(root.prefix.length)), 'utf8')
  }
  throw new Error('未知扫描路径：' + file)
}

/** 规则编号 */
type RuleId = 'R1' | 'R2' | 'R3' | 'R4'

/** 一条口径问题 */
interface SurfaceIssue {
  rule: RuleId
  file: string
  line?: number
  detail: string
}

/** 命令行选项 */
interface Options {
  json: boolean
  help: boolean
}

function fail(message: string, code = 2): never {
  console.error('✗ ' + message)
  process.exit(code)
}

function printHelp(): void {
  console.log(
    [
      '用法：',
      '  bun scripts/check-theme-surface.ts [选项]',
      '',
      '选项：',
      '  --json      输出机器可读 JSON',
      '  -h, --help  显示本帮助',
      '',
      '检查：R1 画布兜底 / R2 高度口径 / R3 h-screen / R4 全屏遮罩底色',
      '规则说明见 agents/structure.md「底色与高度口径」。',
    ].join('\n'),
  )
}

function parseArgs(argv: string[]): Options {
  const opts: Options = { json: false, help: false }
  for (const arg of argv) {
    if (arg === '--json') opts.json = true
    else if (arg === '--help' || arg === '-h') opts.help = true
    else fail('未知参数：' + arg)
  }
  return opts
}

function listFiles(dir: string, base: string = dir): string[] {
  const out: string[] = []
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listFiles(full, base))
    else if (entry.isFile() && /\.(vue|css|scss|ts)$/.test(entry.name)) {
      out.push(relative(base, full).split(sep).join('/'))
    }
  }
  return out.sort()
}

function isCommentLine(trimmed: string): boolean {
  return (
    trimmed.startsWith('*') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/*') ||
    trimmed.startsWith('<!--')
  )
}

/** R1：html / body 是否也被刷成 --st-canvas */
function checkCanvasBacking(): SurfaceIssue[] {
  const issues: SurfaceIssue[] = []
  if (!existsSync(THEME_CSS)) {
    issues.push({ rule: 'R1', file: 'src/theme/styles/simple-theme.css', detail: '文件不存在' })
    return issues
  }
  const text = readFileSync(THEME_CSS, 'utf8')
  const hasHtmlRule = /html:has\(body\s+\.st-root\)[\s\S]{0,200}?background(-color)?\s*:\s*var\(--st-canvas\)/.test(text)
  const hasBodyRule = /body:has\(\.st-root\)[\s\S]{0,200}?background(-color)?\s*:\s*var\(--st-canvas\)/.test(text)
  if (!hasHtmlRule) {
    issues.push({
      rule: 'R1',
      file: 'src/theme/styles/simple-theme.css',
      detail: '缺少 html:has(body .st-root) 的 background-color: var(--st-canvas) —— body 的 Tailwind 深蓝底会在页面底部漏出来',
    })
  }
  if (!hasBodyRule) {
    issues.push({
      rule: 'R1',
      file: 'src/theme/styles/simple-theme.css',
      detail: '缺少 body:has(.st-root) 的 background-color: var(--st-canvas)',
    })
  }
  return issues
}

/**
 * R2：定高的 vh 必须给出同值 dvh。
 *
 * 只认「height / min-height 语境里出现的 vh」，且排除 max-height（内滚容器上限）。
 * 判定安全的条件（任一）：
 *   1. 同一行同时出现同值 dvh 或 svh；
 *   2. 附近若干行内出现同值 dvh 或 svh（渐进覆盖写法）；
 *   3. 附近出现 `@supports not (height: 1dvh)`（老浏览器兜底）。
 *
 * dvh 与 svh 的区别：dvh 随移动端地址栏收放而变，页面内容会跟着重新布局；
 * svh 取最小视口高度、恒定不变。需要「滚动时布局不跳」的区块（如首页首屏）
 * 应当用 svh，两者都能避免与 .st-root 的高度差漏底，故都视为合格配套。
 */
function checkViewportUnits(files: string[]): SurfaceIssue[] {
  const issues: SurfaceIssue[] = []
  for (const rel of files) {
    const text = readScanFile(rel)
    const lines = text.split(/\r?\n/)
    lines.forEach((line, i) => {
      const trimmed = line.trim()
      if (!trimmed || isCommentLine(trimmed)) return
      if (/max-h-|max-height/.test(trimmed)) return

      // 抽出这一行里的 vh 数值（例如 100vh / 85vh / clamp(360px, 52vh, 560px)）
      const vhMatches = [...trimmed.matchAll(/(\d+)vh\b/g)].map((m) => m[1])
      if (vhMatches.length === 0) return

      // 必须是定高语境：CSS 的 height/min-height，或 Tailwind 的 h-[Nvh] / min-h-[Nvh]
      const isHeightContext =
        /(^|[;{\s])(min-)?height\s*:/.test(trimmed) ||
        /\b(min-)?h-\[\s*[^\]]*\d+vh/.test(trimmed)
      if (!isHeightContext) return

      const window = lines.slice(Math.max(0, i - 4), i + 10).join('\n')
      const hasSupportsFallback = /@supports\s+not\s*\(\s*height:\s*1dvh\s*\)/.test(window)

      for (const vhValue of vhMatches) {
        if (hasSupportsFallback) break
        const companion = new RegExp('(^|[^\\d])' + vhValue + '(dvh|svh)\\b')
        if (companion.test(window)) continue
        issues.push({
          rule: 'R2',
          file: rel,
          line: i + 1,
          detail:
            vhValue + 'vh 没有配套的 ' + vhValue + 'dvh/svh（移动端地址栏收放会与 .st-root 产生高度差，底部漏底色）：' + trimmed.slice(0, 90),
        })
        break
      }
    })
  }
  return issues
}

/** R3：用户端组件不要用 h-screen / min-h-screen */
function checkScreenHeight(files: string[]): SurfaceIssue[] {
  const issues: SurfaceIssue[] = []
  for (const rel of files) {
    if (!rel.endsWith('.vue')) continue
    const text = readScanFile(rel)
    text.split(/\r?\n/).forEach((line, i) => {
      const trimmed = line.trim()
      if (!trimmed || isCommentLine(trimmed)) return
      if (!/\b(min-)?h-screen\b/.test(trimmed)) return
      issues.push({
        rule: 'R3',
        file: rel,
        line: i + 1,
        detail: 'h-screen / min-h-screen 写死 100vh，改用 .st-root 或 100dvh',
      })
    })
  }
  return issues
}

/** R4：fixed inset-0 遮罩不要用浅色底且无暗色覆盖 */
function checkFullscreenOverlay(files: string[]): SurfaceIssue[] {
  const issues: SurfaceIssue[] = []
  for (const rel of files) {
    if (!rel.endsWith('.vue')) continue
    const text = readScanFile(rel)
    text.split(/\r?\n/).forEach((line, i) => {
      const trimmed = line.trim()
      if (!trimmed || isCommentLine(trimmed)) return
      if (!/fixed\s+inset-0/.test(trimmed)) return
      const lightBg = trimmed.match(/\bbg-(white|gray-(50|100|200|300|400))\b/)
      if (!lightBg) return
      if (/dark:bg-/.test(trimmed)) return
      issues.push({
        rule: 'R4',
        file: rel,
        line: i + 1,
        detail: '全屏遮罩用了浅色底且无暗色覆盖，暗色下会露出浅色：' + trimmed.slice(0, 90),
      })
    })
  }
  return issues
}

const RULE_LABELS: Record<RuleId, string> = {
  R1: '画布兜底',
  R2: '高度口径',
  R3: 'h-screen',
  R4: '全屏遮罩底色',
}

function main(): void {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    printHelp()
    return
  }
  if (!existsSync(THEME_DIR)) fail('找不到 src/theme')

  const files = scanFiles()
  const issues: SurfaceIssue[] = [
    ...checkCanvasBacking(),
    ...checkViewportUnits(files),
    ...checkScreenHeight(files),
    ...checkFullscreenOverlay(files),
  ]

  const ok = issues.length === 0
  if (opts.json) {
    console.log(JSON.stringify({ tool: 'check-theme-surface', ok, scanned: files.length, issues }, null, 2))
    process.exitCode = ok ? 0 : 1
    return
  }

  console.log('用户端底色 / 高度口径检查')
  console.log('扫描 ' + files.length + ' 个文件（src/theme/** + src/upstream-ext/**）')
  console.log('')
  if (ok) {
    console.log('✔ 底色与高度口径一致：html / body / .st-root 三层同底色，定高都给了 dvh 口径。')
    return
  }
  for (const issue of issues) {
    console.log('✘ [' + issue.rule + ' ' + RULE_LABELS[issue.rule] + '] ' + issue.file + (issue.line ? ':' + issue.line : ''))
    console.log('   ' + issue.detail)
  }
  console.log('')
  console.log('✘ 存在 ' + issues.length + ' 处问题；规则见 agents/structure.md「底色与高度口径」。')
  process.exitCode = 1
}

try {
  main()
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}
