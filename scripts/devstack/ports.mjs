import { createServer } from 'node:net'
import { DEFAULT_PORTS, PATHS } from './paths.mjs'
import { isClusterRunning } from './postgres.mjs'
import { isPortBusy, readJson } from './util.mjs'

const services = { postgres: 'PostgreSQL', redis: 'Redis', backend: '后端' }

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

/** 旧版可能留下脱离启动命令的进程。数据目录和历史端口仅用于拒绝启动，不用于结束进程。 */
export async function assertNoLegacyServices() {
  if (await isClusterRunning()) throw new Error('当前开发栈的 PostgreSQL 集群仍在运行，请先关闭该实例')
  const previous = readJson(PATHS.portsFile, {}) || {}
  await Promise.all(Object.entries(services).map(async ([name, label]) => {
    const port = Number(previous[name])
    if (Number.isInteger(port) && port > 0 && port <= 65535 && await isPortBusy(port)) {
      throw new Error(label + ' 的旧版开发栈端口 ' + port + ' 仍被占用，请先关闭占用该端口的服务')
    }
  }))
}

export async function assertBackendPortsFree({ backend = true } = {}) {
  const checks = await Promise.allSettled(Object.entries(services)
    .filter(([name]) => backend || name !== 'backend')
    .map(([name, label]) => assertPortFree(DEFAULT_PORTS[name], label)))
  const failures = checks.filter((result) => result.status === 'rejected')
  if (failures.length) throw new Error(failures.map((result) => result.reason.message).join('；'))
  await assertNoLegacyServices()
}

/**
 * 前端端口。固定 3000（或 CLI 传参覆盖），**不读环境变量**——
 * 端口是开发栈的固定契约，要换用 pnpm dev:frontend --port <端口>。
 * Vite 自行监听并顺延，避免探测空闲端口与实际监听之间的竞争。
 */
export function getFrontendPort(override) {
  const value = override || DEFAULT_PORTS.frontend
  const port = Number(value)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('前端端口必须是 1 到 65535 的整数')
  }
  return port
}
