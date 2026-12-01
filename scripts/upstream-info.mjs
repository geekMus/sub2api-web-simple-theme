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
 *   - 上游最新 release tag（有更新时给出升级命令）。
 *
 * 不 clone 仓库、也不需要 git：走 GitHub API（未认证 60 次/小时，手动命令完全够用），
 * API 不可用时退回 `git ls-remote`（0.6s，只在有 git 的机器上）。
 */

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { commitsBetween, latestReleaseTag } from './devstack/upstream.mjs'
import { PATHS } from './devstack/paths.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const LOCK = join(ROOT, 'upstream.lock.json')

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

// 本地快照状态：只读 .snapshot.json，不联网
const snapshotFile = join(PATHS.upstream, '.snapshot.json')
if (existsSync(snapshotFile)) {
  try {
    const meta = JSON.parse(readFileSync(snapshotFile, 'utf8'))
    const fresh = meta.ref === lock.ref
    console.log('  本地快照    ' + (meta.ref || '').slice(0, 12) + (fresh ? '（与 lock 一致）' : '（与 lock 不一致，需重拉）'))
    console.log('')
  } catch {
    /* 快照文件坏了：当作没有 */
  }
} else {
  console.log('  本地快照    未拉取（pnpm sync:upstream / pnpm check:kernel 会按需拉取）')
  console.log('')
}

try {
  const latest = await latestReleaseTag(lock.repo)
  console.log('  上游最新 tag  ' + (latest || '(查不到)'))
  const currentBase = lock.versionBase || ''
  if (latest && currentBase && latest !== currentBase) {
    // 从当前锁定的 commit 算，而不是从 base tag：这样「落后多少」和实际要 review 的量一致
    const behind = (await commitsBetween(lock.ref, latest, lock.repo)) ?? (await commitsBetween(currentBase, latest, lock.repo))
    console.log('  → 有更新：' + latest + ' 比当前 commit 多 ' + (behind ?? '?') + ' 个提交。')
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
