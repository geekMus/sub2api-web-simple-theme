/**
 * scripts/devstack/paths.ts —— 路径、端口与环境变量
 * ==================================================
 *
 * 所有运行时依赖（PostgreSQL、Redis、后端二进制、数据文件）都在项目根目录
 * `.devstack/` 下，不进版本库，也不依赖开发者电脑上装了什么。
 *
 * 启动时读取根目录 .env（进程环境变量优先），STACK_* 配置由此进入 process.env：
 *   STACK_SETUP            1/true/yes/on 时首次初始化走安装向导，不自动创建任何账号
 *   STACK_MIRROR_GITHUB    GitHub 下载加速前缀（可选，只能配 1 个）
 *   STACK_MIRROR_MAVEN     Maven 仓库镜像（可选，只能配 1 个）
 *   STACK_MIRROR_GIT       git ls-remote 加速前缀（可选，只能配 1 个）
 */

import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnvFile } from '../env.ts'

export const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
export const ROOT = resolve(SCRIPT_DIR, '..', '..')

// 先载入 .env，再初始化其它模块的默认值。VITE_* 留给 Vite 自己读取。
export const fileEnv = loadEnvFile(ROOT)
for (const [key, value] of Object.entries(fileEnv)) {
  if (!key.startsWith('VITE_')) process.env[key] ??= value
}

export const isWindows = process.platform === 'win32'
export const isMac = process.platform === 'darwin'
export const isLinux = process.platform === 'linux'
export const exe = (name: string): string => (isWindows ? name + '.exe' : name)

/**
 * 开发栈根目录，固定为 <项目根>/.devstack，不读环境变量。
 * 目录跟着项目走：换机器、换克隆路径都不需要任何配置。
 */
export const DEVSTACK_DIR = join(ROOT, '.devstack')

/** 路径是否全部由 ASCII 字符组成（PostgreSQL initdb 的硬要求） */
export function isAsciiPath(value: string): boolean {
  return !/[^\x20-\x7E]/.test(value)
}

/**
 * 返回阻止启动的原因；路径可用时返回空字符串。
 *
 * zonky 便携版 PostgreSQL 在非 ASCII 路径下 initdb 会报
 * `FATAL: invalid byte sequence for encoding "UTF8"`。与其装一半失败，
 * 不如启动前直接告诉用户把项目移到纯 ASCII 路径。
 */
export function devstackPathError(): string {
  if (isAsciiPath(DEVSTACK_DIR)) return ''
  return (
    '开发栈目录含非 ASCII 字符，PostgreSQL 无法在该路径初始化，已停止启动：\n' +
    '  ' + DEVSTACK_DIR + '\n' +
    '请把项目移到纯 ASCII 路径（例如 D:\\Projects\\sub2api-web）。'
  )
}

export function assertDevstackPath(): void {
  const message = devstackPathError()
  if (message) throw new Error(message)
}

/**
 * 是否进入 Setup（安装向导）模式。
 *
 * 只在「后端尚未初始化」时有意义：STACK_SETUP=1 时首次启动不自动建号，
 * 后端停在 /setup 等开发者自己完成初始化；已初始化的库不受影响。
 * 接受 1 / true / yes / on（大小写不敏感），其余一律视为关闭。
 */
export function wantsSetup(): boolean {
  const raw = String(process.env.STACK_SETUP || '').trim().toLowerCase()
  return ['1', 'true', 'yes', 'on'].includes(raw)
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

/**
 * 固定端口契约：不与系统服务（5432/6379）冲突，冲突即报错不接管。
 * 前端端口不在其中——`bun dev` 是原生 vite，端口在 vite.config.ts 里配（3000），
 * 被占用时 Vite 自行顺延，以启动输出为准。
 */
export const PORTS = {
  backend: 8891,
  postgres: 55432,
  redis: 56379,
  /** 本地模型上游桩（给 USD 演示用户造真实用量，见 mock-upstream.ts） */
  mock: 18080,
}

export type PortName = keyof typeof PORTS

export function getPort(name: PortName): number {
  return PORTS[name]
}

/**
 * Vite 的代理目标默认指向本次启动的本地后端。
 *
 * 端口由 PORTS 固定，但 vite.config.ts 的兜底是上游遗留的 8080：不注入目标时，
 * 开发栈全程显示就绪，页面却一路 ECONNREFUSED。.env 或进程环境里显式配置了
 * VITE_DEV_PROXY_TARGET（例如指向远程后端）时，配置始终优先。
 */
const configuredProxyTarget = String(fileEnv.VITE_DEV_PROXY_TARGET || process.env.VITE_DEV_PROXY_TARGET || '').trim()
if (!configuredProxyTarget) process.env.VITE_DEV_PROXY_TARGET = 'http://127.0.0.1:' + PORTS.backend
