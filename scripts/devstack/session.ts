/**
 * scripts/devstack/session.ts —— 会话互斥与远程停止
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
      // 先让应答真正刷出去再触发停止：onStop 会进入收尾并 destroy 本连接，
      // 同步触发会把还没发完的应答一起截断，客户端只能看到半截 JSON。
      socket.end(JSON.stringify({ id, stopping }) + '\n', () => {
        // stopping 只在 onStop 存在时为 true
        if (stopping) onStop!()
      })
    })
  })
  const listen = () =>
    new Promise<void>((resolve, reject) => {
      const onError = (err: Error) => {
        server.removeListener('error', onError)
        reject(err)
      }
      server.once('error', onError)
      server.listen(endpoint, () => {
        server.removeListener('error', onError)
        resolve()
      })
    })

  const label = '后端开发栈'
  const stopHint = 'bun run devstack:stop'

  try {
    try {
      await listen()
    } catch (error) {
      // 不能靠错误码判断「被占用」：Windows 下管道被占时 Node 报 EADDRINUSE，
      // 但 Bun（1.3.x）错报成 ERR_INVALID_ARG_TYPE，原始信息只有一句
      // 「Failed to listen at \\.\pipe\…」，既看不出是谁占的、也不告诉用户怎么办。
      // 所以无论报什么码，都直接去连一下那个管道，用「有没有人应答」来区分：
      //   连得上 → 真有会话在跑；连不上 → 上次异常退出留下的残留管道。
      const active = await querySession(endpoint, 'status').catch(() => null)
      if (active) {
        throw new Error(
          label + '已有会话在运行（会话 ' + active.id.slice(0, 8) + (active.stopping ? '，正在停止' : '') + '）。\n' +
            '  同一工作区同一时刻只能跑一个。请先在那个终端按 Ctrl+C，或执行：' + stopHint,
        )
      }
      // 残留管道：Windows 上进程被强杀后管道不会立刻消失，通常几百毫秒内系统会回收。
      // 等一下再试一次；还不行就给用户明确指引。
      await delay(600)
      try {
        await listen()
      } catch (retryError) {
        const code = (retryError as NodeJS.ErrnoException).code ?? ''
        throw new Error(
          label + '的会话管道被占用，但没有会话应答——多半是上一次异常退出（强杀 / 崩溃）留下的残留。\n' +
            '  管道：' + endpoint + (code ? '\n  系统错误：' + code : '') + '\n' +
            '  处理：等几秒后重跑；若反复出现，确认没有残留的 bun / node / postgres / redis / sub2api 进程后再试。',
        )
      }
    }
  } catch (error) {
    // listen 失败时 server 可能还挂着，别让它泄漏到进程退出
    server.close()
    throw error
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
      // ENOENT / ECONNREFUSED：管道不存在或没人监听 → 没有会话
      // EPIPE / ECONNRESET：连上了但对端在应答前被销毁 → 会话正在退出，同样视为没有会话。
      // 退出流程会 destroy 掉所有连接，等待停止时每 150ms 轮询一次 status，
      // 必然会撞上这个窗口；把它当错误抛出去会让 devstack:stop 以退出码 1 收场。
      if (error.code === 'ENOENT' || error.code === 'ECONNREFUSED' || error.code === 'EPIPE' || error.code === 'ECONNRESET') resolve(null)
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
