#!/usr/bin/env node
/**
 * scripts/check-boundaries.mjs —— 四区边界守卫
 * =====================================================
 *
 * 扫描 `src/` 下所有 `.vue` / `.ts` 文件，解析其中的 import 语句路径
 * （支持 `import ... from 'x'`、`export ... from 'x'`、`import 'x'`、
 * `import('x')`，支持 `@/` 别名与相对路径），解析成 `src/` 下的真实
 * 相对路径，再按「四区模型」判定 import 方向是否合法。
 *
 * 用法（在仓库根目录执行，不需要安装任何依赖，Node >= 20，ESM）：
 *
 *   node scripts/check-boundaries.mjs            # 人类可读报告；有违规 exit 1
 *   node scripts/check-boundaries.mjs --json     # 机器可读输出（CI / 生成报告用）
 *   node scripts/check-boundaries.mjs --strict   # 兼容旧参数，等价于默认（四区模型没有白名单）
 *   node scripts/check-boundaries.mjs --help     # 用法
 *
 * 分区（详见 agents/structure.md「四区 + 组装区」）：
 *
 *   upstream = src/upstream/**                       上游 UI 区（脚本生成，禁止手改）
 *   theme    = src/theme/**                          主题区（我们自己的用户端）
 *   ext      = src/upstream-ext/**                   扩展区（可同时引用 upstream 与 theme）
 *   compose  = src/router/**、src/App.vue、src/main.ts 组装区（路由 / 应用根 / 入口，可引用所有区）
 *   kernel   = src/{api,types,stores,i18n,utils,composables,constants}/**
 *              以及 src/style.css                   内核区（必须保持中立）
 *
 * 违规方向（任一即失败）：
 *
 *   theme    -> upstream     主题区不得引用上游区
 *   upstream -> theme        上游区不得引用主题区
 *   kernel   -> upstream     内核必须中立
 *   kernel   -> theme        内核必须中立
 *
 * ext / compose 允许引用 upstream / theme / kernel，不算违规。
 *
 * 退出码：
 *   0  没有越界引用
 *   1  存在越界引用
 *   2  脚本自身错误（例如找不到 src/）
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(SCRIPT_DIR, '..')
const SRC = join(ROOT, 'src')

// ---------------------------------------------------------------------------
// 分区定义
// ---------------------------------------------------------------------------

/** 内核目录：src/<dir>/**（内核必须保持中立） */
const KERNEL_DIRS = ['api', 'types', 'stores', 'i18n', 'utils', 'composables', 'constants']

/** 内核根文件 */
const KERNEL_ROOT_FILES = new Set(['src/style.css'])

/** 组装区：路由表 + 应用根 + 入口，允许引用所有区 */
const COMPOSE_ROOT_FILES = new Set(['src/App.vue', 'src/main.ts'])

/** 区的中文名，用于报告 */
const ZONE_LABELS = {
  upstream: 'upstream（上游 UI 区）',
  theme: 'theme（主题区）',
  ext: 'upstream-ext（扩展区）',
  compose: 'compose（组装区）',
  kernel: 'kernel（内核区）',
}

/**
 * 判定一个 `src/` 下相对路径属于哪个区。
 * @param {string} relPosix 形如 "src/theme/views/HomeView.vue"
 * @returns {'upstream'|'theme'|'ext'|'compose'|'kernel'|null}
 */
function classify(relPosix) {
  if (relPosix === 'src/upstream' || relPosix.startsWith('src/upstream/')) return 'upstream'
  if (relPosix === 'src/theme' || relPosix.startsWith('src/theme/')) return 'theme'
  if (relPosix === 'src/upstream-ext' || relPosix.startsWith('src/upstream-ext/')) return 'ext'
  if (relPosix === 'src/router' || relPosix.startsWith('src/router/')) return 'compose'
  if (COMPOSE_ROOT_FILES.has(relPosix)) return 'compose'
  if (KERNEL_ROOT_FILES.has(relPosix)) return 'kernel'
  for (const dir of KERNEL_DIRS) {
    if (relPosix.startsWith('src/' + dir + '/')) return 'kernel'
  }
  return null
}

/**
 * 违规类型表：顺序即报告分组顺序。
 * @type {Array<{key: string, from: string, to: string, heading: string}>}
 */
const VIOLATION_TYPES = [
  {
    key: 'theme->upstream',
    from: 'theme',
    to: 'upstream',
    heading: '越界：theme → upstream（主题区引用上游区）',
  },
  {
    key: 'upstream->theme',
    from: 'upstream',
    to: 'theme',
    heading: '越界：upstream → theme（上游区引用主题区）',
  },
  {
    key: 'kernel->upstream',
    from: 'kernel',
    to: 'upstream',
    heading: '越界：kernel → upstream（内核区引用上游区）',
  },
  {
    key: 'kernel->theme',
    from: 'kernel',
    to: 'theme',
    heading: '越界：kernel → theme（内核区引用主题区）',
  },
]

const VIOLATION_TYPE_ORDER = new Map(VIOLATION_TYPES.map((type, index) => [type.key, index]))

/**
 * 判断 fromZone -> toZone 是否违规。
 * @param {string} fromZone
 * @param {string} toZone
 * @returns {string|null} 违规类型 key；合法则 null
 */
function violationType(fromZone, toZone) {
  if (fromZone === 'theme' && toZone === 'upstream') return 'theme->upstream'
  if (fromZone === 'upstream' && toZone === 'theme') return 'upstream->theme'
  if (fromZone === 'kernel' && toZone === 'upstream') return 'kernel->upstream'
  if (fromZone === 'kernel' && toZone === 'theme') return 'kernel->theme'
  // ext 引用 upstream / theme / kernel 均合法；其余方向也不在本守卫范围内。
  return null
}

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

  // 预先算好每行起点，避免每个 match 都从头遍历源码。
  const lineStarts = [0]
  for (let i = 0; i < source.length; i++) {
    if (source.charCodeAt(i) === 10) lineStarts.push(i + 1)
  }

  /** @param {number} index */
  const lineOf = (index) => {
    let lo = 0
    let hi = lineStarts.length - 1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (lineStarts[mid] <= index) lo = mid + 1
      else hi = mid - 1
    }
    return hi + 1
  }

  const patterns = [
    // import ... from 'x'  /  export ... from 'x'
    /\bfrom\s*['"]([^'"\n]+)['"]/g,
    // import 'x'（含 <style> 里的 @import 'x'）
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
    base + '.tsx',
    base + '.vue',
    base + '.js',
    base + '.mjs',
    base + '.cjs',
    base + '.css',
    base + '.json',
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
  if (rel === 'src' || rel.startsWith('src/')) return { rel, resolved: false }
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

  // --strict 是旧版白名单模式的遗留参数；四区模型没有白名单，保留它只为不打断旧命令。
  const knownFlags = new Set(['--json', '--strict', '--help', '-h'])
  const unknownFlags = argv.filter((arg) => !knownFlags.has(arg))
  if (unknownFlags.length) {
    console.error('[check-boundaries] 未知参数：' + unknownFlags.join(' '))
    printHelp()
    return 2
  }

  const asJson = argv.includes('--json')

  if (!existsSync(SRC)) {
    console.error('[check-boundaries] 找不到 src/ 目录：' + SRC)
    return 2
  }

  const files = walk(SRC)
  /** @type {Record<string, number>} */
  const zoneFiles = { upstream: 0, theme: 0, ext: 0, compose: 0, kernel: 0, unknown: 0 }
  /**
   * @type {Array<{type: string, from: string, line: number, spec: string, to: string, fromZone: string, toZone: string}>}
   */
  const violations = []
  let importCount = 0

  for (const absFile of files) {
    const fromRel = toPosix(relative(ROOT, absFile))
    const fromZone = classify(fromRel)
    zoneFiles[fromZone ?? 'unknown'] += 1
    if (!fromZone) continue // 未分区文件不参与四区判定

    const source = readFileSync(absFile, 'utf8')
    for (const { spec, line } of extractImports(source)) {
      const resolved = resolveSpec(absFile, spec)
      if (!resolved) continue
      importCount++
      const toZone = classify(resolved.rel)
      if (!toZone) continue
      const type = violationType(fromZone, toZone)
      if (!type) continue
      violations.push({
        type,
        from: fromRel,
        line,
        spec,
        to: resolved.rel,
        fromZone,
        toZone,
      })
    }
  }

  violations.sort(
    (a, b) =>
      (VIOLATION_TYPE_ORDER.get(a.type) ?? 99) - (VIOLATION_TYPE_ORDER.get(b.type) ?? 99) ||
      a.from.localeCompare(b.from) ||
      a.line - b.line,
  )

  const byType = new Map(VIOLATION_TYPES.map((type) => [type.key, 0]))
  for (const violation of violations) {
    byType.set(violation.type, (byType.get(violation.type) ?? 0) + 1)
  }

  if (asJson) {
    console.log(
      JSON.stringify(
        {
          tool: 'check-boundaries',
          zones: {
            upstream: 'src/upstream/**',
            theme: 'src/theme/**',
            ext: 'src/upstream-ext/**',
            compose: ['src/router/**', 'src/App.vue', 'src/main.ts'],
            kernel: KERNEL_DIRS.map((dir) => 'src/' + dir + '/**').concat(['src/style.css']),
          },
          scannedFiles: files.length,
          resolvedImports: importCount,
          zoneFiles,
          summary: {
            total: violations.length,
            themeToUpstream: byType.get('theme->upstream') ?? 0,
            upstreamToTheme: byType.get('upstream->theme') ?? 0,
            kernelToUpstream: byType.get('kernel->upstream') ?? 0,
            kernelToTheme: byType.get('kernel->theme') ?? 0,
          },
          violations,
        },
        null,
        2,
      ),
    )
  } else {
    printHuman({ files, importCount, zoneFiles, violations, byType })
  }

  return violations.length > 0 ? 1 : 0
}

// ---------------------------------------------------------------------------
// 输出
// ---------------------------------------------------------------------------

function printHelp() {
  console.log(
    [
      '四区边界守卫',
      '',
      '用法：',
      '  node scripts/check-boundaries.mjs            # 人类可读报告；有违规 exit 1',
      '  node scripts/check-boundaries.mjs --json     # 机器可读输出（CI / 生成报告用）',
      '  node scripts/check-boundaries.mjs --strict   # 兼容旧参数，等价于默认（四区模型没有白名单）',
      '  node scripts/check-boundaries.mjs --help     # 本说明',
      '',
      '分区：upstream / theme / upstream-ext / compose / kernel（详见 agents/structure.md）',
      '违规：theme→upstream、upstream→theme、kernel→upstream、kernel→theme；',
      'upstream-ext / compose 允许引用 upstream / theme / kernel，不算违规。',
    ].join('\n'),
  )
}

/**
 * @param {{files: string[], importCount: number, zoneFiles: Record<string, number>, violations: Array<any>, byType: Map<string, number>}} data
 */
function printHuman({ files, importCount, zoneFiles, violations, byType }) {
  const out = []
  const title = (text) => out.push('', text, '-'.repeat(Math.max(8, [...text].length)))
  const fmt = (v) => {
    return '  ' + v.from + ':' + v.line + '  →  ' + v.to + '   (import "' + v.spec + '")'
  }

  out.push('四区边界检查')
  out.push(
    '扫描 ' +
      files.length +
      ' 个 .vue/.ts 文件（upstream ' +
      zoneFiles.upstream +
      ' / theme ' +
      zoneFiles.theme +
      ' / upstream-ext ' +
      zoneFiles.ext +
      ' / compose ' +
      zoneFiles.compose +
      ' / kernel ' +
      zoneFiles.kernel +
      ' / 未分区 ' +
      zoneFiles.unknown +
      '），解析 ' +
      importCount +
      ' 条 src 内 import。',
  )

  let hasRows = false
  for (const type of VIOLATION_TYPES) {
    const rows = violations.filter((violation) => violation.type === type.key)
    if (!rows.length) continue
    hasRows = true
    title(type.heading + '（共 ' + rows.length + ' 条）')
    for (const row of rows) out.push(fmt(row))
  }

  title('统计')
  out.push('  违规合计         : ' + violations.length + ' 条')
  for (const type of VIOLATION_TYPES) {
    const count = byType.get(type.key) ?? 0
    out.push('  ' + (type.key + '             ').slice(0, 17) + ': ' + count + ' 条')
  }

  if (!violations.length) {
    out.push('', '✔ 四区边界干净：没有发现越界 import。')
  } else {
    out.push(
      '',
      '✘ 存在越界引用，请按四区规则调整 import 方向；规则见 agents/structure.md。',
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
