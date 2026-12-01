/**
 * scripts/devstack/upstream.mjs —— 上游 sub2api 源码快照（不 clone）
 * =================================================================
 *
 * 只用得上上游的 `frontend/src`：`src/upstream/**` 由 `sync-upstream.mjs` 从这里生成，
 * 内核漂移检查也读它。后端跑的是预编译二进制，整个 `backend/`（Go 源码 52MB）、
 * `deploy/`、`docs/` 一个都用不到。
 *
 * 所以这里不做 git clone，而是按 `upstream.lock.json` 的 ref 拉 codeload 归档，
 * 只解出 `frontend/src`：
 *
 *   git clone --filter=blob:none + fetch + checkout  ≈ 106MB 落盘 / ~9s / 需要 git
 *   codeload tar.gz 只解 frontend/src                ≈  13MB 落盘 / ~1.5s / 不需要 git
 *
 * 两者内容逐字节相同（同一个 commit 的同一棵树）。CI 一直在用 codeload，
 * 这里让本地和 CI 走同一条路径。
 *
 * 快照目录结构：
 *   .devstack/upstream/
 *   ├── .snapshot.json          { repo, ref, fileCount, digest, fetchedAt }
 *   └── frontend/src/...        上游前端源码
 *
 * 是否要重拉不看 git，看 `.snapshot.json`：ref 与 lock 一致、且 digest 校验通过就复用。
 * 这样「上游源有没有变」变成一次纯本地比对，不联网、不依赖 git。
 */

import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PATHS } from './paths.ts'
import { githubUrls } from './mirrors.ts'
import { capture, download, ensureDir, extract, fileSize, log, readJson, writeJson } from './util.ts'

/** upstream.lock.json 的形状（repo / ref 为必需；readVersionInfo 写回的 version 等字段原样保留） */
export interface UpstreamLock {
  repo: string
  ref: string
  [key: string]: unknown
}

/** .snapshot.json 的形状（computeDigest 的产物 + repo / ref / fetchedAt） */
export interface UpstreamSnapshot {
  repo: string
  ref: string
  fileCount: number
  digest: string
  fetchedAt: string
}

/** computeDigest 的返回 */
export interface DirDigest {
  digest: string
  fileCount: number
}

/** 写进 upstream.lock.json 供人查看的版本信息（查不到的项为 null） */
export interface VersionInfo {
  version: string
  versionBase: string | null
  commitsAhead: number | null
  commitDate: string | null
  commitSubject: string | null
}

/** capture()（util.ts）的返回：外部命令退出码与输出 */
interface CaptureResult {
  code: number
  stdout: string
  stderr: string
}

/** GitHub REST 调用结果（失败不抛） */
type GitHubResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error?: undefined }
  | { ok: false; status?: undefined; error: string }

/** GET /repos/{owner}/{repo}/commits/{ref} 用到的字段子集 */
interface GithubCommit {
  sha?: string
  commit?: { message?: string; committer?: { date?: string } }
}

/** GET /repos/{owner}/{repo}/releases/latest 用到的字段子集 */
interface GithubRelease {
  tag_name?: string
}

/** GET /repos/{owner}/{repo}/compare/{base}...{ref} 用到的字段子集 */
interface GithubCompare {
  status?: string
  ahead_by?: number
}

const SNAPSHOT_FILE = '.snapshot.json'
const SOURCE_PREFIX = 'frontend/src'
/** 归档里所有成员的顶层目录都带一层 `<repo>-<ref>/`，解压时剥掉 */
const ARCHIVE_STRIP = 1

/** 读取 lock：{ repo, ref } */
export function readLock(): UpstreamLock {
  const lock = readJson(PATHS.lockFile) as Partial<UpstreamLock> | null
  if (!lock || !lock.repo || !lock.ref) {
    throw new Error('upstream.lock.json 缺少 repo / ref 字段')
  }
  return lock as UpstreamLock
}

/** 快照元信息（不存在返回 null） */
export function snapshotMeta(): UpstreamSnapshot | null {
  return readJson(join(PATHS.upstream, SNAPSHOT_FILE), null) as UpstreamSnapshot | null
}

/** 递归列出目录下的文件（相对路径，统一用 / 分隔，已排序） */
function listFiles(dir: string, base: string = dir, out: string[] = []): string[] {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) listFiles(full, base, out)
    else if (entry.isFile()) out.push(relative(base, full).split(sep).join('/'))
  }
  return out.sort()
}

/**
 * 给目录算一个内容摘要：逐文件「相对路径 + 内容 sha256」再汇总。
 *
 * 用来判断快照是否完好——比逐个文件比对便宜，也比只看 ref 可靠
 * （能发现「解压到一半中断」「被人手改过」这类情况）。
 */
export function computeDigest(dir: string): DirDigest {
  const files = listFiles(dir)
  const hash = createHash('sha256')
  for (const rel of files) {
    hash.update(rel)
    hash.update('\0')
    hash.update(createHash('sha256').update(readFileSync(join(dir, rel))).digest('hex'))
    hash.update('\n')
  }
  return { digest: hash.digest('hex'), fileCount: files.length }
}

/** 上游仓库里的前端源码目录（供 sync-upstream / check-kernel-drift 使用） */
export function upstreamFrontendDir(): string {
  return join(PATHS.upstream, 'frontend')
}

/** 判断快照是否已就绪且属于 lock 指定的 ref（不联网、不下载） */
export function isUpstreamReady(): boolean {
  const meta = snapshotMeta()
  if (!meta || !meta.ref) return false
  try {
    const lock = readLock()
    if (meta.ref !== lock.ref) return false
  } catch {
    return false
  }
  return existsSync(join(PATHS.upstream, SOURCE_PREFIX, 'main.ts'))
}

/** 从 lock 的仓库地址取出 owner/repo */
function repoSlug(repo: string | null | undefined): string {
  const match = String(repo || '').match(/github\.com[/:]([^/]+)\/([^/#?]+?)(?:\.git)?$/i)
  if (!match) throw new Error('upstream.lock.json 的 repo 不是 GitHub 仓库地址：' + repo)
  return match[1] + '/' + match[2]
}

/** codeload 的 commit 归档地址（对 tag / sha 都有效） */
export function codeloadUrl(repo: string, ref: string): string {
  return 'https://codeload.github.com/' + repoSlug(repo) + '/tar.gz/' + ref
}

/** 归档缓存文件名（按 ref 区分，可安全删除） */
function archivePath(ref: string): string {
  return join(PATHS.cache, 'upstream-' + ref.slice(0, 12) + '.tar.gz')
}

/**
 * 只解出 `frontend/src`。
 *
 * 先用通配模式解（bsdtar / macOS / 带 --wildcards 的 GNU tar 都支持，0.3s）；
 * 模式匹配不到就退回整包解压再搬（1.1s，但任何 tar 都能用）。
 * 不直接假定 tar 的通配语义：Windows 是 bsdtar，CI 是 GNU tar，两者不一样。
 */
async function extractFrontend(archive: string, staging: string): Promise<boolean> {
  const members = ['*/' + SOURCE_PREFIX, '*/' + SOURCE_PREFIX + '/*']
  try {
    await extract(archive, staging, { strip: ARCHIVE_STRIP, members })
  } catch {
    // 模式不被支持时 extract 会抛错，走下面的整包解压
  }
  if (existsSync(join(staging, SOURCE_PREFIX, 'main.ts'))) return true

  rmSync(staging, { recursive: true, force: true })
  const full = staging + '-full'
  rmSync(full, { recursive: true, force: true })
  ensureDir(staging)
  await extract(archive, full, { strip: ARCHIVE_STRIP })
  const src = join(full, SOURCE_PREFIX)
  if (!existsSync(join(src, 'main.ts'))) {
    rmSync(full, { recursive: true, force: true })
    return false
  }
  ensureDir(join(staging, 'frontend'))
  renameSync(src, join(staging, SOURCE_PREFIX))
  rmSync(full, { recursive: true, force: true })
  return true
}

/**
 * 按指定 ref 拉取并解出上游前端源码，替换整个快照目录。
 * @returns {Promise<string>} 快照目录
 */
async function fetchSnapshot({ repo, ref, force = false }: { repo: string; ref: string; force?: boolean }): Promise<string> {
  const archive = archivePath(ref)
  const staging = PATHS.upstream + '.tmp'
  rmSync(staging, { recursive: true, force: true })
  ensureDir(staging)
  ensureDir(PATHS.cache)

  if (!force && fileSize(archive) > 0) {
    log.dim('复用归档缓存 ' + archive.slice(archive.lastIndexOf(sep) + 1))
  } else {
    log.step('拉取上游源码 ' + ref.slice(0, 8) + '（只取 ' + SOURCE_PREFIX + '）')
    await download(githubUrls(codeloadUrl(repo, ref)), archive, { label: '上游源码' })
  }

  let ok = false
  try {
    ok = await extractFrontend(archive, staging)
  } catch (err) {
    rmSync(staging, { recursive: true, force: true })
    // 归档可能下坏了：删掉缓存，下次重新下载
    rmSync(archive, { force: true })
    throw err
  }
  if (!ok) {
    rmSync(staging, { recursive: true, force: true })
    rmSync(archive, { force: true })
    throw new Error('归档里找不到 ' + SOURCE_PREFIX + '，ref 可能无效：' + ref)
  }

  rmSync(PATHS.upstream, { recursive: true, force: true })
  renameSync(staging, PATHS.upstream)

  const { digest, fileCount } = computeDigest(join(PATHS.upstream, SOURCE_PREFIX))
  writeJson(join(PATHS.upstream, SNAPSHOT_FILE), {
    repo,
    ref,
    fileCount,
    digest,
    fetchedAt: new Date().toISOString(),
  })
  log.ok('上游源码就绪（' + ref.slice(0, 8) + '，' + fileCount + ' 个文件）')
  return PATHS.upstream
}

/**
 * 确保上游源码快照存在，且内容属于 lock 指定的 commit。
 *
 * @param {{ force?: boolean, ref?: string }} options
 *   force  忽略缓存重新下载
 *   ref    覆盖 lock.ref（升级上游时用，会解析成完整 sha）
 */
export async function ensureUpstream({ force = false, ref = null }: { force?: boolean; ref?: string | null } = {}): Promise<string> {
  const lock = readLock()
  const target = ref ? await resolveRef(ref, lock.repo) : lock.ref

  if (!force && target === lock.ref && isUpstreamReady()) {
    // isUpstreamReady() 已确认快照元信息存在，这里 non-null 断言只是补上跨函数无法保留的收窄
    const meta = snapshotMeta()!
    const actual = computeDigest(join(PATHS.upstream, SOURCE_PREFIX))
    if (actual.digest === meta.digest && actual.fileCount === meta.fileCount) {
      log.ok('上游源码快照已在 ' + target.slice(0, 8))
      return PATHS.upstream
    }
    log.warn('上游源码快照与记录不一致，重新拉取')
  }

  await fetchSnapshot({ repo: lock.repo, ref: target, force })
  return PATHS.upstream
}

/** 解析 "sha	refs/..." 输出，取 tag（优先解引用）或分支 */
function parseLsRemote(stdout: string, wanted: string): string | null {
  const tags = new Map<string, string>()
  const deref = new Map<string, string>()
  const heads = new Map<string, string>()
  for (const line of String(stdout || '').split(/\r?\n/)) {
    const match = line.match(/^([0-9a-f]{40})\t(.+)$/)
    if (!match) continue
    const [, sha, name] = match
    if (name.startsWith('refs/tags/')) {
      const tag = name.slice('refs/tags/'.length)
      if (tag.endsWith('^{}')) deref.set(tag.slice(0, -3), sha)
      else tags.set(tag, sha)
    } else if (name.startsWith('refs/heads/')) {
      heads.set(name.slice('refs/heads/'.length), sha)
    }
  }
  // 附注 tag 的 ^{} 才是 commit sha
  return deref.get(wanted) || tags.get(wanted) || heads.get(wanted) || null
}

/** GitHub REST 请求（失败不抛，返回 { ok: false }） */
async function githubApi<T = unknown>(path: string): Promise<GitHubResult<T>> {
  try {
    const res = await fetch('https://api.github.com' + path, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'sub2api-devstack/1.0' },
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) return { ok: false, status: res.status }
    return { ok: true, data: (await res.json()) as T }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

/**
 * 把 tag / 分支 / 短 sha 解析成完整 commit sha。
 *
 * 优先 `git ls-remote`（0.6s，不克隆仓库）；机器上没有 git 时退回 GitHub API。
 */
export async function resolveRef(ref: string, repo: string | null = null): Promise<string> {
  const raw = String(ref || '').trim()
  if (!raw) throw new Error('缺少 ref')
  if (/^[0-9a-f]{40}$/i.test(raw)) return raw.toLowerCase()

  const target = repo || readLock().repo

  const listed = (await capture('git', ['ls-remote', target])) as CaptureResult
  if (listed.code === 0) {
    const sha = parseLsRemote(listed.stdout, raw)
    if (sha) return sha
    throw new Error('上游没有这个 ref：' + raw)
  }

  const api = await githubApi<GithubCommit>('/repos/' + repoSlug(target) + '/commits/' + encodeURIComponent(raw))
  if (api.ok && api.data?.sha) return api.data.sha
  throw new Error('无法解析 ref（git 不可用，GitHub API 也没查到）：' + raw)
}

/**
 * 读取某个 commit 的版本信息，写进 upstream.lock.json 供人查看。
 *
 * 原来用 `git describe --tags --long`，现在用 GitHub API 还原同样的语义：
 * `<最近 release tag>-<领先提交数>-g<短 sha>`。查不到就退化成短 sha。
 */
export async function readVersionInfo(ref: string, repo: string | null = null): Promise<VersionInfo> {
  const target = repo || readLock().repo
  const info: VersionInfo = {
    version: ref.slice(0, 8),
    versionBase: null,
    commitsAhead: null,
    commitDate: null,
    commitSubject: null,
  }

  const commit = await githubApi<GithubCommit>('/repos/' + repoSlug(target) + '/commits/' + ref)
  if (commit.ok && commit.data) {
    info.commitDate = commit.data.commit?.committer?.date || null
    const message = String(commit.data.commit?.message || '')
    info.commitSubject = message.split('\n')[0].trim() || null
  }

  const latest = await githubApi<GithubRelease>('/repos/' + repoSlug(target) + '/releases/latest')
  const tag = latest.ok ? latest.data?.tag_name : null
  if (!tag) return info

  const cmp = await githubApi<GithubCompare>('/repos/' + repoSlug(target) + '/compare/' + tag + '...' + ref)
  if (!cmp.ok || !cmp.data) return info
  if (cmp.data.status !== 'ahead' && cmp.data.status !== 'identical') return info

  info.versionBase = tag
  info.commitsAhead = typeof cmp.data.ahead_by === 'number' ? cmp.data.ahead_by : null
  info.version =
    cmp.data.status === 'identical'
      ? tag
      : tag + '-' + (info.commitsAhead ?? '?') + '-g' + ref.slice(0, 8)
  return info
}

/** 最近一个 release tag（查不到返回 null） */
export async function latestReleaseTag(repo: string | null = null): Promise<string | null> {
  const target = repo || readLock().repo
  const latest = await githubApi<GithubRelease>('/repos/' + repoSlug(target) + '/releases/latest')
  if (latest.ok && latest.data?.tag_name) return latest.data.tag_name

  // API 不可用：用 ls-remote 兜底，按版本号排序取最大
  const listed = (await capture('git', ['ls-remote', '--tags', '--refs', target])) as CaptureResult
  if (listed.code !== 0) return null
  const tags: string[] = []
  for (const line of String(listed.stdout || '').split(/\r?\n/)) {
    const match = line.match(/^[0-9a-f]{40}\trefs\/tags\/(.+)$/)
    if (match) tags.push(match[1])
  }
  tags.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
  return tags[0] || null
}

/** 从 base 到 ref 之间的提交数（用于「落后多少」提示） */
export async function commitsBetween(base: string, ref: string, repo: string | null = null): Promise<number | null> {
  const target = repo || readLock().repo
  const cmp = await githubApi<GithubCompare>('/repos/' + repoSlug(target) + '/compare/' + base + '...' + ref)
  if (cmp.ok && cmp.data && typeof cmp.data.ahead_by === 'number') return cmp.data.ahead_by
  return null
}

// 直接运行：node scripts/devstack/upstream.mjs [--ref <sha|tag>] [--force]
// CI 与 `bun sync:upstream` 都靠它把快照准备好（不需要 git）。
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2)
  const refIndex = argv.indexOf('--ref')
  const overrideRef = refIndex !== -1 ? argv[refIndex + 1] : null
  ensureUpstream({ force: argv.includes('--force'), ref: overrideRef })
    .then((dir) => {
      console.log('上游源码：' + dir)
    })
    .catch((err) => {
      console.error('✗ ' + (err instanceof Error ? err.message : String(err)))
      process.exit(1)
    })
}
