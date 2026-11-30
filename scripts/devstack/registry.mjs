/**
 * scripts/devstack/registry.mjs —— 自包含开发栈的组件清单
 * =========================================================
 *
 * 每个组件声明：怎么判断「已安装」、从哪里下载、怎么解压。
 * 全部使用官方/上游公开分发地址，不依赖任何私有镜像。
 */

import { exe, isLinux, isMac, isWindows, PATHS } from './paths.mjs'
import { join } from 'node:path'

/**
 * PostgreSQL：使用 EDB 官方便携版（zip / tar.gz，解压即用）。
 * Windows 版解压后是 `pgsql/` 子目录，macOS/Linux 版是 `pgsql/` 或顶层目录，
 * 统一由 install 阶段做一次「找 bin/postgres」的归一化。
 */
const PG_VERSION = '16.9'
const pgSources = {
  win32: {
    url: 'https://get.enterprisedb.com/postgresql/postgresql-' + PG_VERSION + '-1-windows-x64-binaries.zip',
    archive: 'postgresql-win64.zip',
  },
  darwin: {
    // EDB 没有官方 macOS 便携包，用 Postgres.app 的官方 CLI 包
    url: 'https://github.com/PostgresApp/PostgresApp/releases/download/v2.7.5/Postgres-2.7.5-16.dmg',
    archive: 'postgres-mac.dmg',
    unsupported: true,
  },
  linux: {
    url: 'https://get.enterprisedb.com/postgresql/postgresql-' + PG_VERSION + '-1-linux-x64-binaries.tar.gz',
    archive: 'postgresql-linux.tar.gz',
  },
}

/** Redis：Windows 用 tporadowski 的官方移植版；macOS/Linux 用官方源码需编译，改用预编译包 */
const REDIS_VERSION = '5.0.14.1'
const redisSources = {
  win32: {
    url: 'https://github.com/tporadowski/redis/releases/download/v' + REDIS_VERSION + '/Redis-x64-' + REDIS_VERSION + '.zip',
    archive: 'redis-win64.zip',
  },
  darwin: {
    url: 'https://github.com/redis/redis/releases/download/7.4.1/redis-7.4.1.tar.gz',
    archive: 'redis-mac.tar.gz',
    unsupported: true,
  },
  linux: {
    url: 'https://github.com/redis/redis/releases/download/7.4.1/redis-7.4.1.tar.gz',
    archive: 'redis-linux.tar.gz',
    unsupported: true,
  },
}

export function currentPlatform() {
  if (isWindows) return 'win32'
  if (isMac) return 'darwin'
  if (isLinux) return 'linux'
  return 'unsupported'
}

/** 后端：直接用上游 GitHub Release 的预编译二进制 */
export const BACKEND_RELEASE = {
  version: 'v0.2.26',
  assets: {
    win32: 'sub2api_0.2.26_windows_amd64.zip',
    darwin: 'sub2api_0.2.26_darwin_arm64.tar.gz',
    linux: 'sub2api_0.2.26_linux_amd64.tar.gz',
  },
  baseUrl: 'https://github.com/Wei-Shaw/sub2api/releases/download/v0.2.26/',
}

export function backendSource(platform = currentPlatform()) {
  const asset = BACKEND_RELEASE.assets[platform]
  if (!asset) return null
  return { url: BACKEND_RELEASE.baseUrl + asset, archive: asset, version: BACKEND_RELEASE.version }
}

/** 组件：PostgreSQL */
export function postgresSource(platform = currentPlatform()) {
  const src = pgSources[platform]
  if (!src) return null
  return { ...src, version: PG_VERSION }
}

/** 组件：Redis */
export function redisSource(platform = currentPlatform()) {
  const src = redisSources[platform]
  if (!src) return null
  return { ...src, version: REDIS_VERSION }
}

/** 各组件的关键可执行文件（用于判断是否已安装） */
export function postgresBinary() {
  return join(PATHS.postgres, 'bin', exe('postgres'))
}
export function initdbBinary() {
  return join(PATHS.postgres, 'bin', exe('initdb'))
}
export function psqlBinary() {
  return join(PATHS.postgres, 'bin', exe('psql'))
}
export function createdbBinary() {
  return join(PATHS.postgres, 'bin', exe('createdb'))
}
export function redisBinary() {
  return join(PATHS.redis, exe('redis-server'))
}
export function redisCliBinary() {
  return join(PATHS.redis, exe('redis-cli'))
}
export function backendBinary() {
  // 上游 release 包里的可执行文件名是 sub2api（不是 server）
  return join(PATHS.backend, exe('sub2api'))
}
