/**
 * scripts/devstack/registry.mjs —— 自包含开发栈的组件清单
 * =========================================================
 *
 * 每个组件声明：从哪里下载、怎么解压、可执行文件在哪。
 * 只用公开分发地址，不依赖私有镜像。
 */

import { exe, isLinux, isMac, isWindows, PATHS } from './paths.mjs'
import { join } from 'node:path'

/** PostgreSQL 版本（zonky 构件用三段式 16.9.0；二进制自身报告 16.9） */
export const PG_VERSION = '16.9.0'

/**
 * PostgreSQL：用 zonky 的 embedded-postgres-binaries（Maven Central 公开包）。
 *
 * 选它而不是 EDB 官方便携 zip 的原因：
 * - 体积小得多（约 15~30MB vs 300MB）；
 * - 覆盖 Windows / macOS / Linux 及 x64/arm64，全部免编译；
 * - 实测在 Windows 普通用户下可直接 initdb + 启动（EDB zip 的解压在部分机器上
 *   会报 shared memory error 1314）。
 *
 * 包是 jar（zip），里面是 `postgres-<platform>.txz`，需要二次解压。
 */
const ZONKY_BASE = 'https://repo1.maven.org/maven2/io/zonky/test/postgres'
const ZONKY_ARTIFACTS = {
  win32: { artifact: 'windows-amd64', member: 'postgres-windows-x86_64.txz' },
  'darwin-x64': { artifact: 'darwin-amd64', member: 'postgres-darwin-x86_64.txz' },
  'darwin-arm64': { artifact: 'darwin-arm64v8', member: 'postgres-darwin-aarch64.txz' },
  'linux-x64': { artifact: 'linux-amd64', member: 'postgres-linux-x86_64.txz' },
  'linux-arm64': { artifact: 'linux-arm64v8', member: 'postgres-linux-aarch64.txz' },
  'win32-x64': { artifact: 'windows-amd64', member: 'postgres-windows-x86_64.txz' },
}

function platformKey(platform = process.platform, arch = process.arch) {
  if (platform === 'win32') return 'win32'
  return platform + '-' + arch
}

export function postgresSource(platform = process.platform, arch = process.arch) {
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

/** Redis：Windows 用 tporadowski 的官方移植版（免编译）；macOS/Linux 用系统包管理器安装 */
export const REDIS_VERSION = '5.0.14.1'

export function redisSource(platform = process.platform) {
  if (platform !== 'win32') return null
  return {
    version: REDIS_VERSION,
    url: 'https://github.com/tporadowski/redis/releases/download/v' + REDIS_VERSION + '/Redis-x64-' + REDIS_VERSION + '.zip',
    archive: 'redis-win64.zip',
    kind: 'zip',
  }
}

/** 后端：用上游 GitHub Release 的预编译二进制 */
export const BACKEND_RELEASE = {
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

export function backendSource(platform = process.platform, arch = process.arch) {
  const key = platform === 'win32' ? 'win32' : platform + '-' + arch
  const asset = BACKEND_RELEASE.assets[key]
  if (!asset) return null
  return { url: BACKEND_RELEASE.baseUrl + asset, archive: asset, version: BACKEND_RELEASE.version, kind: 'archive' }
}

export function currentPlatform() {
  if (isWindows) return 'win32'
  if (isMac) return 'darwin'
  if (isLinux) return 'linux'
  return 'unsupported'
}

/** 各组件的关键可执行文件（用于判断项目内是否已安装） */
export function postgresBinary() {
  return join(PATHS.postgres, 'bin', exe('postgres'))
}
export function redisBinary() {
  return join(PATHS.redis, exe('redis-server'))
}
export function backendBinary() {
  // 上游 release 包里的可执行文件名是 sub2api（不是 server）
  return join(PATHS.backend, exe('sub2api'))
}
