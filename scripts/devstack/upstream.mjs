/**
 * scripts/devstack/upstream.mjs —— 上游 sub2api 仓库的自动获取
 * ============================================================
 *
 * 上游仓库放到 `.devstack/upstream/`，按项目根目录 `upstream.lock.json` 里的
 * repo / ref 检出。开发者电脑上不需要预先克隆任何仓库。
 *
 * 只用 git 命令行（git 是 Node 生态的常见前置，且 Windows/macOS/Linux 都有），
 * 不引入 simple-git 之类的依赖。
 */

import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { PATHS } from './paths.mjs'
import { gitUrls } from './mirrors.mjs'
import { abortDownloads, capture, ensureDir, isAborted, log, readJson, run } from './util.mjs'

/** 读取 lock：{ repo, ref } */
export function readLock() {
  const lock = readJson(PATHS.lockFile)
  if (!lock || !lock.repo || !lock.ref) {
    throw new Error('upstream.lock.json 缺少 repo / ref 字段')
  }
  return lock
}

async function git(args, cwd) {
  return capture('git', ['-C', cwd, ...args])
}

/** 仓库是否已是一个可用的 git 工作区 */
function isRepoReady() {
  return existsSync(join(PATHS.upstream, '.git'))
}

/**
 * 确保上游仓库存在并检出到 lock 指定的 commit。
 * @returns {Promise<string>} 上游仓库路径
 */
export async function ensureUpstream({ force = false } = {}) {
  const lock = readLock()

  if (!isRepoReady()) {
    log.step('克隆上游仓库 → ' + PATHS.upstream)
    ensureDir(PATHS.upstream)
    // 直连失败就换 GitHub 加速前缀再试；全部失败才报错。
    const candidates = gitUrls(lock.repo)
    let code = 1
    for (let i = 0; i < candidates.length; i += 1) {
      if (isAborted()) break
      const url = candidates[i]
      if (candidates.length > 1) log.dim('克隆源 ' + (i + 1) + '/' + candidates.length + '：' + url)
      code = await run('git', ['clone', '--filter=blob:none', '--no-checkout', url, PATHS.upstream])
      if (code === 0) break
      // 克隆失败会留下半成品目录，先清掉再换下一个源，否则下次会误判为「已是可用仓库」
      rmSync(PATHS.upstream, { recursive: true, force: true })
      if (isAborted()) break
      if (candidates.length > 1) log.warn('该源克隆失败，换下一个')
    }
    if (isAborted()) {
      // Ctrl+C：别把半成品留在 .devstack 里，下次启动重新克隆
      rmSync(PATHS.upstream, { recursive: true, force: true })
      const abortErr = new Error('已取消（Ctrl+C）')
      abortErr.name = 'AbortError'
      throw abortErr
    }
    if (code !== 0) {
      throw new Error('git clone 失败：' + lock.repo + '（检查网络或 git 是否可用）')
    }
  } else {
    // 已存在：确认 remote 与 lock 一致
    const remote = await git(['remote', 'get-url', 'origin'], PATHS.upstream)
    const currentUrl = (remote.stdout || '').trim()
    if (currentUrl && currentUrl !== lock.repo) {
      log.warn('上游仓库 remote 与 lock 不一致，更新为 ' + lock.repo)
      await git(['remote', 'set-url', 'origin', lock.repo], PATHS.upstream)
    }
  }

  // 当前 HEAD 是否已经是目标 ref
  if (!force) {
    const head = await git(['rev-parse', 'HEAD'], PATHS.upstream)
    if ((head.stdout || '').trim() === lock.ref) {
      log.ok('上游仓库已在 ' + lock.ref.slice(0, 8))
      return PATHS.upstream
    }
  }

  log.step('检出上游 ref ' + lock.ref.slice(0, 8))
  let code = await run('git', ['-C', PATHS.upstream, 'fetch', '--depth=1', 'origin', lock.ref])
  if (code !== 0) {
    // 某些服务端不允许按 sha 浅取，退化为全量 fetch
    log.dim('浅取失败，改为全量 fetch')
    code = await run('git', ['-C', PATHS.upstream, 'fetch', 'origin'])
    if (code !== 0) throw new Error('git fetch 失败（检查网络）')
  }
  code = await run('git', ['-C', PATHS.upstream, 'checkout', '--force', lock.ref])
  if (code !== 0) throw new Error('git checkout ' + lock.ref + ' 失败')

  log.ok('上游仓库就绪（' + lock.ref.slice(0, 8) + '）')
  return PATHS.upstream
}

/** 上游仓库里的前端源码目录（供 sync-upstream / check-kernel-drift 使用） */
export function upstreamFrontendDir() {
  return join(PATHS.upstream, 'frontend')
}

/** 判断上游仓库是否已就绪（不触发下载） */
export function isUpstreamReady() {
  if (!isRepoReady()) return false
  try {
    const lock = readLock()
    const headPath = join(PATHS.upstream, '.git', 'HEAD')
    if (!existsSync(headPath)) return false
    // 不在这里做同步 git 调用，交给 ensureUpstream 判断
    return readdirSync(PATHS.upstream).length > 0 && Boolean(lock.ref)
  } catch {
    return false
  }
}
