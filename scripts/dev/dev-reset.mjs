#!/usr/bin/env node
/**
 * scripts/dev/dev-reset.mjs —— 跨平台重置并启动前端开发服务器
 * ==========================================================
 *
 * 替代原来的 dev-reset.sh + kill-dev.ps1（两者依赖 bash / PowerShell，不跨平台）。
 *
 * 坑：vite 由 pnpm 的 node 子进程持有端口，只杀 vite 会留孤儿进程继续提供旧模块图，
 *     表现为「改了代码页面不变」。必须按端口查归属进程整棵杀掉，确认端口释放再启动。
 *
 * 用法：
 *   node scripts/dev/dev-reset.mjs              # 杀端口 + 起前端
 *   node scripts/dev/dev-reset.mjs --port 3001  # 指定端口
 *   node scripts/dev/dev-reset.mjs --no-start   # 只杀进程，不启动
 */

import { spawn } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const args = process.argv.slice(2)
const portArg = args.indexOf('--port')
const PORT = portArg !== -1 ? Number(args[portArg + 1]) : 3000
const NO_START = args.includes('--no-start')

/** 找到监听指定端口的进程 PID（跨平台） */
async function findListeners(port) {
  const { capture } = await import('../devstack/util.mjs')
  if (process.platform === 'win32') {
    const r = await capture('netstat', ['-ano'])
    const pids = new Set()
    for (const line of (r.stdout || '').split(/\r?\n/)) {
      if (!line.includes('LISTENING')) continue
      const cols = line.trim().split(/\s+/)
      if (cols.length < 5) continue
      const local = cols[1]
      if (local.endsWith(':' + port)) pids.add(Number(cols[cols.length - 1]))
    }
    return [...pids].filter((n) => Number.isFinite(n) && n > 0)
  }
  // macOS / Linux
  const r = await capture('lsof', ['-ti', 'tcp:' + port, '-sTCP:LISTEN'])
  return (r.stdout || '').split(/\r?\n/).map(Number).filter((n) => Number.isFinite(n) && n > 0)
}

/** 杀掉进程（含父进程，避免 pnpm 父进程留着端口） */
async function killTree(pid) {
  const { capture } = await import('../devstack/util.mjs')
  if (process.platform === 'win32') {
    await capture('taskkill', ['/F', '/T', '/PID', String(pid)])
  } else {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      /* 已退出 */
    }
  }
}

const listeners = await findListeners(PORT)
if (listeners.length === 0) {
  console.log('[dev-reset] 端口 ' + PORT + ' 未被占用')
} else {
  for (const pid of listeners) {
    console.log('[dev-reset] 终止进程 ' + pid + '（端口 ' + PORT + '）')
    await killTree(pid)
  }
  await new Promise((r) => setTimeout(r, 2000))
}

const stillBusy = (await findListeners(PORT)).length > 0
if (stillBusy) {
  console.error('[dev-reset] 端口 ' + PORT + ' 仍被占用，请手动检查')
  process.exit(1)
}

if (NO_START) {
  console.log('[dev-reset] 端口已释放（--no-start，未启动）')
  process.exit(0)
}

console.log('[dev-reset] 启动前端开发服务器…')
const child = spawn('npx', ['--yes', 'pnpm@10.15.0', 'dev'], {
  cwd: ROOT,
  stdio: 'inherit',
  shell: process.platform === 'win32',
})
child.on('close', (code) => process.exit(code ?? 0))
