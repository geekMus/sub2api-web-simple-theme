/**
 * 依赖质量检查
 * ---------------------------------------------------------------------------
 * 规则：package.json 里声明的每个依赖都必须能在仓库里找到使用痕迹；
 * 找不到且不在「必需但非导入」白名单里的，视为空置依赖 → 报错退出（CI 拦截）。
 *
 * 「使用痕迹」包括：静态 import / 动态 import() / require / CSS @import /
 * 以及在配置文件里按名字引用（如 tailwind.config.js、vite.config.ts）。
 *
 * 白名单只放「确实必需、但不在源码里 import」的依赖：类型包、CLI 工具、
 * 配置文件加载的 ESLint/PostCSS 插件等，每条都要写清理由（见 ALLOW）。
 *
 * 用法：
 *   bun scripts/check-deps.ts            检查，有问题退出码 1
 *   bun scripts/check-deps.ts --markdown 额外输出 Markdown 表格（用于文档）
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const ROOT = process.cwd()
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  '.devstack',
  '.tmp-ref',
  '.tmp-shots',
  '.tmp-work',
  '.tmp-edge-profile',
])
const SOURCE_EXT = /\.(ts|tsx|js|jsx|vue|css|html|mjs|cjs)$/
const EXTRA_ENTRIES = ['vite.config.ts', 'tailwind.config.js', 'index.html', 'eslint.config.js', 'postcss.config.js']

/** 分层归属：upstream=上游同步区，theme=主题层，kernel=共享内核，tooling=工具链 */
type Zone = 'upstream' | 'theme' | 'kernel' | 'tooling'

const ALLOW = new Map<string, string>([
  ['typescript', '类型检查与编译，走 CLI（tsc / vue-tsc）'],
  ['vue-tsc', '单文件组件类型检查，走 CLI'],
  ['eslint', '代码检查，走 CLI'],
  ['eslint-plugin-vue', 'ESLint 的 Vue 规则，由 eslint.config.js 加载'],
  ['@typescript-eslint/eslint-plugin', 'ESLint 的 TS 规则，由 eslint.config.js 加载'],
  ['@typescript-eslint/parser', 'ESLint 的 TS 解析器，由 eslint.config.js 加载'],
  ['vue-eslint-parser', '.vue 解析器，由 eslint.config.js 加载'],
  ['postcss', 'CSS 处理管线，由构建链路调用'],
  ['autoprefixer', 'PostCSS 自动补前缀插件，由 postcss 配置加载'],
  ['@intlify/message-compiler', 'vue-i18n 的编译期配套，版本必须与 vue-i18n 对齐'],
])

const ALLOW_PREFIX = ['@types/']

function isAllowed(name: string): string | null {
  const exact = ALLOW.get(name)
  if (exact) return exact
  const prefix = ALLOW_PREFIX.find(p => name.startsWith(p))
  return prefix ? `${prefix}* 类型声明包，供 TypeScript 解析` : null
}

function zoneOf(file: string): Zone {
  const p = file.split(sep).join('/')
  if (p.startsWith('src/upstream/')) return 'upstream'
  if (p.startsWith('src/theme/') || p.startsWith('src/upstream-ext/') || p === 'src/style.css' || p === 'tailwind.config.js') return 'theme'
  if (p.startsWith('scripts/') || p.startsWith('vite.config') || p.startsWith('eslint.config') || p.startsWith('postcss.config') || p === 'index.html' || p.endsWith('.d.ts')) return 'tooling'
  return 'kernel'
}

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walk(full, out)
    else if (SOURCE_EXT.test(name)) out.push(full)
  }
  return out
}

interface DepInfo {
  name: string
  version: string
  kind: 'runtime' | 'dev'
  allowedReason: string | null
  zones: Zone[]
  samples: string[]
  refs: number
}

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  scripts?: Record<string, string>
}

const files = [...walk(join(ROOT, 'src')), ...walk(join(ROOT, 'scripts'))]
for (const extra of EXTRA_ENTRIES) {
  const full = join(ROOT, extra)
  if (existsSync(full)) files.push(full)
}

const contents = files.map(file => ({ file, text: readFileSync(file, 'utf8') }))

/** 真·导入形式：静态 import/export、动态 import()、require()、CSS @import */
function importRegexes(name: string): RegExp[] {
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const sub = `(?![a-zA-Z0-9._-])`
  return [
    new RegExp(`from\\s+['\"]${n}(/[^'\"]*)?['\"]`, 'g'),
    new RegExp(`import\\s+['\"]${n}(/[^'\"]*)?['\"]`, 'g'),
    new RegExp(`import\\(\\s*['\"]${n}(/[^'\"]*)?['\"]`, 'g'),
    new RegExp(`require\\(\\s*['\"]${n}(/[^'\"]*)?['\"]`, 'g'),
    new RegExp(`@import\\s+(?:url\\()?['\"]?${n}${sub}`, 'g'),
    // 路径式引用：join('node_modules', '<包名>', ...) 或 'node_modules/<包名>/...'
    new RegExp(`node_modules['\"]\\s*,\\s*['\"]${n}['\"]`, 'g'),
    new RegExp(`node_modules/${n}(/|['\"])`, 'g'),
  ]
}

/** 配置文件里按名字引用（如 postcss 的 plugins、eslint 的配置项）也算使用 */
const CONFIG_FILES = new Set(['vite.config.ts', 'tailwind.config.js', 'postcss.config.js', 'eslint.config.js', 'package.json'])

/** package.json scripts 里以命令行方式调用（如 eslint / vue-tsc）也算使用 */
function usedByScripts(name: string, scripts: Record<string, string>): boolean {
  const text = Object.values(scripts).join('\n')
  const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[\\s&|;])${n}(\\s|$)`).test(text)
}

function inspect(name: string, version: string, kind: 'runtime' | 'dev'): DepInfo {
  const patterns = importRegexes(name)
  const quoted = new RegExp(`['\"]${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(/[^'\"]*)?['\"]`, 'g')
  const zones = new Set<Zone>()
  const samples: string[] = []
  let refs = 0
  for (const { file, text } of contents) {
    const rel = relative(ROOT, file).split(sep).join('/')
    const isConfig = CONFIG_FILES.has(rel)
    let hits = 0
    for (const re of patterns) hits += (text.match(re) ?? []).length
    if (isConfig && hits === 0) hits += (text.match(quoted) ?? []).length
    if (hits === 0) continue
    refs += hits
    zones.add(zoneOf(rel))
    if (samples.length < 3) samples.push(rel)
  }
  if (refs === 0 && usedByScripts(name, pkg.scripts ?? {})) {
    refs = 1
    zones.add('tooling')
    samples.push('package.json scripts')
  }
  return {
    name,
    version,
    kind,
    allowedReason: isAllowed(name),
    zones: [...zones],
    samples,
    refs,
  }
}

const deps: DepInfo[] = [
  ...Object.entries(pkg.dependencies ?? {}).map(([n, v]) => inspect(n, v, 'runtime')),
  ...Object.entries(pkg.devDependencies ?? {}).map(([n, v]) => inspect(n, v, 'dev')),
]

const unused = deps.filter(d => d.refs === 0 && !d.allowedReason)
const allowedUnused = deps.filter(d => d.refs === 0 && d.allowedReason)
const used = deps.filter(d => d.refs > 0)

const line = (s: string) => console.log(s)
line(`依赖质量检查：共 ${deps.length} 个（运行时 ${deps.filter(d => d.kind === 'runtime').length} / 开发 ${deps.filter(d => d.kind === 'dev').length}）`)
line(`  ✔ 有使用痕迹 ${used.length}`)
line(`  ✔ 白名单内（必需但非导入） ${allowedUnused.length}`)
line(`  ${unused.length ? '✘' : '✔'} 空置依赖 ${unused.length}`)

if (allowedUnused.length) {
  line('白名单说明：')
  for (const d of allowedUnused) line(`  · ${d.name} —— ${d.allowedReason}`)
  line('')
}

if (process.argv.includes('--markdown')) {
  const zoneLabel: Record<Zone, string> = { upstream: '上游', theme: '主题', kernel: '内核', tooling: '工具链' }
  line('| 依赖 | 版本 | 类型 | 使用层 | 使用示例 | 备注 |')
  line('| --- | --- | --- | --- | --- | --- |')
  for (const d of [...deps].sort((a, b) => a.name.localeCompare(b.name))) {
    const zone = d.zones.map(z => zoneLabel[z]).join(' + ') || '—'
    const sample = d.samples.length ? d.samples.map(s => `\`${s}\``).join('<br>') : '—'
    const note = d.allowedReason ?? (d.refs > 0 ? `${d.refs} 处引用` : '未使用')
    line(`| \`${d.name}\` | ${d.version} | ${d.kind === 'runtime' ? '运行时' : '开发'} | ${zone} | ${sample} | ${note} |`)
  }
  line('')
}

if (unused.length) {
  line('✘ 发现空置依赖（既没有使用痕迹，也不在白名单里）：')
  for (const d of unused) line(`  · ${d.name}@${d.version}（${d.kind === 'runtime' ? '运行时' : '开发'}）`)
  line('')
  line('处理方式：确认确实不需要 → `bun remove <包名>`；确属必需但非导入 → 在 scripts/check-deps.ts 的 ALLOW 里登记理由。')
  process.exit(1)
}

line('✔ 依赖清单干净：没有空置依赖。')
