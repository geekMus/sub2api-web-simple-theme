/**
 * scripts/devstack/paths.mjs —— 自包含开发栈的路径与常量
 * =========================================================
 *
 * 所有运行时依赖（PostgreSQL、Redis、后端二进制、数据库文件）都放在
 * 项目根目录的 `.devstack/` 下，不进版本库，也不依赖开发者电脑上装了什么。
 *
 * 目录结构：
 *   .devstack/
 *   ├── manifest.json          已安装组件的版本记录（用于判断是否需要重新下载）
 *   ├── cache/                 下载缓存（zip 包，可安全删除）
 *   ├── upstream/              上游 frontend/src 快照（codeload 归档，按 upstream.lock.json 的 ref）
 *   ├── postgres/              PostgreSQL 二进制
 *   ├── postgres-data/         数据库集群数据文件（真正的数据落盘位置）
 *   ├── redis/                 Redis 二进制
 *   ├── redis-data/            Redis 持久化文件
 *   ├── backend/               后端二进制 + config.yaml + data/
 *   └── logs/                  各服务日志
 */

import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnvFile } from '../env.mjs'

export const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
export const ROOT = resolve(SCRIPT_DIR, '..', '..')
export const fileEnv = loadEnvFile(ROOT)

// 先载入开发栈配置，再初始化下方路径及其他模块中的默认值。Vite 自行读取 VITE_*。
for (const [key, value] of Object.entries(fileEnv)) {
  if (!key.startsWith('VITE_')) process.env[key] ??= value
}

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

/**
 * 开发栈根目录，默认 <项目根>/.devstack。
 *
 * 可用环境变量 STACK_DIR 覆盖（相对项目根或绝对路径）——例如项目目录在某台机器上
 * 有 ACL 限制、或想把二进制放到别的盘时使用。
 *
 * 这里**只做路径解析，不做任何自动搬家**：目录由项目位置（或 STACK_DIR）决定。
 * 路径是否可用由 assertDevstackPath() 判断，不可用就直接拒绝启动。
 */
function resolveDevstackDir() {
  const custom = (process.env.STACK_DIR || '').trim()
  if (custom) return resolve(ROOT, custom)
  return join(ROOT, '.devstack')
}

export const DEVSTACK_DIR = resolveDevstackDir()

/**
 * 返回阻止启动的原因；路径可用时返回空字符串。
 *
 * PostgreSQL 便携版在安装路径含非 ASCII 字符时，initdb 会在 post-bootstrap 阶段报
 * `FATAL: invalid byte sequence for encoding "UTF8"`（例如「新」的 GBK 字节 0xd0 0xc2）。
 * 与其在错误的位置装一半、或者偷偷换个目录，不如直接告诉用户改路径。
 */
export function devstackPathError() {
  if (isAsciiPath(DEVSTACK_DIR)) return ''
  const custom = (process.env.STACK_DIR || '').trim()
  const how = custom
    ? '当前 STACK_DIR 指向的目录含非 ASCII 字符，请改成一个纯 ASCII 路径。'
    : '请把项目移到纯 ASCII 路径（例如 D:\\Projects\\sub2api-web），或用 STACK_DIR 指定一个纯 ASCII 目录。'
  return (
    '开发栈目录含非 ASCII 字符，PostgreSQL 无法在该路径初始化，已停止启动：\n' +
    '  ' +
    DEVSTACK_DIR +
    '\n' +
    how
  )
}

/** 路径不可用时抛错（供启动 / 安装入口调用） */
export function assertDevstackPath() {
  const message = devstackPathError()
  if (message) throw new Error(message)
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
  portsFile: join(DEVSTACK_DIR, 'ports.json'),
  lockFile: join(ROOT, 'upstream.lock.json'),
}

/** 各服务首选端口（被别的程序占用时自动顺延，见 ports.mjs） */
export const DEFAULT_PORTS = {
  backend: 8080,
  postgres: 55432,
  redis: 56379,
  frontend: 3000,
}

/**
 * 运行时实际使用的端口。
 *
 * 默认等于首选值；启动前由 `resolvePorts()`（ports.mjs）解析并填充。
 * 所有用到端口的模块都必须走 `getPort()`，不要在模块加载时把值拷走——
 * 那样解析发生在后面，拷贝到的永远是默认值。
 */
const runtimePorts = { ...DEFAULT_PORTS }

export function getPort(name) {
  return runtimePorts[name] ?? DEFAULT_PORTS[name]
}

export function getPorts() {
  return { ...runtimePorts }
}

export function setPorts(ports) {
  for (const [name, value] of Object.entries(ports)) {
    const port = Number(value)
    if (Number.isFinite(port) && port > 0 && port <= 65535) runtimePorts[name] = port
  }
}

export const isWindows = process.platform === 'win32'
export const isMac = process.platform === 'darwin'
export const isLinux = process.platform === 'linux'
export const exe = (name) => (isWindows ? name + '.exe' : name)
