/**
 * scripts/devstack/session.mjs —— 会话互斥与远程停止
 *
 * 同一工作区同一时刻只允许一个后端栈会话；独立前端按端口各占一个会话。
 * 维护命令（stop / reset）通过会话套接字请求持有者自行优雅退出。
 */

import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { createConnection, createServer } from 'node:net'
import type { Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { PATHS } from './paths.ts'

function address(name: string): string {
  const scope = name === 'stack' ? PATHS.devstack : PATHS.root + ':' + name
  const key = process.platform === 'win32' ? scope.toLowerCase() : scope
  const id = createHash('sha256').update(key).digest('hex').slice(0, 24)
  if (process.platform === 'win32') return '\\\\.\\pipe\\sub2api-dev-' + id
  if (process.platform === 'linux') return '\0sub2api-dev-' + process.getuid!() + '-' + id
  const dir = join(tmpdir(), 'sub2api-' + process.getuid!())
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  return join(dir, id + '.sock')
}

/** 独占会话；返回释放函数。已有会话时抛错。 */
/** 会话持有者对 status / stop 查询的应答 */
interface SessionInfo {
  id: string
  stopping: boolean
}

export async function openSession(name: string, onStop?: () => void): Promise<() => Promise<void>> {
  const id = randomUUID()
  const endpoint = address(name)
  const connections = new Set<Socket>()
  const server = createServer((socket: Socket) => {
    connections.add(socket)
    socket.once('close', () => connections.delete(socket))
    socket.on('error', () => {})
    socket.setTimeout(1000, () => socket.destroy())
    let request = ''
    socket.on('data', (chunk) => {
      request += chunk.toString('utf8')
      if (request.length > 16) return socket.destroy()
      if (!request.endsWith('\n')) return
      const stopping = request === 'stop\n' && Boolean(onStop)
      socket.end(JSON.stringify({ id, stopping }) + '\n')
      // stopping 只在 onStop 存在时为 true
      if (stopping) onStop!()
    })
  })
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(endpoint, () => {
        server.removeListener('error', reject)
        resolve()
      })
    })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error
    const active = await querySession(endpoint, 'status')
    if (!active && process.platform === 'darwin') {
      throw new Error('发现上次异常退出留下的会话套接字。确认开发服务已结束后，可以删除 ' + endpoint)
    }
    throw new Error(name === 'stack' ? '当前开发栈已有命令在运行，请先结束该会话（bun devstack stop）' : '该前端端口已有受管会话')
  }
  // 收尾：先销毁残余连接再 close，兜底超时，绝不拖住退出
  return () => new Promise<void>((resolve) => {
    let settled = false
    const done = () => { if (!settled) { settled = true; resolve() } }
    try {
      for (const socket of connections) socket.destroy()
      connections.clear()
      server.close(done)
    } catch {
      done()
    }
    setTimeout(done, 2000).unref?.()
  })
}

async function querySession(endpoint: string, command: string): Promise<SessionInfo | null> {
  return new Promise<SessionInfo | null>((resolve, reject) => {
    const socket = createConnection(endpoint)
    let response = ''
    socket.setTimeout(1500, () => socket.destroy(new Error('等待开发会话响应超时')))
    socket.once('connect', () => socket.write(command + '\n'))
    socket.on('data', (chunk) => { response += chunk.toString('utf8') })
    socket.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT' || error.code === 'ECONNREFUSED') resolve(null)
      else reject(error)
    })
    socket.once('end', () => {
      try {
        resolve(JSON.parse(response) as SessionInfo)
      } catch {
        reject(new Error('无法确认开发会话状态'))
      }
    })
  })
}

/** 请求当前会话停止并等它真的退出；没有会话返回 false */
export async function requestSessionStop(name: string): Promise<boolean> {
  const endpoint = address(name)
  const session = await querySession(endpoint, 'stop')
  if (!session) return false
  if (!session.stopping) throw new Error('开发栈维护命令仍在运行，请等待它完成')

  const deadline = Date.now() + 45000
  while (Date.now() < deadline) {
    const current = await querySession(endpoint, 'status')
    if (current?.id !== session.id) return true
    await delay(150)
  }
  throw new Error('等待开发会话停止超时，请查看其终端输出')
}
