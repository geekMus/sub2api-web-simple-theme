import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * 构建版本号（CalVer，与 geekMus/MarkPic 同一套规则）
 * ================================================
 * 发布版本：YYYY.MM.DD 或同一天的 YYYY.MM.DD.N（N=1、2……）
 * 开发构建：YYYY.MM.DD+dev（没打日期 tag 时自动生成，+ 后只是给人看的标记）
 *
 * 解析顺序：显式版本（APP_VERSION / --version）> 最近日期 tag > 今天+dev。
 * 发布日期 tag 形如 v2026.12.04 / v2026.12.04.1。
 */

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const BUILD_RE = /^(\d{4})\.(\d{2})\.(\d{2})(?:\.(\d+))?(?:\+dev)?$/u

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function gitOrNull(args: string[]): string {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}

/** 本地日期，与「今天」在用户机器上的感觉一致。 */
export function today(): string {
  const now = new Date()
  return now.getFullYear() + '.' + pad(now.getMonth() + 1) + '.' + pad(now.getDate())
}

export function isRealDate(value: string): boolean {
  const match = BUILD_RE.exec(String(value))
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function describeTag(): string {
  const text = gitOrNull(['describe', '--tags', '--abbrev=0'])
  return text ? text.trim() : ''
}

/** 构建号：显式 --version / APP_VERSION > 最近的日期 tag > 今天+dev。 */
export function resolveBuildVersion(explicit = ''): string {
  if (explicit) {
    const value = String(explicit).trim()
    if (!BUILD_RE.test(value) || !isRealDate(value)) {
      throw new Error('版本号「' + explicit + '」不是日期形式（例如 2026.12.04 或 2026.12.04+dev）')
    }
    return value
  }

  const described = describeTag()
  const match = /^v?(\d{4}\.\d{2}\.\d{2}(?:\.\d+)?)$/u.exec(described)
  if (match && isRealDate(match[1])) return match[1]
  return today() + '+dev'
}

/** 构建提交号；没有 git 信息时返回 dev。 */
export function resolveCommit(): string {
  const text = gitOrNull(['rev-parse', '--short', 'HEAD'])
  return text ? text.trim() : 'dev'
}

export function resolveBranch(): string {
  const text = gitOrNull(['rev-parse', '--abbrev-ref', 'HEAD'])
  return text ? text.trim() : 'dev'
}
