#!/usr/bin/env node
/**
 * scripts/check-boundaries.mjs —— 用户端 / 管理端边界守卫
 * =====================================================
 *
 * 扫描 `src/` 下所有 `.vue` / `.ts` 文件，解析其中的 import / export-from /
 * 动态 import() 路径（支持 `@/...` 别名与相对路径），解析成 `src/` 下的真实
 * 相对路径，然后按目录分区判定「用户端 / 管理端」两侧是否互相引用。
 *
 * 用法（在仓库根目录执行，不需要安装任何依赖，Node >= 20，ESM）：
 *
 *   node scripts/check-boundaries.mjs            # 默认模式：只把「新增越界」算失败
 *   node scripts/check-boundaries.mjs --strict   # 严格模式：白名单里的历史遗留也算失败
 *   node scripts/check-boundaries.mjs --json     # 机器可读输出（CI / 生成报告用）
 *   node scripts/check-boundaries.mjs --help     # 用法
 *
 * 退出码：
 *   0  没有（计入本次模式的）越界引用
 *   1  存在越界引用
 *   2  脚本自身错误（例如找不到 src/）
 *
 * 分区规则（与 docs/USER-ADMIN-ISOLATION-PLAN.md 第 4 节一致）：
 *
 *   用户端（user）：
 *     src/views/user/**
 *     src/views/auth/**
 *     src/views/public/**
 *     src/views/{HomeView,ModelPlazaView,KeyUsageView,NotFoundView,LegalDocumentView,CustomPageView}.vue
 *     src/components/user/**
 *     src/components/shell/**
 *     src/components/ui/user/**
 *
 *   管理端（admin）：
 *     src/views/admin/**
 *     src/components/admin/**
 *     src/components/layout/**
 *     src/features/prompt-audit/**
 *     src/features/channel-monitor-v2/**
 *     src/components/ui/admin/**
 *
 *   其余目录（common / api / stores / utils / composables / router ...）是中立的，
 *   不参与两侧判定；只有「user 引用 admin」与「admin 引用 user」两类算越界。
 *
 * 白名单：
 *   `WHITELIST` 里登记的是「已经存在、计划在后续阶段修掉」的越界引用。默认模式下
 *   它们只作为基线列出、不判失败；`--strict` 下同样算违规。修掉一条就从白名单里
 *   删掉一条 —— 白名单只减不增，新增条目必须在 PR 里说明原因。
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(SCRIPT_DIR, '..')
const SRC = join(ROOT, 'src')

// ---------------------------------------------------------------------------
// 分区定义
// ---------------------------------------------------------------------------

const USER_VIEW_ROOT_FILES = new Set([
  'HomeView.vue',
  'ModelPlazaView.vue',
  'KeyUsageView.vue',
  'NotFoundView.vue',
  'LegalDocumentView.vue',
  'CustomPageView.vue',
])

const USER_PREFIXES = [
  'src/views/user/',
  'src/views/auth/',
  'src/views/public/',
  'src/components/user/',
  'src/components/shell/',
  'src/components/ui/user/',
]

const ADMIN_PREFIXES = [
  'src/views/admin/',
  'src/components/admin/',
  'src/components/layout/',
  'src/features/prompt-audit/',
  'src/features/channel-monitor-v2/',
  'src/components/ui/admin/',
]

const SIDE_LABEL = { user: '用户端', admin: '管理端' }

/**
 * 判定一个 src 下相对路径属于哪一侧。
 * @param {string} relPosix 形如 "src/views/user/DashboardView.vue"
 * @returns {{ side: 'user'|'admin'|null, zone: string }}
 */
function classify(relPosix) {
  for (const prefix of USER_PREFIXES) {
    if (relPosix.startsWith(prefix)) return { side: 'user', zone: prefix }
  }
  if (relPosix.startsWith('src/views/')) {
    const rest = relPosix.slice('src/views/'.length)
    if (!rest.includes('/') && USER_VIEW_ROOT_FILES.has(rest)) {
      return { side: 'user', zone: 'src/views/{根级用户页面}.vue' }
    }
  }
  for (const prefix of ADMIN_PREFIXES) {
    if (relPosix.startsWith(prefix)) return { side: 'admin', zone: prefix }
  }
  return { side: null, zone: '(中立)' }
}

// ---------------------------------------------------------------------------
// 白名单：已知历史遗留，后续阶段修复。只减不增。
// ---------------------------------------------------------------------------

/**
 * @type {Array<{from: string, to: string, reason: string, stage: string}>}
 * from / to 是相对仓库根的正斜杠路径，支持 glob：`*` 匹配单段内任意字符，
 * `**` 匹配任意层级。条目必须写清原因与「哪个阶段会修」。
 */
const WHITELIST = [
  // ── 用户端 → 管理端 ────────────────────────────────────────────────
  {
    from: 'src/views/auth/*.vue',
    to: 'src/components/layout/index.ts',
    stage: '阶段 1',
    reason:
      'AuthLayout 是登录/注册页的用户端外壳（内部就是 UserShell），却放在管理端外壳目录 ' +
      'components/layout/；11 个 auth 视图经 barrel 引用它。修法：迁到 components/shell/AuthLayout.vue',
  },
  {
    from: 'src/views/ModelPlazaView.vue',
    to: 'src/components/layout/AppLayout.vue',
    stage: '阶段 3',
    reason:
      '模型广场 ?embedded=1 的「后台内嵌形态」直接套管理端 AppLayout；内嵌形态应改由管理端路由承载，' +
      '用户端页面不再持有管理端外壳',
  },
  {
    from: 'src/views/user/BatchImageGuideView.vue',
    to: 'src/components/layout/TablePageLayout.vue',
    stage: '阶段 3',
    reason:
      'TablePageLayout 是单组件双形态（variant="user"），方案第 6 节明确不推荐；' +
      '用户端需要自己的页面骨架（ui/user/StTablePage 之类）',
  },
  {
    from: 'src/views/user/ChannelStatusV2View.vue',
    to: 'src/features/channel-monitor-v2/*',
    stage: '阶段 1',
    reason:
      '该 feature 目录实际被用户端 ChannelStatusV2View（6 处）与管理端 ChannelMonitorView（1 处）共用，' +
      '目录归属划错；应把共享可视化组件与 monitorFormat 下沉到中立目录',
  },

  // ── 管理端 → 用户端 ────────────────────────────────────────────────
  {
    from: 'src/components/layout/AuthLayout.vue',
    to: 'src/components/shell/UserShell.vue',
    stage: '阶段 1',
    reason:
      'AuthLayout 本身就是用户端外壳，却放在管理端 layout 目录；与 auth 视图那条同一次修复' +
      '（整文件迁到 components/shell/）',
  },
  {
    from: 'src/components/admin/monitor/MonitorFormDialog.vue',
    to: 'src/components/user/monitor/ProviderIcon.vue',
    stage: '阶段 1',
    reason:
      'ProviderIcon 是无样式语义的图标映射，本应放在 components/icons（或 common），误放在 user/ 下',
  },
  {
    from: 'src/components/admin/user/UserEditModal.vue',
    to: 'src/components/user/UserAttributeForm.vue',
    stage: '阶段 3',
    reason: '「用户属性表单」被管理端编辑用户弹窗复用，实际是两端共用的表单，需要拆分或下沉',
  },
  {
    from: 'src/views/admin/UsersView.vue',
    to: 'src/components/user/*',
    stage: '阶段 3',
    reason:
      '管理端用户列表直接复用用户端的单元格/配置弹窗：UserConcurrencyCell、PlatformUsageBreakdown、' +
      'PlatformCostCell、UserPlatformQuotaCell、UserAttributesConfigModal',
  },
]

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------

/** @param {string} p */
const toPosix = (p) => p.split(sep).join('/')

/** @param {string} p */
function isFile(p) {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}

/**
 * 递归收集 src 下的 .vue / .ts 文件。
 * @param {string} dirAbs
 * @param {string[]} out
 */
function walk(dirAbs, out = []) {
  for (const entry of readdirSync(dirAbs, { withFileTypes: true })) {
    const abs = join(dirAbs, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      walk(abs, out)
    } else if (entry.isFile() && (entry.name.endsWith('.vue') || entry.name.endsWith('.ts'))) {
      out.push(abs)
    }
  }
  return out
}

/**
 * 从源码文本里提取 import 语句的目标字符串及其行号。
 * 覆盖：import ... from 'x' / export ... from 'x' / import 'x' / import('x')
 * @param {string} source
 * @returns {Array<{ spec: string, line: number }>}
 */
function extractImports(source) {
  /** @type {Array<{spec: string, line: number}>} */
  const found = []
  /** @param {number} index */
  const lineOf = (index) => {
    let line = 1
    for (let i = 0; i < index && i < source.length; i++) {
      if (source.charCodeAt(i) === 10) line++
    }
    return line
  }

  const patterns = [
    // import ... from 'x'  /  export ... from 'x'
    /\bfrom\s*['"]([^'"\n]+)['"]/g,
    // import 'x'
    /\bimport\s*['"]([^'"\n]+)['"]/g,
    // import('x')
    /\bimport\s*\(\s*['"]([^'"\n]+)['"]\s*\)/g,
  ]

  for (const pattern of patterns) {
    let match
    while ((match = pattern.exec(source)) !== null) {
      found.push({ spec: match[1].trim(), line: lineOf(match.index) })
    }
  }

  // 去重（同一行同一目标可能被多条正则命中）
  const seen = new Set()
  return found.filter((item) => {
    const key = item.line + '|' + item.spec
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/**
 * 把 import 说明符解析成 src 下的真实路径。
 * @param {string} fromAbsFile
 * @param {string} spec
 * @returns {{ rel: string, resolved: boolean } | null} 非 src 内模块返回 null
 */
function resolveSpec(fromAbsFile, spec) {
  const clean = spec.replace(/[?#].*$/, '')
  let base = null
  if (clean.startsWith('@/')) {
    base = join(SRC, clean.slice(2))
  } else if (clean.startsWith('.')) {
    base = resolve(dirname(fromAbsFile), clean)
  } else {
    return null // 裸包名（vue、axios ...）或 / 开头的绝对 URL
  }

  const candidates = [
    base,
    base + '.ts',
    base + '.vue',
    base + '.tsx',
    base + '.js',
    base + '.mjs',
    join(base, 'index.ts'),
    join(base, 'index.vue'),
    join(base, 'index.js'),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate) && isFile(candidate)) {
      const rel = toPosix(relative(ROOT, candidate))
      return { rel, resolved: true }
    }
  }
  // 解析不到实体文件时，仍然按字面路径做分区判定（例如指向 .css 或类型声明）
  const rel = toPosix(relative(ROOT, base))
  if (rel.startsWith('src/')) return { rel, resolved: false }
  return null
}

/**
 * glob -> RegExp（`*` 单段内任意字符，`**` 任意层级）。
 * @param {string} glob
 */
function globToRegExp(glob) {
  let out = '^'
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i]
    if (ch === '*') {
      if (glob[i + 1] === '*') {
        out += '.*'
        i++
      } else {
        out += '[^/]*'
      }
    } else if ('\\^$.|?+()[]{}'.includes(ch)) {
      out += '\\' + ch
    } else {
      out += ch
    }
  }
  return new RegExp(out + '$')
}

/** 预编译白名单匹配器 */
const whitelistMatchers = WHITELIST.map((entry) => ({
  entry,
  fromRe: globToRegExp(entry.from),
  toRe: globToRegExp(entry.to),
}))

/**
 * @param {string} fromRel
 * @param {string} toRel
 */
function matchWhitelist(fromRel, toRel) {
  for (const { entry, fromRe, toRe } of whitelistMatchers) {
    if (fromRe.test(fromRel) && toRe.test(toRel)) return entry
  }
  return null
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------

function main() {
  const argv = process.argv.slice(2)
  if (argv.includes('--help') || argv.includes('-h')) {
    printHelp()
    return 0
  }
  const strict = argv.includes('--strict')
  const asJson = argv.includes('--json')

  if (!existsSync(SRC)) {
    console.error('[check-boundaries] 找不到 src/ 目录：' + SRC)
    return 2
  }

  const files = walk(SRC)
  /** @type {Array<{from: string, line: number, spec: string, to: string, category: 'user->admin'|'admin->user', fromZone: string, toZone: string, whitelist: object|null}>} */
  const violations = []
  let importCount = 0

  for (const absFile of files) {
    const fromRel = toPosix(relative(ROOT, absFile))
    const fromSide = classify(fromRel)
    if (!fromSide.side) continue // 中立文件不会越界，跳过解析

    const source = readFileSync(absFile, 'utf8')
    for (const { spec, line } of extractImports(source)) {
      const resolved = resolveSpec(absFile, spec)
      if (!resolved) continue
      importCount++
      const toSide = classify(resolved.rel)
      if (!toSide.side || toSide.side === fromSide.side) continue

      const category = fromSide.side === 'user' ? 'user->admin' : 'admin->user'
      violations.push({
        from: fromRel,
        line,
        spec,
        to: resolved.rel,
        category,
        fromZone: fromSide.zone,
        toZone: toSide.zone,
        whitelist: matchWhitelist(fromRel, resolved.rel),
      })
    }
  }

  violations.sort(
    (a, b) => a.category.localeCompare(b.category) || a.from.localeCompare(b.from) || a.line - b.line,
  )

  const fresh = violations.filter((v) => !v.whitelist)
  const known = violations.filter((v) => v.whitelist)
  const failing = strict ? violations : fresh

  // 白名单条目已经不再命中 = 要么修掉了、要么目标改名了，两种都该清理这一行
  const matchedEntries = new Set(known.map((v) => v.whitelist))
  const staleWhitelist = WHITELIST.filter((entry) => !matchedEntries.has(entry))

  if (asJson) {
    console.log(
      JSON.stringify(
        {
          strict,
          scannedFiles: files.length,
          resolvedImports: importCount,
          summary: {
            total: violations.length,
            userToAdmin: violations.filter((v) => v.category === 'user->admin').length,
            adminToUser: violations.filter((v) => v.category === 'admin->user').length,
            fresh: fresh.length,
            whitelisted: known.length,
            failing: failing.length,
          },
          staleWhitelist: staleWhitelist.map((entry) => ({
            from: entry.from,
            to: entry.to,
            stage: entry.stage,
          })),
          violations: violations.map((v) => ({
            from: v.from,
            line: v.line,
            spec: v.spec,
            to: v.to,
            category: v.category,
            whitelisted: Boolean(v.whitelist),
            stage: v.whitelist?.stage ?? null,
            reason: v.whitelist?.reason ?? null,
          })),
        },
        null,
        2,
      ),
    )
  } else {
    printHuman({ strict, files, importCount, violations, fresh, known, failing, staleWhitelist })
  }

  return failing.length > 0 ? 1 : 0
}

function printHelp() {
  console.log(
    [
      '用户端 / 管理端边界守卫',
      '',
      '用法：',
      '  node scripts/check-boundaries.mjs            # 默认：只有「新增越界」算失败',
      '  node scripts/check-boundaries.mjs --strict   # 严格：白名单里的历史遗留也算失败',
      '  node scripts/check-boundaries.mjs --json     # 机器可读输出',
      '  node scripts/check-boundaries.mjs --help     # 本说明',
      '',
      '分区规则与白名单说明见脚本头部注释、AGENTS.md「用户端 / 管理端边界规则」',
      '以及 docs/BOUNDARIES-BASELINE.md。',
    ].join('\n'),
  )
}

function printHuman({ strict, files, importCount, violations, fresh, known, failing, staleWhitelist }) {
  const out = []
  const title = (text) => out.push('', text, '-'.repeat(Math.max(8, [...text].length)))
  const fmt = (v) => {
    const tail = v.whitelist ? '  [白名单 · ' + v.whitelist.stage + '：' + v.whitelist.reason + ']' : ''
    return '  ' + v.from + ':' + v.line + '  →  ' + v.to + '   (import "' + v.spec + '")' + tail
  }

  out.push('用户端 / 管理端边界检查' + (strict ? '（严格模式：白名单也计入）' : '（默认模式：白名单不计入）'))
  out.push('扫描 ' + files.length + ' 个 .vue/.ts 文件，解析 ' + importCount + ' 条 src 内 import。')

  const sections = [
    { key: 'user->admin', heading: '越界：用户端 → 管理端' },
    { key: 'admin->user', heading: '越界：管理端 → 用户端' },
  ]

  for (const { key, heading } of sections) {
    const rows = violations.filter((v) => v.category === key)
    if (!rows.length) continue
    title(heading + '（共 ' + rows.length + ' 条）')
    for (const row of rows) out.push(fmt(row))
  }

  title('结论')
  out.push('  越界合计      : ' + violations.length + ' 条')
  out.push('  其中用户→管理 : ' + violations.filter((v) => v.category === 'user->admin').length + ' 条')
  out.push('  其中管理→用户 : ' + violations.filter((v) => v.category === 'admin->user').length + ' 条')
  out.push('  白名单历史遗留: ' + known.length + ' 条（见上方 [白名单] 标注）')
  out.push('  本次判失败    : ' + failing.length + ' 条' + (strict ? '（严格模式）' : '（默认模式）'))

  if (staleWhitelist.length) {
    title('白名单过期（不再命中任何越界，请删除这些条目）')
    for (const entry of staleWhitelist) {
      out.push('  ' + entry.from + '  →  ' + entry.to + '   (' + entry.stage + ')')
    }
  }

  if (!violations.length) {
    out.push('', '✔ 没有发现用户端 / 管理端交叉 import。')
  } else if (!failing.length) {
    out.push(
      '',
      '✔ 默认模式通过：现有越界均已登记在白名单，未出现新增越界。',
      '  用 --strict 可查看完整基线（白名单也计入失败）。',
    )
  } else {
    out.push(
      '',
      '✘ 存在未登记的越界引用，请改为引用本侧组件，或在白名单中登记原因与修复阶段。',
      '  规则见 AGENTS.md「用户端 / 管理端边界规则」。',
    )
  }

  console.log(out.join('\n'))
}

let exitCode
try {
  exitCode = main()
} catch (error) {
  console.error('[check-boundaries] 运行失败：' + (error && error.stack ? error.stack : error))
  exitCode = 2
}
process.exitCode = exitCode
