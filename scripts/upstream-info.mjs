#!/usr/bin/env node
/**
 * scripts/upstream-info.mjs —— 查看当前基于哪个上游版本，以及有没有更新
 * ==================================================================
 *
 * 用法：
 *   node scripts/upstream-info.mjs
 *   pnpm upstream:info
 *
 * 输出：
 *   - upstream.lock.json 记录的仓库 / 版本 / 提交时间 / 同步时间；
 *   - 上游仓库里比当前更新的 tag（如果有）；
 *   - 升级提示。
 */

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const LOCK = join(ROOT, 'upstream.lock.json')

/** 上游仓库目录：默认 .devstack/upstream，可用 --source <dir> 覆盖 */
function resolveUpstreamDir() {
  const i = process.argv.indexOf('--source')
  if (i !== -1 && process.argv[i + 1]) return resolve(ROOT, process.argv[i + 1])
  return join(ROOT, '.devstack', 'upstream')
}
const UPSTREAM = resolveUpstreamDir()

function git(args, cwd) {
  return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim()
}

function readLock() {
  try {
    return JSON.parse(readFileSync(LOCK, 'utf8'))
  } catch {
    console.error('✗ 读不到 upstream.lock.json')
    process.exit(1)
  }
}

const lock = readLock()
console.log('')
console.log('  当前适配的上游版本')
console.log('')
console.log('  仓库        ' + lock.repo)
console.log('  版本        ' + (lock.version || '(未记录)'))
if (lock.versionBase) {
  console.log('  基于 tag    ' + lock.versionBase + ' + ' + (lock.commitsAhead ?? '?') + ' 个提交')
}
console.log('  提交        ' + (lock.ref || '').slice(0, 12) + (lock.commitDate ? '（' + lock.commitDate.slice(0, 10) + '）' : ''))
if (lock.commitSubject) console.log('  提交说明    ' + lock.commitSubject)
console.log('  同步时间    ' + (lock.syncedAt || '(未知)'))
console.log('  文件数      ' + (lock.fileCount ?? '?'))
console.log('')

if (!existsSync(join(UPSTREAM, '.git'))) {
  console.log('  提示：本地还没有上游仓库（.devstack/upstream），无法检查更新。')
  console.log('  运行 pnpm devstack install 会自动克隆。')
  console.log('')
  process.exit(0)
}

try {
  git(['fetch', '--tags', '--quiet', 'origin'], UPSTREAM)
  const tags = git(['tag', '--sort=-v:refname'], UPSTREAM).split(/\r?\n/).filter(Boolean)
  const latest = tags[0]
  const currentBase = lock.versionBase || ''
  console.log('  上游最新 tag  ' + (latest || '(无)'))
  if (latest && currentBase && latest !== currentBase) {
    const behind = git(['rev-list', '--count', lock.ref + '..' + latest], UPSTREAM)
    console.log('  → 有更新：' + latest + ' 比当前版本多 ' + behind + ' 个提交。')
    console.log('    升级：node scripts/sync-upstream.mjs --ref ' + latest)
  } else if (latest && currentBase === latest) {
    console.log('  → 已基于最新 tag（' + latest + '）。')
  } else {
    console.log('  → 当前版本未记录 base tag，请手动确认。')
  }
} catch (error) {
  console.log('  提示：检查更新失败（' + (error instanceof Error ? error.message : String(error)) + '）')
}
console.log('')
