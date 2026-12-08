import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * 构建版本号（上游版本 + 日期，与 geekMus/MarkPic 的 CalVer 思路一致）
 * =====================================================================
 * 版本形如 `<上游版本>-<日期>`，例如：
 *
 *   0.2.28-2026.12.08        基于上游 v0.2.28，2026.12.08 发布
 *   0.2.28-2026.12.08.1      同一天第二次发布
 *   0.2.28-2026.12.08+dev    开发构建（没打 tag 时自动生成）
 *
 * 为什么带上游版本：使用者能一眼看出这一版基于哪个 sub2api 上游，
 * 从而决定「要某个上游版本的最新修复」还是「要最新上游的最新提交」。
 * 纯日期做不到这一点。
 *
 * 解析顺序（优先级从高到低）：
 *   1. 显式版本（APP_VERSION 环境变量 / --version 参数）
 *   2. 仓库根目录的 VERSION 文件 —— 发布源码包里带着它，
 *      别人解压后直接 `bun run build`，版本号不会退回 dev
 *   3. 最近的发布 tag
 *   4. 上游版本 + 今天 + dev（开发构建兜底）
 * 发布 tag 形如 v0.2.28-2026.12.08 / v0.2.28-2026.12.08.1。
 */

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** 上游版本段：0.2.28 / v0.2.28 / 0.2.28.1 */
const UPSTREAM_RE = /^v?(\d+\.\d+\.\d+(?:\.\d+)?)$/u
/** 日期段：2026.12.08 / 2026.12.08.1 */
const DATE_RE = /^(\d{4})\.(\d{2})\.(\d{2})(?:\.(\d+))?$/u
/** 完整版本：<上游版本>-<日期>[.N][+dev] */
const VERSION_RE = /^v?(\d+\.\d+\.\d+(?:\.\d+)?)-(\d{4})\.(\d{2})\.(\d{2})(?:\.(\d+))?(?:\+dev)?$/u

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

/** 日期段是否为真实存在的日期。 */
export function isRealDate(value: string): boolean {
  const match = DATE_RE.exec(String(value))
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** 读取 upstream.lock.json 的上游版本号，去掉前导 v。 */
export function upstreamVersion(): string {
  try {
    const lock = JSON.parse(readFileSync(join(ROOT, 'upstream.lock.json'), 'utf8')) as { version?: string }
    const match = UPSTREAM_RE.exec(String(lock.version ?? '').trim())
    if (match) return match[1]
  } catch {
    // 读不到就退回占位，构建不因为版本号中断
  }
  return '0.0.0'
}

/** 拆解版本号；非法返回 null。 */
export function parseVersion(value: string): { upstream: string; date: string; dev: boolean } | null {
  const text = String(value).trim()
  const dev = text.endsWith('+dev')
  const match = VERSION_RE.exec(text)
  if (!match) return null
  const date = match[2] + '.' + match[3] + '.' + match[4] + (match[5] ? '.' + match[5] : '')
  if (!isRealDate(match[2] + '.' + match[3] + '.' + match[4])) return null
  return { upstream: match[1], date, dev }
}

function describeTag(): string {
  const text = gitOrNull(['describe', '--tags', '--abbrev=0'])
  return text ? text.trim() : ''
}

/**
 * 构建号：显式 --version / APP_VERSION > 最近的发布 tag > 上游版本 + 今天 + dev。
 *
 * 显式版本必须符合 `<上游版本>-<日期>`；只给日期（如 2026.12.04）会被拒绝，
 * 避免有人绕开规则写出无法追溯上游的版本号。
 */
export function resolveBuildVersion(explicit = ''): string {
  if (explicit) {
    const value = String(explicit).trim().replace(/^v/u, '')
    if (!parseVersion(value)) {
      throw new Error(
        '版本号「' + explicit + '」不符合「上游版本-日期」形式（例如 0.2.28-2026.12.08 或 0.2.28-2026.12.08+dev）'
      )
    }
    return value
  }

  // 源码包自带的 VERSION 文件：没有 git 历史也能确定版本
  const fromFile = readVersionFile()
  if (fromFile) return fromFile

  const described = describeTag()
  const tagVersion = described.replace(/^v/u, '')
  if (parseVersion(tagVersion)) return tagVersion
  return upstreamVersion() + '-' + today() + '+dev'
}

/** 读取仓库根目录的 VERSION 文件（发布源码包会带上它）；不合法或不存在返回 null。 */
export function readVersionFile(): string | null {
  try {
    const raw = readFileSync(join(ROOT, 'VERSION'), 'utf8').trim().replace(/^v/u, '')
    return parseVersion(raw) ? raw : null
  } catch {
    return null
  }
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

