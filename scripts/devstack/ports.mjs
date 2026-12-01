/**
 * scripts/devstack/ports.mjs —— 端口检查
 *
 * 后端栈端口固定（8080 / 55432 / 56379），被占用就报错，不接管外部进程。
 * 前端从 3000 起由 vite 自行顺延，实际端口以启动输出为准。
 */

import { createServer } from 'node:net'
import { PORTS } from './paths.mjs'
import { isClusterRunning } from './postgres.mjs'
import { isPortBusy } from './util.mjs'

const SERVICES = { postgres: 'PostgreSQL', redis: 'Redis', backend: '后端' }

async function assertPortFree(port, service) {
  if (await isPortBusy(port)) throw new Error(service + ' 固定端口 ' + port + ' 已被占用，请先关闭占用该端口的服务')
  const probe = createServer((socket) => socket.destroy())
  await new Promise((resolve, reject) => {
    probe.once('error', (error) => {
      reject(new Error(service + ' 固定端口 ' + port + ' 无法监听：' + (error.code === 'EADDRINUSE' ? '端口已被占用' : error.message)))
    })
    probe.listen({ host: '127.0.0.1', port, exclusive: true }, () => probe.close(resolve))
  })
}

/** 后端栈启动前的端口检查（含数据目录里仍在运行的旧集群） */
export async function assertStackPortsFree({ backend = true } = {}) {
  const checks = await Promise.allSettled(Object.entries(SERVICES)
    .filter(([name]) => backend || name !== 'backend')
    .map(([name, label]) => assertPortFree(PORTS[name], label)))
  const failures = checks.filter((result) => result.status === 'rejected')
  if (failures.length) throw new Error(failures.map((result) => result.reason.message).join('；'))
  if (await isClusterRunning()) throw new Error('当前开发栈的 PostgreSQL 集群仍在运行，请先关闭该实例（pnpm devstack stop）')
}

/** 前端起始端口（CLI --port 可覆盖；vite 自行顺延） */
export function getFrontendPort(override) {
  const value = override || PORTS.frontend
  const port = Number(value)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('前端端口必须是 1 到 65535 的整数')
  }
  return port
}
