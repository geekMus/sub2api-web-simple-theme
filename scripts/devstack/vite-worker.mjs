/**
 * scripts/devstack/vite-worker.mjs —— vite dev server 子进程
 *
 * 由 frontend.mjs 启动；监听首个可用端口后经 IPC 回报，收到 'stop' 或
 * IPC 断开时优雅关闭。端口占用时依次顺延（最多 100 个）。
 */

import { createServer } from 'vite'
import { ROOT } from './paths.mjs'
import { isPortBusy } from './util.mjs'

let server
let stopping = false
let closed

function stop() {
  stopping = true
  if (!server) return
  closed ??= server.close().catch(fail).finally(() => {
    if (process.connected) process.disconnect()
  })
  return closed
}

process.on('message', (message) => { if (message === 'stop') void stop() })
process.once('disconnect', () => { void stop() })

function fail(error) {
  console.error(error)
  process.exitCode = 1
}

async function listenFrom(firstPort) {
  for (let port = firstPort; port <= Math.min(firstPort + 99, 65535); port += 1) {
    if (stopping) return
    // Windows 上通配地址可能与单独的回环监听共存，先检查避免访问到别人的服务
    const loopbacks = await Promise.all(['127.0.0.1', '::1'].map((host) => isPortBusy(port, host)))
    if (loopbacks.some(Boolean)) continue
    if (stopping) return
    try {
      await server.listen(port)
      return
    } catch (error) {
      if (error.code !== 'EADDRINUSE' && error.message !== 'Port ' + port + ' is already in use') throw error
    }
  }
  throw new Error('从端口 ' + firstPort + ' 起没有找到可用的前端端口')
}

try {
  const firstPort = Number(process.argv[2])
  server = await createServer({ root: ROOT, server: { port: firstPort, strictPort: true } })
  if (!stopping) await listenFrom(firstPort)
  if (stopping || !process.connected) {
    await stop()
  } else {
    process.send({ port: server.httpServer.address().port })
  }
} catch (error) {
  fail(error)
  if (server) await stop()
  else if (process.connected) process.disconnect()
}
