/**
 * scripts/devstack/ports.mjs —— 端口检查
 *
 * 后端栈端口固定（8080 / 55432 / 56379），被占用就报错，不接管外部进程。
 * 前端从 3000 起由 vite 自行顺延，实际端口以启动输出为准。
 */

import { createServer } from 'node:net'
import { PORTS } from './paths.ts'
import type { PortName } from './paths.ts'
import { isClusterRunning } from './postgres.ts'
import { isPortBusy } from './util.ts'

const SERVICES = { postgres: 'PostgreSQL', redis: 'Redis', mock: 'Mock 上游', backend: '后端' }

async function assertPortFree(port: number, service: string): Promise<void> {
  if (await isPortBusy(port)) throw new Error(service + ' 固定端口 ' + port + ' 已被占用，请先关闭占用该端口的服务')
  const probe = createServer((socket) => socket.destroy())
  // 只关心完成：close 的回调成功时无参、失败时带 Error，原样 resolve
  await new Promise<unknown>((resolve, reject) => {
    probe.once('error', (error: NodeJS.ErrnoException) => {
      reject(new Error(service + ' 固定端口 ' + port + ' 无法监听：' + (error.code === 'EADDRINUSE' ? '端口已被占用' : error.message)))
    })
    probe.listen({ host: '127.0.0.1', port, exclusive: true }, () => probe.close(resolve))
  })
}

/** 后端栈启动前的端口检查（含数据目录里仍在运行的旧集群） */
export async function assertStackPortsFree({ backend = true }: { backend?: boolean } = {}): Promise<void> {
  const checks = await Promise.allSettled(Object.entries(SERVICES)
    .filter(([name]) => backend || name !== 'backend')
    // SERVICES 的键就是 PORTS 的键（Object.entries 会把键放宽成 string）
    .map(([name, label]) => assertPortFree(PORTS[name as PortName], label)))
  const failures = checks.filter((result): result is PromiseRejectedResult => result.status === 'rejected')
  if (failures.length) throw new Error(failures.map((result) => result.reason.message).join('；'))
  if (await isClusterRunning()) throw new Error('当前开发栈的 PostgreSQL 集群仍在运行，请先关闭该实例（bun devstack stop）')
}

/** 前端起始端口（CLI --port 可覆盖；vite 自行顺延） */
/** override 原样来自 CLI（mri 的值可能是 string / boolean / string[]），这里用 Number() 归一并校验 */
export function getFrontendPort(override?: unknown): number {
  const value = override || PORTS.frontend
  const port = Number(value)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('前端端口必须是 1 到 65535 的整数')
  }
  return port
}
