#!/usr/bin/env bun
/**
 * 视觉基线比对：截图 → 算哈希 → 和基线比，只报告「哪些组合变了」。
 *
 * 用途：回归检查时不需要人/模型逐张看图。输出是几十 token 的 JSON，
 * 只有 changed 里的组合才值得进一步用断言或肉眼确认。
 *
 * 用法:
 *   bun scripts/dev/visual-diff.ts --pages=/dashboard,/keys --themes=light,dark
 *   bun scripts/dev/visual-diff.ts --pages=/usage --update        # 更新基线
 *
 * 选项:
 *   --pages  逗号分隔的路由，默认 /
 *   --themes 默认 light,dark
 *   --sizes  默认 1920x1080
 *   --baseline 基线目录，默认 .tmp-shots/visual-baseline
 *   --update 重新生成基线（写 PNG + hashes.json）
 *   --wait   每页等待毫秒，默认 2400
 *
 * 退出码: 0 = 无变化；1 = 有变化；2 = 环境问题
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const EDGE_PATH = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const arg = (name: string, fallback: string): string => {
  const hit = process.argv.find((a) => a.startsWith('--' + name + '='))
  return hit ? hit.split('=').slice(1).join('=') : fallback
}
const pages = arg('pages', '/').split(',').filter(Boolean)
const themes = arg('themes', 'light,dark').split(',')
const sizes = arg('sizes', '1920x1080').split(',').map((s) => s.split('x').map(Number))
const baselineDir = arg('baseline', '.tmp-shots/visual-baseline')
const wait = Number(arg('wait', '2400'))
const update = process.argv.includes('--update')

if (!existsSync(EDGE_PATH)) {
  console.error('[visual-diff] 找不到 msedge.exe: ' + EDGE_PATH + '（可用 EDGE_PATH 覆盖）')
  process.exit(2)
}

interface Session { token?: string; user?: Record<string, unknown> }
interface Pending { resolve: (value: Record<string, unknown>) => void }
interface Hashes { [key: string]: string }

const PROFILE_ROOT = path.join(process.cwd(), '.tmp-edge-profile')
mkdirSync(PROFILE_ROOT, { recursive: true })
for (const name of readdirSync(PROFILE_ROOT)) {
  try { rmSync(path.join(PROFILE_ROOT, name), { recursive: true, force: true }) } catch { /* ignore */ }
}
const prof = mkdtempSync(path.join(PROFILE_ROOT, 'edge-visual-'))
const port = 12900 + Math.floor(Math.random() * 60)
const child = spawn(EDGE_PATH, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore', windowsHide: true })
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const sleepSync = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

let cleaned = false
function cleanup(): void {
  if (cleaned) return
  cleaned = true
  try { child.kill() } catch { /* ignore */ }
  for (let i = 0; i < 20; i++) {
    try { rmSync(prof, { recursive: true, force: true }) } catch { /* ignore */ }
    if (!existsSync(prof)) return
    sleepSync(100)
  }
}
process.on('exit', cleanup)
process.on('uncaughtException', (e) => { console.error(e); process.exit(1) })
process.on('unhandledRejection', (e) => { console.error(e); process.exit(1) })
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(130))

let ws: string | null = null
for (let i = 0; i < 80; i++) {
  try {
    const list = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()) as Array<{ type?: string; webSocketDebuggerUrl?: string }>
    const pg = list.find((t) => t.type === 'page')
    if (pg?.webSocketDebuggerUrl) { ws = pg.webSocketDebuggerUrl; break }
  } catch { /* 还没起来 */ }
  await sleep(200)
}
if (!ws) { console.error('[visual-diff] 无法连接无头 Edge'); process.exit(2) }

const sock = new WebSocket(ws)
let seq = 0
const pend = new Map<number, Pending>()
await new Promise((r) => sock.addEventListener('open', r))
sock.addEventListener('message', (e) => {
  const m = JSON.parse(String(e.data)) as { id?: number; result?: Record<string, unknown> }
  if (m.id && pend.has(m.id)) { pend.get(m.id)!.resolve(m.result || {}); pend.delete(m.id) }
})
const send = (method: string, params: Record<string, unknown> = {}) =>
  new Promise<Record<string, unknown>>((r) => { const i = ++seq; pend.set(i, { resolve: r }); sock.send(JSON.stringify({ id: i, method, params })) })
const ev = async (expr: string) => {
  const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
  return (res as { result?: { value?: unknown } }).result?.value
}

await send('Page.enable')
await send('Runtime.enable')

let sess: Session | null = null
try { sess = JSON.parse(readFileSync('.tmp-shots/session.json', 'utf8')) as Session } catch { /* 匿名 */ }

const hashesPath = path.join(baselineDir, 'hashes.json')
let baseline: Hashes = {}
try { baseline = JSON.parse(readFileSync(hashesPath, 'utf8')) as Hashes } catch { /* 首次运行没有基线 */ }

const same: string[] = []
const changed: string[] = []
const added: string[] = []
const nextHashes: Hashes = {}

for (const theme of themes) {
  for (const [width, height] of sizes) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 })
    await send('Page.navigate', { url: 'http://localhost:3000/' })
    await sleep(900)
    await ev("localStorage.setItem('theme'," + JSON.stringify(theme) + ");1")
    if (sess?.token) {
      await ev('localStorage.setItem("auth_token",' + JSON.stringify(sess.token) + ');localStorage.setItem("auth_user",JSON.stringify(' + JSON.stringify(sess.user ?? {}) + '));localStorage.setItem("token_expires_at",String(Date.now()+86400000));1')
    }
    for (const page of pages) {
      await send('Page.navigate', { url: 'http://localhost:3000' + page })
      await sleep(wait)
      const shot = await send('Page.captureScreenshot', { format: 'png' })
      const data = String(shot.data || '')
      const key = (page.replace(/\//g, '_').replace(/^_/, '') || 'root') + '@' + theme + '-' + width
      const hash = createHash('sha256').update(Buffer.from(data, 'base64')).digest('hex')
      nextHashes[key] = hash
      if (!baseline[key]) added.push(key)
      else if (baseline[key] !== hash) changed.push(key)
      else same.push(key)
      if (update) {
        mkdirSync(baselineDir, { recursive: true })
        writeFileSync(path.join(baselineDir, key + '.png'), Buffer.from(data, 'base64'))
      }
    }
  }
}

sock.close()

if (update) {
  mkdirSync(baselineDir, { recursive: true })
  writeFileSync(hashesPath, JSON.stringify(nextHashes, null, 2) + '\n', 'utf8')
  console.log(JSON.stringify({ updated: Object.keys(nextHashes).length, dir: baselineDir }))
  process.exit(0)
}

const removed = Object.keys(baseline).filter((k) => !(k in nextHashes))
const out = { total: same.length + changed.length + added.length, same: same.length, changed, added, removed }
console.log(JSON.stringify(out))
if (changed.length || added.length) console.error('[visual-diff] 有变化：' + [...changed, ...added].join(', '))
process.exit(changed.length || added.length ? 1 : 0)
