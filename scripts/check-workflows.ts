#!/usr/bin/env node
/**
 * scripts/check-workflows.ts —— 工作流 action 版本守卫
 * ==================================================
 *
 * 背景：GitHub 会周期性弃用 Node 运行时（Node 20 → 24）。用了旧版 action 的
 * 工作流会输出「Node.js 20 is deprecated」警告，属于必须修的缺陷，见 docs/CI-ACTIONS.md。
 *
 * 这个脚本做两件事，全部离线、不联网：
 *   1. 扫 .github/workflows/**.yml，找出所有 uses: 引用的 action 与版本；
 *   2. 对照下面的白名单，报出「低于最低可用版本」或「未登记」的引用。
 *
 * 用法：
 *   bun scripts/check-workflows.ts          # 检查，有违规退出码 1
 *   bun scripts/check-workflows.ts --list   # 只列出当前使用的 action 版本
 *
 * 升级某个 action 时：先按 docs/CI-ACTIONS.md 第 2 节核对它声明的运行时，
 * 再更新这里的 MIN_VERSION，并把「为什么升」记进文档的历史问题表。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import mri from 'mri'

const ROOT = process.cwd()
const WORKFLOW_DIR = join(ROOT, '.github', 'workflows')

/**
 * 允许使用的最低主版本号。
 * 键是不带版本的动作名，值是「当前允许的最低主版本」。
 * 只登记有弃用风险的 action；第三方 action（如 oven-sh/setup-bun）也一并登记，
 * 避免它们将来迁移运行时后我们被动挨告警。
 */
const MIN_VERSION: Record<string, number> = {
  'actions/checkout': 7,
  'actions/setup-node': 7,
  'actions/upload-artifact': 7,
  'actions/download-artifact': 8,
  'actions/upload-pages-artifact': 5,
  'actions/deploy-pages': 5,
  'actions/configure-pages': 6,
  'oven-sh/setup-bun': 2,
}

/** 解析 owner/repo@ref */
function splitUses(raw: string): { action: string; ref: string } | null {
  const value = raw.trim().replace(/^['"]|['"]$/g, '')
  if (!value || value.startsWith('./') || value.startsWith('docker://')) return null
  const at = value.lastIndexOf('@')
  if (at <= 0) return null
  return { action: value.slice(0, at), ref: value.slice(at + 1) }
}

/** 从 ref 里取出主版本号；v5 / v5.0.1 / 5 都能解析，sha 无法解析 */
function majorOf(ref: string): number | null {
  const match = /^v?(\d+)/.exec(ref)
  return match ? Number(match[1]) : null
}

interface Finding {
  file: string
  line: number
  action: string
  ref: string
  problem: string
}

function main(): void {
  const args = mri(process.argv.slice(2), { boolean: ['list'] })
  let files: string[]
  try {
    files = readdirSync(WORKFLOW_DIR).filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'))
  } catch {
    console.error('找不到 .github/workflows 目录，请在仓库根目录运行。')
    process.exitCode = 1
    return
  }

  const findings: Finding[] = []
  const seen = new Map<string, Set<string>>()

  for (const name of files) {
    const file = join(WORKFLOW_DIR, name)
    const lines = readFileSync(file, 'utf8').split('\n')
    lines.forEach((line, index) => {
      const match = /^\s*(?:-\s*)?uses:\s*(.+?)\s*(?:#.*)?$/.exec(line)
      if (!match) return
      const parsed = splitUses(match[1])
      if (!parsed) return

      const { action, ref } = parsed
      if (!seen.has(action)) seen.set(action, new Set())
      seen.get(action)!.add(ref)

      const minimum = MIN_VERSION[action]
      if (minimum === undefined) {
        findings.push({ file: name, line: index + 1, action, ref, problem: '未在 docs/CI-ACTIONS.md 的白名单登记' })
        return
      }

      const major = majorOf(ref)
      if (major === null) {
        // 用 commit SHA 钉版本是合法做法（更安全），无法判断主版本，跳过
        return
      }
      if (major < minimum) {
        findings.push({
          file: name,
          line: index + 1,
          action,
          ref,
          problem: `版本过低：当前 ${ref}，最低要求 v${minimum}`,
        })
      }
    })
  }

  if (args.list) {
    const rows = [...seen.entries()].sort(([a], [b]) => a.localeCompare(b))
    for (const [action, refs] of rows) {
      console.log(action + '  →  ' + [...refs].join(', '))
    }
    return
  }

  if (findings.length === 0) {
    const total = [...seen.values()].reduce((sum, refs) => sum + refs.size, 0)
    console.log(`✔ 工作流 action 版本检查通过：${files.length} 个文件、${total} 处引用，全部为可用版本。`)
    return
  }

  console.error('✘ 工作流里存在不可用的 action 版本：\n')
  for (const item of findings) {
    console.error(`  .github/workflows/${item.file}:${item.line}  ${item.action}@${item.ref}`)
    console.error(`      ${item.problem}`)
  }
  console.error('\n处理方式见 docs/CI-ACTIONS.md：先核对运行时，再升级版本并更新白名单。')
  process.exitCode = 1
}

main()
