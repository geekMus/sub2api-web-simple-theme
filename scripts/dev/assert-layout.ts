#!/usr/bin/env bun
/**
 * 布局断言：用数字回答「改对了没有」，替代整屏截图读图。
 *
 * 一张 1920×1080 截图的视觉 token 约 2700，而一次断言只输出几十 token 的 JSON。
 * 凡是布局、溢出、列数、可见性这类问题，优先用本脚本断言；只有配色、字重、留白
 * 观感才需要真的看图。
 *
 * 用法:
 *   bun scripts/dev/assert-layout.ts --url=/usage [--theme=light] [--width=1920] [--height=1080] \
 *     --assert="no-h-overflow" \
 *     --assert=".chart--endpoint .distribution-layout@cols=2" \
 *     --assert=".distribution-table-head@height<=48" \
 *     --assert=".chart--endpoint .distribution-table-scroll@count=1"
 *
 * 断言语法: <选择器>@<属性><比较符><值>
 *   cols        grid-template-columns 的列数          例 @cols=2
 *   count       匹配元素个数                          例 @count=1
 *   visible     是否可见（有尺寸且未隐藏）            例 @visible=true
 *   width/height 元素尺寸（px）                       例 @height<=48
 *   scrollLeft  横向滚动位置                          例 @scrollLeft=0
 *   scrollTop   纵向滚动位置                          例 @scrollTop=0
 *   特殊断言:   no-h-overflow（document.scrollWidth <= innerWidth + 2）
 *
 * 输出: 一行 JSON {pass, fail, details}；失败时退出码 1。
 * 有登录态时读 .tmp-shots/session.json（同 verify.ts 口径）。
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs'
import path from 'node:path'

const EDGE_PATH = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

const arg = (name: string, fallback: string): string => {
  const hit = process.argv.find((a) => a.startsWith('--' + name + '='))
  return hit ? hit.split('=').slice(1).join('=') : fallback
}

const url = arg('url', '/')
const theme = arg('theme', 'light')
const width = Number(arg('width', '1920'))
const height = Number(arg('height', '1080'))
const wait = Number(arg('wait', '2400'))
const asserts = process.argv.filter((a) => a.startsWith('--assert=')).map((a) => a.slice('--assert='.length))

if (!asserts.length) {
  console.error('[assert] 至少给一个 --assert="<选择器>@<属性><比较符><值>" 或 --assert="no-h-overflow"')
  process.exit(2)
}
if (!existsSync(EDGE_PATH)) {
  console.error('[assert] 找不到 msedge.exe: ' + EDGE_PATH + '（可用 EDGE_PATH 环境变量覆盖）')
  process.exit(2)
}

interface Session { token?: string; user?: Record<string, unknown> }
interface Pending { resolve: (value: Record<string, unknown>) => void }
interface Detail { assert: string; ok: boolean; expected: string; actual: string }

const PROFILE_ROOT = path.join(process.cwd(), '.tmp-edge-profile')
mkdirSync(PROFILE_ROOT, { recursive: true })
for (const name of readdirSync(PROFILE_ROOT)) {
  try { rmSync(path.join(PROFILE_ROOT, name), { recursive: true, force: true }) } catch { /* ignore */ }
}
const prof = mkdtempSync(path.join(PROFILE_ROOT, 'edge-assert-'))
const port = 12700 + Math.floor(Math.random() * 60)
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
  } catch { /* Edge 还没起来 */ }
  await sleep(200)
}
if (!ws) { console.error('[assert] 无法连接无头 Edge'); process.exit(2) }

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
await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 })

let sess: Session | null = null
try { sess = JSON.parse(readFileSync('.tmp-shots/session.json', 'utf8')) as Session } catch { /* 匿名 */ }

await send('Page.navigate', { url: 'http://localhost:3000/' })
await sleep(900)
await ev("localStorage.setItem('theme'," + JSON.stringify(theme) + ");1")
if (sess?.token) {
  await ev('localStorage.setItem("auth_token",' + JSON.stringify(sess.token) + ');localStorage.setItem("auth_user",JSON.stringify(' + JSON.stringify(sess.user ?? {}) + '));localStorage.setItem("token_expires_at",String(Date.now()+86400000));1')
}
await send('Page.navigate', { url: 'http://localhost:3000' + url })
await sleep(wait)

const details: Detail[] = []
for (const rule of asserts) {
  if (rule === 'no-h-overflow') {
    const v = await ev('JSON.stringify({sw:document.documentElement.scrollWidth,iw:window.innerWidth})') as string
    const m = JSON.parse(v) as { sw: number; iw: number }
    details.push({ assert: rule, ok: m.sw <= m.iw + 2, expected: '<=' + (m.iw + 2), actual: String(m.sw) })
    continue
  }
  const at = rule.lastIndexOf('@')
  if (at < 0) { details.push({ assert: rule, ok: false, expected: '合法语法', actual: '缺少 @' }); continue }
  const selector = rule.slice(0, at)
  const spec = rule.slice(at + 1)
  const m = /^(cols|count|visible|width|height|scrollLeft|scrollTop)(<=|>=|=)(.+)$/.exec(spec)
  if (!m) { details.push({ assert: rule, ok: false, expected: '合法属性', actual: spec }); continue }
  const [, prop, op, expected] = m
  const expr = '(() => { const els = document.querySelectorAll(' + JSON.stringify(selector) + '); if (!els.length) return JSON.stringify({missing:true}); const el = els[0]; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); let v; if (' + JSON.stringify(prop) + ' === "cols") v = cs.gridTemplateColumns.split(" ").filter(Boolean).length; else if (' + JSON.stringify(prop) + ' === "count") v = els.length; else if (' + JSON.stringify(prop) + ' === "visible") v = (r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"); else if (' + JSON.stringify(prop) + ' === "width") v = Math.round(r.width); else if (' + JSON.stringify(prop) + ' === "height") v = Math.round(r.height); else if (' + JSON.stringify(prop) + ' === "scrollLeft") v = Math.round(el.scrollLeft); else v = Math.round(el.scrollTop); return JSON.stringify({v}) })()'
  const raw = await ev(expr) as string
  const parsed = JSON.parse(raw || '{}') as { v?: unknown; missing?: boolean }
  if (parsed.missing) { details.push({ assert: rule, ok: false, expected: '元素存在', actual: '未找到 ' + selector }); continue }
  const actual = String(parsed.v)
  const ok = op === '=' ? actual === expected : op === '<=' ? Number(actual) <= Number(expected) : Number(actual) >= Number(expected)
  details.push({ assert: rule, ok, expected: op + expected, actual })
}

sock.close()
const fail = details.filter((d) => !d.ok)
console.log(JSON.stringify({ url, theme, width, pass: details.length - fail.length, fail: fail.length, details: fail.map((d) => ({ assert: d.assert, expected: d.expected, actual: d.actual })) }))
if (fail.length) console.error('[assert] ' + fail.length + ' 条断言失败')
process.exit(fail.length ? 1 : 0)
