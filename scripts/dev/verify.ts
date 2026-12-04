#!/usr/bin/env bun
/**
 * 全量验收：所有用户端页面 × 暗/亮 × 桌面/移动
 * 用法: bun scripts/dev/verify.ts "/dashboard,/keys" [--themes=dark,light] [--sizes=1440x900,390x844]
 * 输出: 每页的关键指标 + 截图到 .tmp-shots/verify/
 * 退出码: 0 = 全部正常；1 = 有横向溢出或 console 错误；2 = 找不到 msedge.exe
 * Edge 路径可用 EDGE_PATH 覆盖（默认 C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe）
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, rmSync, existsSync, readdirSync } from 'node:fs'
import path from 'node:path'

/** 无头 Edge 路径：可用 EDGE_PATH 覆盖（与 scripts/dev/shot.ts 同口径） */
const EDGE_PATH = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

/** 一页的巡检结果 */
interface ReportRow {
  route: string
  theme: string
  width: number
  ovf?: boolean
  sw?: number
  iw?: number
  len: number
  title?: string
  errs: string[]
}

/** 页面内取到的关键指标 */
interface PageMeta {
  ovf?: boolean
  sw?: number
  iw?: number
  len: number
  title?: string
}

/** session.json 的形状 */
interface Session {
  token?: string
  user?: Record<string, unknown>
}

/** CDP 待完成调用 */
interface Pending {
  resolve: (value: Record<string, unknown>) => void
}

const routes = (process.argv[2] || '').split(',').filter(Boolean)
const arg = (name: string, fallback: string): string => {
  const hit = process.argv.find((a) => a.startsWith('--' + name + '='))
  return hit ? hit.split('=')[1] : fallback
}
const themes = arg('themes', 'dark,light').split(',')
const sizes: number[][] = arg('sizes', '1440x900,390x844').split(',').map((s) => s.split('x').map(Number))
const prefix = arg('prefix', '')

// 临时 profile 落在项目内（.gitignore 已覆盖 .tmp-edge-profile/），不再写到系统盘 Temp：
// 每个 profile 约 50-120MB / 1700 个文件，落在 C 盘会快速堆积。
const PROFILE_ROOT = path.join(process.cwd(), '.tmp-edge-profile')
mkdirSync(PROFILE_ROOT, { recursive: true })
// 先清掉上次异常退出（崩溃 / 被 kill）遗留的 profile
for (const name of readdirSync(PROFILE_ROOT)) {
  try { rmSync(path.join(PROFILE_ROOT, name), { recursive: true, force: true }) } catch { /* ignore */ }
}
const prof = mkdtempSync(path.join(PROFILE_ROOT, 'edge-verify-'))
const port = 12500 + Math.floor(Math.random() * 60)
if (!existsSync(EDGE_PATH)) {
  console.error('[verify] 找不到 msedge.exe: ' + EDGE_PATH + '（可用 EDGE_PATH 环境变量覆盖）')
  process.exit(2)
}
const p = spawn(EDGE_PATH, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore', windowsHide: true })
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// 退出清理：正常结束、抛异常、Ctrl+C 三条路径都要杀掉 Edge 并删掉 profile。
const sleepSync = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
let cleaned = false
function cleanup(): void {
  if (cleaned) return
  cleaned = true
  try { p.kill() } catch { /* ignore */ }
  for (let i = 0; i < 20; i++) {
    try { rmSync(prof, { recursive: true, force: true }) } catch { /* ignore */ }
    if (!existsSync(prof)) return
    sleepSync(100) // Edge 退出后文件句柄可能短暂占用，稍后重试
  }
  console.error('[verify] 警告: 临时 profile 未完全清理: ' + prof)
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
    if (pg && pg.webSocketDebuggerUrl) { ws = pg.webSocketDebuggerUrl; break }
  } catch { /* Edge 还没起来 */ }
  await sleep(200)
}
const sock = new WebSocket(ws as string)
let id = 0
const pend = new Map<number, Pending>()
let errs: string[] = []
await new Promise((r) => sock.addEventListener('open', r))
sock.addEventListener('message', (e) => {
  const m = JSON.parse(String(e.data)) as { id?: number; method?: string; result?: Record<string, unknown>; params?: Record<string, unknown> }
  if (m.id && pend.has(m.id)) { (pend.get(m.id) as Pending).resolve(m.result || {}); pend.delete(m.id) }
  else if (m.method === 'Runtime.exceptionThrown') {
    const params = m.params as { exceptionDetails?: { exception?: { description?: string } } } | undefined
    errs.push(String(params?.exceptionDetails?.exception?.description || '').slice(0, 160))
  }
  else if (m.method === 'Runtime.consoleAPICalled' && (m.params as { type?: string } | undefined)?.type === 'error') {
    const args = ((m.params as { args?: Array<{ value?: unknown; description?: string }> }).args || [])
    errs.push(args.map((a) => (a.value ?? a.description ?? '')).join(' ').slice(0, 160))
  }
})
const send = (method: string, params: Record<string, unknown> = {}) =>
  new Promise<Record<string, unknown>>((r) => { const i = ++id; pend.set(i, { resolve: r }); sock.send(JSON.stringify({ id: i, method, params })) })
const ev = async (expr: string) => {
  const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
  return res as { result?: { value?: unknown } }
}

await send('Page.enable')
await send('Runtime.enable')

let sess: Session | null = null
try { sess = JSON.parse(readFileSync('.tmp-shots/session.json', 'utf8')) as Session } catch { /* 没有登录态就跑匿名 */ }

mkdirSync('.tmp-shots/verify', { recursive: true })
const report: ReportRow[] = []

for (const theme of themes) {
  for (const [width, height] of sizes) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 })
    await send('Page.navigate', { url: 'http://localhost:3000/' })
    await sleep(900)
    await ev("localStorage.setItem('theme','" + theme + "');1")
    if (sess) await ev("localStorage.setItem('auth_token'," + JSON.stringify(sess.token) + ");localStorage.setItem('auth_user',JSON.stringify(" + JSON.stringify(sess.user) + "));localStorage.setItem('token_expires_at',String(Date.now()+86400000));1")

    for (const route of routes) {
      errs = []
      await send('Page.navigate', { url: 'http://localhost:3000' + route })
      await sleep(2400)
      const m = await ev("(()=>{const d=document.documentElement;const b=document.body;const t=b.innerText.trim();const hero=b.querySelector('h1')?.innerText||'';return JSON.stringify({ovf:d.scrollWidth>innerWidth+2,sw:d.scrollWidth,iw:innerWidth,len:t.length,title:hero.replace(/\\s+/g,' ').slice(0,40)})})()")
      const meta = JSON.parse(String(m.result?.value || '{}')) as PageMeta
      const name = (prefix ? prefix + '-' : '') + theme + '-' + width + '-' + (route.replace(/\//g, '_').replace(/^_/, '') || 'root')
      const shot = await send('Page.captureScreenshot', { format: 'png' })
      writeFileSync('.tmp-shots/verify/' + name + '.png', Buffer.from(String(shot.data), 'base64'))
      report.push({ route, theme, width, ...meta, errs: errs.slice(0, 2) })
    }
  }
}

const bad = report.filter((r) => r.ovf || (r.errs && r.errs.length))
console.log(JSON.stringify({ total: report.length, bad: bad.length, issues: bad, thin: report.filter((r) => r.len < 120).map((r) => r.route + '@' + r.theme + '/' + r.width) }, null, 1))
if (bad.length > 0) console.error('[verify] 发现 ' + bad.length + ' 个异常页面（横向溢出或 console 错误），退出码 1')
sock.close()
process.exit(bad.length > 0 ? 1 : 0) // 'exit' 钩子负责杀 Edge + 删 profile
