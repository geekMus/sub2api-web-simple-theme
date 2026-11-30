/**
 * scripts/devstack/paths.mjs —— 自包含开发栈的路径与常量
 * =========================================================
 *
 * 所有运行时依赖（上游仓库、PostgreSQL、Redis、后端二进制、数据库文件）都放在
 * 项目根目录的 `.devstack/` 下，不进版本库，也不依赖开发者电脑上装了什么。
 *
 * 目录结构：
 *   .devstack/
 *   ├── manifest.json          已安装组件的版本记录（用于判断是否需要重新下载）
 *   ├── cache/                 下载缓存（zip 包，可安全删除）
 *   ├── upstream/              上游 sub2api 仓库（git clone，按 upstream.lock.json 的 ref 检出）
 *   ├── postgres/              PostgreSQL 二进制
 *   ├── postgres-data/         数据库集群数据文件（真正的数据落盘位置）
 *   ├── redis/                 Redis 二进制
 *   ├── redis-data/            Redis 持久化文件
 *   ├── backend/               后端二进制 + config.yaml + data/
 *   └── logs/                  各服务日志
 */

import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
export const ROOT = resolve(SCRIPT_DIR, '..', '..')

/**
 * 路径是否全部由 ASCII 字符组成。
 *
 * 为什么需要：PostgreSQL 便携版（zonky 构建）在**安装路径含非 ASCII 字符**时，
 * initdb 的 post-bootstrap 阶段会报
 *   FATAL: invalid byte sequence for encoding "UTF8": 0xd0 0xc2
 * （0xd0 0xc2 正是「新」的 GBK 字节）。项目放在 `D:\Projects\新建文件夹\...`
 * 这类目录时必然踩到，和操作系统无关，和路径编码有关。
 */
export function isAsciiPath(value) {
  return !/[^\x20-\x7E]/.test(value)
}

/** 系统缓存目录（按平台取本地缓存，而不是写进项目目录） */
function systemCacheDir() {
  const home = process.env.HOME || process.env.USERPROFILE || ''
  if (process.platform === 'win32') {
    return process.env.LOCALAPPDATA || (home ? join(home, 'AppData', 'Local') : '') || tmpdir()
  }
  if (process.platform === 'darwin') {
    return home ? join(home, 'Library', 'Caches') : tmpdir()
  }
  return process.env.XDG_CACHE_HOME || (home ? join(home, '.cache') : '') || tmpdir()
}

/** 项目根的短哈希，保证同一项目在缓存目录里互不覆盖 */
function projectHash() {
  return createHash('sha1').update(ROOT).digest('hex').slice(0, 8)
}

/** 非 ASCII 路径时的候选落点（按顺序取第一个也是纯 ASCII 的） */
function fallbackCandidates() {
  const name = 'sub2api-devstack-' + projectHash()
  return [join(systemCacheDir(), name), join(tmpdir(), name), join('C:\\ProgramData', name)]
}

/**
 * 开发栈根目录，默认 <项目根>/.devstack。
 *
 * 可用环境变量 STACK_DIR 覆盖（相对项目根或绝对路径）——例如项目目录在某台机器上
 * 有 ACL 限制、或想把二进制放到别的盘时使用。
 *
 * 默认位置含非 ASCII 字符时，整体改到系统缓存目录下的 `sub2api-devstack-<哈希>`：
 * 这是跨平台处理，不是给某个系统打补丁——只要路径编码会破坏 PostgreSQL 初始化就避开。
 */
function resolveDevstackDir() {
  const custom = (process.env.STACK_DIR || '').trim()
  if (custom) {
    const dir = resolve(ROOT, custom)
    return { dir, requested: dir, relocated: false, reason: isAsciiPath(dir) ? '' : 'non-ascii' }
  }

  const preferred = join(ROOT, '.devstack')
  if (isAsciiPath(preferred)) {
    return { dir: preferred, requested: preferred, relocated: false, reason: '' }
  }

  const fallback = fallbackCandidates().find((candidate) => isAsciiPath(candidate))
  if (!fallback) {
    return { dir: preferred, requested: preferred, relocated: false, reason: 'no-ascii-fallback' }
  }
  return { dir: fallback, requested: preferred, relocated: true, reason: 'non-ascii' }
}

const resolved = resolveDevstackDir()
export const DEVSTACK_DIR = resolved.dir
/** 目录解析结果，供启动日志说明「为什么没装在项目目录里」 */
export const DEVSTACK_INFO = {
  dir: resolved.dir,
  requested: resolved.requested,
  relocated: resolved.relocated,
  reason: resolved.reason,
}

/** 需要提示给用户的一句话；不需要提示时返回空字符串 */
export function devstackNotice() {
  if (!DEVSTACK_INFO.relocated) return ''
  return (
    '项目路径含非 ASCII 字符，PostgreSQL 无法在该路径初始化，开发栈改用 ' +
    DEVSTACK_INFO.dir +
    '（可用 STACK_DIR 指定其它纯 ASCII 目录）'
  )
}

export const PATHS = {
  root: ROOT,
  devstack: DEVSTACK_DIR,
  manifest: join(DEVSTACK_DIR, 'manifest.json'),
  cache: join(DEVSTACK_DIR, 'cache'),
  upstream: join(DEVSTACK_DIR, 'upstream'),
  postgres: join(DEVSTACK_DIR, 'postgres'),
  postgresData: join(DEVSTACK_DIR, 'postgres-data'),
  redis: join(DEVSTACK_DIR, 'redis'),
  redisData: join(DEVSTACK_DIR, 'redis-data'),
  backend: join(DEVSTACK_DIR, 'backend'),
  logs: join(DEVSTACK_DIR, 'logs'),
  lockFile: join(ROOT, 'upstream.lock.json'),
}

/** 各服务默认端口（都可在 .env 覆盖） */
export const DEFAULT_PORTS = {
  backend: 8080,
  postgres: 55432,
  redis: 56379,
  frontend: 3000,
}

export const isWindows = process.platform === 'win32'
export const isMac = process.platform === 'darwin'
export const isLinux = process.platform === 'linux'
export const exe = (name) => (isWindows ? name + '.exe' : name)
