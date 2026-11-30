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

import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
export const ROOT = resolve(SCRIPT_DIR, '..', '..')
/**
 * 开发栈根目录，默认 <项目根>/.devstack。
 * 可用环境变量 STACK_DIR 覆盖（相对项目根或绝对路径）——例如项目目录在某台机器上
 * 有 ACL 限制、或想把二进制放到别的盘时使用。
 */
function resolveDevstackDir() {
  const custom = (process.env.STACK_DIR || '').trim()
  if (!custom) return join(ROOT, '.devstack')
  return resolve(ROOT, custom)
}
export const DEVSTACK_DIR = resolveDevstackDir()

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
