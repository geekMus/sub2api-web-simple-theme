#!/usr/bin/env bun
/**
 * scripts/check-scrollbars.ts —— 用户端滚动条架构守卫
 * =================================================================
 *
 * 背景（真实回归，2026-12-04）：
 *   页面右侧滚动条走 theme/styles/scrollbar.css，但各组件（公告铃铛、DataTable、
 *   筛选条…）又各自写 ::-webkit-scrollbar / scrollbar-color，默认、hover、active
 *   三种状态的颜色和宽度到处不一致。修一个地方、别处又冒出来。
 *
 * 架构约定（唯一实现）：
 *   1. 用户端滚动条只允许在 src/theme/styles/scrollbar.css 里定义；
 *   2. 组件需要隐藏滚动条时，统一加 .st-scrollbar-none 类，不写 CSS；
 *   3. 禁止在用户端引入 OverlayScrollbars（原生滚动条统一，见 docs/DESIGN-SYSTEM.md）；
 *   4. 管理端冻结：DataTable / AnnouncementPopup 里管理端专用的滚动条样式保留，
 *      但必须用 html:not(:has(.st-root)) 限界，本守卫对其豁免。
 *
 * 用法：
 *   bun run check:scrollbars          # 有违规 exit 1
 *   bun scripts/check-scrollbars.ts --json
 */

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SCAN_DIRS = [
  join(ROOT, 'src', 'theme'),
  join(ROOT, 'src', 'upstream-ext'),
].filter((dir) => {
  try {
    return readdirSync(dir).length >= 0
  } catch {
    return false
  }
})

/** 唯一允许的滚动条实现 */
const CENTRAL_FILE = normalize(join(ROOT, 'src', 'theme', 'styles', 'scrollbar.css'))

/** 管理端冻结文件的豁免：只允许 html:not(:has(.st-root)) 限界的样式 */
const ADMIN_ONLY_FILES = new Map([
  [normalize(join(ROOT, 'src', 'theme', 'components', 'common', 'DataTable.vue')), '管理端表格滚动条（html:not(:has(.st-root)) 限界）'],
  [normalize(join(ROOT, 'src', 'theme', 'components', 'common', 'AnnouncementPopup.vue')), '管理端公告预览弹窗滚动条（scoped 管理端分支）'],
])

const TEXT_EXT = /\.(vue|css|scss|ts|js|mjs|cjs)$/
const RULES: Array<{ name: string; re: RegExp }> = [
  { name: '::-webkit-scrollbar 自定义', re: /::-webkit-scrollbar/ },
  { name: 'scrollbar-color / scrollbar-width', re: /\bscrollbar-(?:color|width)\s*:/ },
  { name: 'OverlayScrollbars 接管', re: /\boverlayscrollbars\b|\bOverlayScrollbars\b|\.os-(?:scrollbar|theme)/i },
  { name: '旧 scrollbar-hide（请改用 .st-scrollbar-none）', re: /\bscrollbar-hide\b/ },
]

interface Issue {
  file: string
  line: number
  rule: string
  text: string
}

function normalize(path: string): string {
  return path.replaceAll('\\', '/').toLowerCase()
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if (TEXT_EXT.test(entry.name)) out.push(full)
  }
  return out
}

const issues: Issue[] = []
for (const dir of SCAN_DIRS) {
  for (const file of walk(dir)) {
    const key = normalize(file)
    if (key === CENTRAL_FILE) continue
    if (ADMIN_ONLY_FILES.has(key)) continue
    const lines = readFileSync(file, 'utf8').split(/\r?\n/)
    lines.forEach((text, index) => {
      for (const rule of RULES) {
        if (rule.re.test(text)) {
          issues.push({
            file: relative(ROOT, file).replaceAll('\\', '/'),
            line: index + 1,
            rule: rule.name,
            text: text.trim(),
          })
          break
        }
      }
    })
  }
}

const json = process.argv.includes('--json')
if (json) {
  console.log(JSON.stringify({ ok: issues.length === 0, issues }, null, 2))
} else if (issues.length === 0) {
  console.log('✓ 滚动条架构检查通过：唯一实现 = src/theme/styles/scrollbar.css，组件只能用 .st-scrollbar-none')
} else {
  console.error('✗ 发现用户端组件私自定义滚动条，违反唯一实现约定：')
  for (const issue of issues) {
    console.error(`  ${issue.file}:${issue.line}  [${issue.rule}]  ${issue.text}`)
  }
  console.error('')
  console.error('修法：把外观声明移入 src/theme/styles/scrollbar.css；隐藏滚动条改用 .st-scrollbar-none。')
  console.error('背景与状态约定见 docs/DESIGN-SYSTEM.md「滚动条」。')
}

if (issues.length > 0) process.exit(1)
