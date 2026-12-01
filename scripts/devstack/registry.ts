/**
 * scripts/devstack/registry.mjs —— 组件清单与安装检测
 * ====================================================
 *
 * 每个组件声明：从哪里下载、什么格式、可执行文件在哪。
 * detectComponents() 是启动流程的第一步：纯本地检测，不联网，
 * 输出每个组件「复用」还是「需要下载」。
 */

import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { exe, isLinux, isMac, isWindows, PATHS } from './paths.ts'

/** PostgreSQL（zonky 便携构件用三段式 16.9.0；二进制自身报告 16.9） */
export const PG_VERSION = '16.9.0'

const ZONKY_BASE = 'https://repo1.maven.org/maven2/io/zonky/test/postgres'
/** zonky 便携构件：每个平台对应一个 artifact 与包内成员 */
interface ZonkyArtifact {
  artifact: string
  member: string
}

const ZONKY_ARTIFACTS: Record<string, ZonkyArtifact | undefined> = {
  win32: { artifact: 'windows-amd64', member: 'postgres-windows-x86_64.txz' },
  'darwin-x64': { artifact: 'darwin-amd64', member: 'postgres-darwin-x86_64.txz' },
  'darwin-arm64': { artifact: 'darwin-arm64v8', member: 'postgres-darwin-aarch64.txz' },
  'linux-x64': { artifact: 'linux-amd64', member: 'postgres-linux-x86_64.txz' },
  'linux-arm64': { artifact: 'linux-arm64v8', member: 'postgres-linux-aarch64.txz' },
}

function platformKey(platform: NodeJS.Platform = process.platform, arch: string = process.arch): string {
  if (platform === 'win32') return 'win32'
  return platform + '-' + arch
}

/** 组件下载源：jar+xz（PostgreSQL，多一层包内成员）或普通压缩包 */
export type ComponentSource =
  | { version: string; url: string; archive: string; kind: 'jar+xz'; member: string }
  | { version: string; url: string; archive: string; kind: 'zip' | 'archive'; member?: undefined }

export function postgresSource(platform: NodeJS.Platform = process.platform, arch: string = process.arch): ComponentSource | null {
  const entry = ZONKY_ARTIFACTS[platformKey(platform, arch)]
  if (!entry) return null
  const jar = 'embedded-postgres-binaries-' + entry.artifact + '-' + PG_VERSION + '.jar'
  return {
    version: PG_VERSION,
    url: ZONKY_BASE + '/embedded-postgres-binaries-' + entry.artifact + '/' + PG_VERSION + '/' + jar,
    archive: 'postgres-' + entry.artifact + '.jar',
    member: entry.member,
    kind: 'jar+xz',
  }
}

/** Redis：Windows 用 tporadowski 官方移植版；macOS/Linux 无预编译包，用系统的 */
export const REDIS_VERSION = '5.0.14.1'

export function redisSource(platform: NodeJS.Platform = process.platform): ComponentSource | null {
  if (platform !== 'win32') return null
  return {
    version: REDIS_VERSION,
    url: 'https://github.com/tporadowski/redis/releases/download/v' + REDIS_VERSION + '/Redis-x64-' + REDIS_VERSION + '.zip',
    archive: 'redis-win64.zip',
    kind: 'zip',
  }
}

/** 后端：上游 GitHub Release 的 Go 预编译二进制（免工具链，几秒下完） */
interface BackendRelease {
  version: string
  /** 平台键（win32 / darwin-x64 / …）→ 资产文件名 */
  assets: Record<string, string | undefined>
  baseUrl: string
}

export const BACKEND_RELEASE: BackendRelease = {
  version: 'v0.2.26',
  assets: {
    win32: 'sub2api_0.2.26_windows_amd64.zip',
    'darwin-x64': 'sub2api_0.2.26_darwin_amd64.tar.gz',
    'darwin-arm64': 'sub2api_0.2.26_darwin_arm64.tar.gz',
    'linux-x64': 'sub2api_0.2.26_linux_amd64.tar.gz',
    'linux-arm64': 'sub2api_0.2.26_linux_arm64.tar.gz',
  },
  baseUrl: 'https://github.com/Wei-Shaw/sub2api/releases/download/v0.2.26/',
}

export function backendSource(platform: NodeJS.Platform = process.platform, arch: string = process.arch): ComponentSource | null {
  const key = platform === 'win32' ? 'win32' : platform + '-' + arch
  const asset = BACKEND_RELEASE.assets[key]
  if (!asset) return null
  return { url: BACKEND_RELEASE.baseUrl + asset, archive: asset, version: BACKEND_RELEASE.version, kind: 'archive' }
}

export function currentPlatform(): string {
  if (isWindows) return 'win32'
  if (isMac) return 'darwin'
  if (isLinux) return 'linux'
  return 'unsupported'
}

export function postgresBinary(): string {
  return join(PATHS.postgres, 'bin', exe('postgres'))
}
export function redisBinary(): string {
  return join(PATHS.redis, exe('redis-server'))
}
export function backendBinary(): string {
  return join(PATHS.backend, exe('sub2api'))
}

/**
 * 启动前的检测：每个组件是否已就位（纯本地，不联网）。
 *
 * - postgres：二进制存在且数据目录已 initdb 才算就绪（缺任一部分都要补）；
 * - redis：项目内二进制存在即就绪；macOS/Linux 无便携包，接受系统 redis-server；
 * - backend：二进制存在即就绪（首次初始化由后端自己在启动时完成）。
 *
 * @returns {{ postgres: boolean, redis: boolean, backend: boolean, needDownload: boolean }}
 */
export interface DetectedComponents {
  postgres: boolean
  redis: boolean
  backend: boolean
  needDownload: boolean
}

export function detectComponents(): DetectedComponents {
  const postgres = existsSync(postgresBinary()) && existsSync(join(PATHS.postgresData, 'PG_VERSION'))
  let redis = existsSync(redisBinary())
  if (!redis && process.platform !== 'win32') {
    // 外层已排除 win32；保留原判断（与 Windows 分支同一表达式），断言回完整平台联合供 TS 比较
    // 走到这里说明项目内没有 redis 二进制且不是 win32（win32 必有便携包），
  // 所以按 Unix 的 ':' 切 PATH 即可。
  const pathDirs = (process.env.PATH || '').split(':').filter(Boolean)
    redis = pathDirs.some((dir) => existsSync(join(dir, 'redis-server')))
  }
  const backend = existsSync(backendBinary())
  return { postgres, redis, backend, needDownload: !(postgres && redis && backend) }
}
