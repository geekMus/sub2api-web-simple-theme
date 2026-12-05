#!/usr/bin/env bun
/**
 * scripts/check-kernel-drift.ts —— 内核区漂移检查
 * ================================================
 *
 * 对比本仓库内核区：
 *   src/{api,types,stores,i18n,utils,composables,constants}
 * 与本地向上游仓库：
 *   .devstack/upstream/frontend/src 下的同名目录
 *
 * 输出三类：
 *   1. 我们改过的文件（内容不同）
 *   2. 上游有、我们没有的文件
 *   3. 我们有、上游没有的文件
 *
 * 补丁登记：docs/KERNEL-PATCHES.md
 *   - 表格行：| 文件 | 改动摘要 | 原因 |
 *   - 或标题：### 文件，后跟 "- **改动摘要**：..." / "- **原因**：..."
 *   未登记的「我们改过的文件」会让脚本 exit 1。
 *
 * 用法：
 *   bun scripts/check-kernel-drift.ts
 *   bun scripts/check-kernel-drift.ts --json
 *   bun scripts/check-kernel-drift.ts --source .devstack/upstream
 *
 * 零依赖，Bun 直接跑 TS。
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PATHS } from './devstack/paths.ts'
import { ensureUpstream } from './devstack/upstream.ts'

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(SCRIPT_DIR, '..')
const KERNEL_ROOT = join(ROOT, 'src')
const KERNEL_DIRS = ['api', 'types', 'stores', 'i18n', 'utils', 'composables', 'constants']
/** 与目录同级、但 agents/structure.md 也算内核区的单文件 */
const KERNEL_FILES = ['style.css']

/** 命令行选项 */
interface Options {
  json: boolean
  source: string | null
  help: boolean
}

/** docs/KERNEL-PATCHES.md 里登记的一条补丁 */
interface KernelPatch {
  file: string
  summary: string
  reason: string
}

/** 补丁登记文档的读取结果 */
interface PatchInfo {
  exists: boolean
  patches: KernelPatch[]
}

/** upstream.lock.json 的最小形状 */
interface UpstreamLock {
  repo?: string
  ref?: string
  version?: string
  versionBase?: string
  commitsAhead?: number
  commitDate?: string
  commitSubject?: string
  syncedAt?: string
  fileCount?: number
}

/**
 * 定位上游源码快照：默认用项目内的 `.devstack/upstream`（由 `bun check:kernel` 按需拉取），
 * 不再依赖开发者电脑上预先存在的同级目录。可用 `--source <dir>` 显式覆盖。
 */
function resolveUpstream(root: string, explicit: string | null): string | null {
  if (explicit) {
    const dir = resolve(root, explicit)
    if (!existsSync(join(dir, 'frontend', 'src', 'main.ts'))) {
      fail('指定的上游目录不是有效的 sub2api 源码快照：' + dir)
    }
    return dir
  }
  // 默认位置走 PATHS，与 sync-upstream 行为一致
  if (existsSync(join(PATHS.upstream, 'frontend', 'src', 'main.ts'))) return PATHS.upstream
  return null
}
const PATCH_DOC = join(ROOT, 'docs', 'KERNEL-PATCHES.md')

function fail(message: string, code = 2): never {
  console.error('✗ ' + message)
  process.exit(code)
}

function printHelp(): void {
  console.log(
    [
      '用法：',
      '  bun scripts/check-kernel-drift.ts [选项]',
      '',
      '选项：',
      '  --json            输出机器可读 JSON',
      '  --source <dir>    已解好的上游源码目录（默认 .devstack/upstream，缺失时先拉取）',
      '  -h, --help        显示本帮助',
      '',
      '对比范围：src/{' + KERNEL_DIRS.join(',') + '} + src/{' + KERNEL_FILES.join(',') + '} ↔ <source>/frontend/src',
      '补丁登记：docs/KERNEL-PATCHES.md（未登记的改动会让脚本 exit 1）',
    ].join('\n'),
  )
}

function parseArgs(argv: string[]): Options {
  const opts: Options = { json: false, source: null, help: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--json') {
      opts.json = true
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true
    } else if (arg === '--source') {
      opts.source = argv[i + 1] ?? null
      i += 1
      if (!opts.source) fail('--source 需要一个目录参数')
    } else if (arg.startsWith('--source=')) {
      opts.source = arg.slice('--source='.length)
      if (!opts.source) fail('--source 需要一个目录参数')
    } else {
      fail('未知参数：' + arg)
    }
  }
  return opts
}

function normalizeText(buffer: Buffer): string {
  let text = buffer.toString('utf8')
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

function listFiles(dir: string): string[] {
  const files: string[] = []
  if (!existsSync(dir)) return files
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue
      const full = join(current, entry.name)
      if (entry.isDirectory()) {
        walk(full)
      } else if (entry.isFile()) {
        if (/\.(spec|test)\.ts$/.test(entry.name)) continue
        files.push(relative(dir, full).split(sep).join('/'))
      }
    }
  }
  walk(dir)
  return files.sort()
}

function isKernelFile(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, '/')
  if ((KERNEL_FILES as readonly string[]).includes(normalized)) return true
  return KERNEL_DIRS.some((dir) => normalized.startsWith(dir + '/')) && /\.[A-Za-z0-9]+$/.test(normalized)
}

function parsePatches(markdown: string): KernelPatch[] {
  const patches = new Map<string, KernelPatch>()
  const lines = markdown.split(/\r?\n/)
  let current: KernelPatch | null = null
  const quotedPath = /^\x60([^\x60]+)\x60$/

  const commitCurrent = (): void => {
    if (current && current.file) patches.set(current.file, current)
    current = null
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()

    const heading = line.match(/^###\s+(.*)$/)
    if (heading) {
      commitCurrent()
      const quoted = heading[1].match(quotedPath)
      if (quoted && isKernelFile(quoted[1])) {
        current = { file: quoted[1], summary: '', reason: '' }
      }
      continue
    }

    if (current) {
      const change = line.match(/^[-*]\s*\*\*(?:改动摘要|改动)\*\*[：:]\s*(.*)$/)
      if (change) {
        current.summary = change[1].trim()
        continue
      }
      const reason = line.match(/^[-*]\s*\*\*原因\*\*[：:]\s*(.*)$/)
      if (reason) {
        current.reason = reason[1].trim()
        continue
      }
      if (line.startsWith('|')) {
        commitCurrent()
      }
    }

    if (!line.startsWith('|')) continue
    const cells = line
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim())
    if (cells.length === 0) continue

    let index = 0
    if (/^\d+$/.test(cells[0])) index = 1
    const fileCell = cells[index]
    if (!fileCell) continue
    const match = fileCell.match(quotedPath)
    if (!match || !isKernelFile(match[1])) continue
    const file = match[1]
    patches.set(file, {
      file,
      summary: (cells[index + 1] || '').trim(),
      reason: (cells[index + 2] || '').trim(),
    })
  }
  commitCurrent()
  return [...patches.values()].sort((a, b) => a.file.localeCompare(b.file))
}

function readPatches(): PatchInfo {
  if (!existsSync(PATCH_DOC)) {
    return { exists: false, patches: [] }
  }
  return { exists: true, patches: parsePatches(readFileSync(PATCH_DOC, 'utf8')) }
}

function readTree(root: string): Map<string, Buffer> {
  const tree = new Map<string, Buffer>()
  for (const dir of KERNEL_DIRS) {
    const dirRoot = join(root, dir)
    for (const relPath of listFiles(dirRoot)) {
      tree.set(dir + '/' + relPath, readFileSync(join(dirRoot, relPath)))
    }
  }
  for (const file of KERNEL_FILES) {
    const full = join(root, file)
    if (existsSync(full)) tree.set(file, readFileSync(full))
  }
  return tree
}

function compare(ours: Map<string, Buffer>, upstream: Map<string, Buffer>) {
  const modified: string[] = []
  const upstreamOnly: string[] = []
  const oursOnly: string[] = []

  const allKeys = new Set<string>([...ours.keys(), ...upstream.keys()])
  for (const file of [...allKeys].sort()) {
    const oursExists = ours.has(file)
    const upstreamExists = upstream.has(file)
    if (oursExists && upstreamExists) {
      if (normalizeText(ours.get(file) as Buffer) !== normalizeText(upstream.get(file) as Buffer)) modified.push(file)
    } else if (upstreamExists) {
      upstreamOnly.push(file)
    } else {
      oursOnly.push(file)
    }
  }
  return { modified, upstreamOnly, oursOnly }
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    printHelp()
    return
  }

  let source = resolveUpstream(ROOT, opts.source)
  if (!source && !opts.source) {
    // 快照缺失就按 lock 拉一份（只下 frontend/src，约 14MB），不需要 git
    console.log('上游源码快照缺失，按 upstream.lock.json 拉取…')
    try {
      await ensureUpstream({})
    } catch (error) {
      fail('拉取上游源码失败：' + (error instanceof Error ? error.message : String(error)))
    }
    source = resolveUpstream(ROOT, null)
  }
  if (!source) {
    fail('找不到上游源码快照。运行 bun scripts/devstack/upstream.ts 拉取，或用 --source <dir> 指定已解好的源码目录。')
  }
  const upstreamRoot = join(source, 'frontend', 'src')
  if (!existsSync(upstreamRoot)) fail('找不到上游源码目录：' + upstreamRoot)

  const ours = readTree(KERNEL_ROOT)
  const upstream = readTree(upstreamRoot)
  const { modified, upstreamOnly, oursOnly } = compare(ours, upstream)

  const patchInfo = readPatches()
  const registered = new Map<string, KernelPatch>(patchInfo.patches.map((patch) => [patch.file, patch]))
  const modifiedSet = new Set<string>(modified)
  const unregistered = modified.filter((file) => !registered.has(file))
  const stalePatches = [...registered.keys()].filter((file) => !modifiedSet.has(file))

  // 过期登记同样失败：docs/KERNEL-PATCHES.md 承诺「未登记改动和过期登记都会失败」。
  const ok = unregistered.length === 0 && stalePatches.length === 0
  const exitCode = ok ? 0 : 1

  const result = {
    tool: 'check-kernel-drift',
    ok,
    exitCode,
    generatedAt: new Date().toISOString(),
    upstream: relative(ROOT, upstreamRoot).split(sep).join('/'),
    kernelDirs: KERNEL_DIRS,
    kernelFiles: KERNEL_FILES,
    patchDoc: relative(ROOT, PATCH_DOC).split(sep).join('/'),
    patchDocExists: patchInfo.exists,
    patches: patchInfo.patches,
    modified: modified.map((file) => ({ file, registered: registered.has(file) })),
    upstreamOnly,
    oursOnly,
    unregistered,
    stalePatches,
    summary: {
      modified: modified.length,
      upstreamOnly: upstreamOnly.length,
      oursOnly: oursOnly.length,
      patches: patchInfo.patches.length,
      unregistered: unregistered.length,
      stale: stalePatches.length,
    },
  }

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2))
    process.exitCode = exitCode
    return
  }

  let lock: UpstreamLock | null = null
  try {
    lock = JSON.parse(readFileSync(join(ROOT, 'upstream.lock.json'), 'utf8')) as UpstreamLock
  } catch {
    lock = null
  }
  if (lock && lock.version) console.log('上游版本：' + lock.version + (lock.commitDate ? '（' + lock.commitDate.slice(0, 10) + '）' : ''))
  console.log('内核漂移检查：src/{' + KERNEL_DIRS.join(',') + '} + src/{' + KERNEL_FILES.join(',') + '} ↔ ' + result.upstream)
  console.log('补丁登记：' + result.patchDoc + (patchInfo.exists ? '（' + patchInfo.patches.length + ' 条）' : '（文件不存在）'))

  console.log('\n我们改过的文件（' + modified.length + '）：')
  if (modified.length === 0) {
    console.log('  （无）')
  } else {
    for (const file of modified) {
      const patch = registered.get(file)
      const tag = patch ? '已登记：' + (patch.summary || '无摘要') : '未登记 ← 需补充 docs/KERNEL-PATCHES.md'
      console.log('  ~ ' + file + '  [' + tag + ']')
    }
  }

  console.log('\n上游有、我们没有的文件（' + upstreamOnly.length + '）：')
  if (upstreamOnly.length === 0) {
    console.log('  （无）')
  } else {
    for (const file of upstreamOnly) console.log('  + ' + file)
  }

  console.log('\n我们有、上游没有的文件（' + oursOnly.length + '）：')
  if (oursOnly.length === 0) {
    console.log('  （无）')
  } else {
    for (const file of oursOnly) console.log('  - ' + file)
  }

  if (stalePatches.length > 0) {
    console.log('\n已登记但当前与上游一致的文件（' + stalePatches.length + '）：')
    for (const file of stalePatches) console.log('  ? ' + file)
  }

  console.log('')
  if (ok) {
    console.log('✓ 没有未登记的内核漂移，也没有过期登记（exit 0）')
  } else {
    if (unregistered.length > 0) console.log('✗ 有 ' + unregistered.length + ' 个改动未登记：' + unregistered.join(', '))
    if (stalePatches.length > 0) {
      console.log('✗ 有 ' + stalePatches.length + ' 条过期登记（文件已与上游一致，请从 docs/KERNEL-PATCHES.md 删除）：' + stalePatches.join(', '))
    }
    console.log('（exit 1）')
  }
  process.exitCode = exitCode
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : String(error))
})
