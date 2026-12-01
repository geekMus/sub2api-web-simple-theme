/**
 * scripts/devstack/frontend.mjs —— Vite 前端（独立子进程）
 *
 * vite 跑在 vite-worker.mjs 子进程里：主进程收尾时发 IPC 'stop' 让它优雅关闭，
 * 超时兜底杀进程树。端口从 3000 起自动顺延，实际端口由 worker 回报。
 */

import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { ROOT } from './paths.mjs'
import { terminateProcessTree } from './process.mjs'

const worker = fileURLToPath(new URL('./vite-worker.mjs', import.meta.url))

/**
 * vite worker 用 **Node** 跑，不跟着启动器的运行时走（启动器本身是 bun）。
 * vite 7 + vite-plugin-checker（它会再 spawn vue-tsc）在 Node 下是官方验证过的链路；
 * bun 跑 vite 能起，但 checker 的 worker 通信偶有兼容问题，不值得冒这个险。
 * 开发机没装 node 时退回 process.execPath（即 bun），功能一致只是没那层保险。
 */
function viteRuntime() {
  if (process.env.DEVSTACK_VITE_RUNTIME) return process.env.DEVSTACK_VITE_RUNTIME
  if (!process.execPath.toLowerCase().includes('bun')) return process.execPath
  return 'node'
}

export function startFrontend(port, { signal, onOutput, onExit }) {
  signal.throwIfAborted()
  const child = spawn(viteRuntime(), [worker, String(port)], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    detached: process.platform !== 'win32',
    windowsHide: true,
  })
  let stopping = false
  let exited = false
  let failure
  child.on('error', (error) => { failure = error })
  const closed = new Promise((resolve) => {
    child.once('close', (code, exitSignal) => {
      exited = true
      if (!stopping) onExit('frontend', code, exitSignal, failure)
      resolve()
    })
  })

  for (const [pipe, stream] of [[child.stdout, 'stdout'], [child.stderr, 'stderr']]) {
    createInterface({ input: pipe, crlfDelay: Infinity }).on('line', (line) => onOutput('frontend', line, stream))
  }

  const deadline = AbortSignal.any([signal, AbortSignal.timeout(60000)])
  const ready = once(child, 'message', { signal: deadline }).then(([message]) => {
    if (!Number.isInteger(message?.port)) throw new Error('Vite 未报告实际监听端口')
    return message.port
  }).catch((error) => {
    if (deadline.aborted) throw deadline.reason
    throw error
  })

  return {
    ready,
    async stop() {
      stopping = true
      if (child.connected) child.send('stop', () => {})
      await Promise.race([closed, delay(4000, null, { ref: false })])
      if (exited) return
      await terminateProcessTree(child)
      await Promise.race([closed, delay(4000, null, { ref: false })])
      if (!exited) throw new Error('Vite 进程未退出（PID ' + child.pid + '）')
    },
  }
}
