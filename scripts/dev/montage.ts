#!/usr/bin/env bun
/**
 * 拼图：把多张截图拼成一张网格图，一次读图覆盖多个「主题 × 尺寸」组合。
 *
 * 4 张 1920×1080 单独读约 10.8k token；拼成一张 2×2 后约 2.7k token。
 *
 * 用法:
 *   bun scripts/dev/montage.ts --out .tmp-shots/grid.png --cols 2 \
 *     .tmp-shots/light-1440.png .tmp-shots/dark-1440.png \
 *     .tmp-shots/light-390.png  .tmp-shots/dark-390.png
 *
 * 选项:
 *   --out    输出 PNG（必填）
 *   --cols   列数，默认 2
 *   --width  每个格子的图片宽度，默认 480
 *   --gap    格子间距，默认 12
 *   --label  是否在每张图下标文件名，默认开；--no-label 关闭
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const EDGE_PATH = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const arg = (name: string, fallback: string): string => {
  const hit = process.argv.find((a) => a.startsWith('--' + name + '='))
  if (hit) return hit.split('=').slice(1).join('=')
  // 同时支持 `--out x.png` 这种空格写法
  const idx = process.argv.indexOf('--' + name)
  const next = idx >= 0 ? process.argv[idx + 1] : undefined
  return next && !next.startsWith('--') ? next : fallback
}
const hasFlag = (name: string): boolean => process.argv.includes('--' + name)

const out = arg('out', '')
const cols = Math.max(1, Number(arg('cols', '2')))
const cellWidth = Math.max(80, Number(arg('width', '480')))
const gap = Math.max(0, Number(arg('gap', '12')))
const label = !hasFlag('no-label')
const images = process.argv.slice(2).filter((a) => !a.startsWith('--') && existsSync(a))

if (!out) { console.error('[montage] 缺少 --out'); process.exit(2) }
if (images.length === 0) { console.error('[montage] 没有可用的输入图片'); process.exit(2) }
if (!existsSync(EDGE_PATH)) { console.error('[montage] 找不到 msedge.exe: ' + EDGE_PATH); process.exit(2) }

const cells = images.map((file) => {
  const base64 = readFileSync(file).toString('base64')
  const ext = path.extname(file).toLowerCase() === '.jpg' ? 'jpeg' : 'png'
  const name = path.basename(file)
  const caption = label ? `<figcaption>${name}</figcaption>` : ''
  return `<figure class="cell"><img src="data:image/${ext};base64,${base64}" alt="">${caption}</figure>`
}).join('')

const html = `<!doctype html><meta charset="utf-8">
<style>
  :root { color-scheme: light; }
  body { margin: 0; padding: ${gap}px; background: #f4f5f7; font: 12px/1.4 -apple-system, "Segoe UI", sans-serif; }
  .grid { display: grid; grid-template-columns: repeat(${cols}, ${cellWidth}px); gap: ${gap}px; align-items: start; }
  .cell { margin: 0; background: #fff; border: 1px solid #dcdfe4; border-radius: 6px; overflow: hidden; }
  .cell img { display: block; width: 100%; height: auto; }
  figcaption { padding: 4px 8px; color: #55565c; border-top: 1px solid #eceef1; }
</style>
<div class="grid">${cells}</div>`

const PROFILE_ROOT = path.join(process.cwd(), '.tmp-edge-profile')
mkdirSync(PROFILE_ROOT, { recursive: true })
for (const name of readdirSync(PROFILE_ROOT)) {
  try { rmSync(path.join(PROFILE_ROOT, name), { recursive: true, force: true }) } catch { /* ignore */ }
}
const prof = mkdtempSync(path.join(PROFILE_ROOT, 'edge-montage-'))
const port = 13100 + Math.floor(Math.random() * 60)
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
if (!ws) { console.error('[montage] 无法连接无头 Edge'); process.exit(2) }

const sock = new WebSocket(ws)
let seq = 0
const pend = new Map<number, { resolve: (v: Record<string, unknown>) => void }>()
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
await send('Emulation.setDeviceMetricsOverride', { width: cols * cellWidth + gap * (cols + 1), height: 900, deviceScaleFactor: 1, mobile: false })
await send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from(html, 'utf8').toString('base64') })
await sleep(700)

// 等图片解码完成，再按内容高度重设视口，最后整页截图
await ev('Promise.all(Array.from(document.images).map((img) => img.complete ? 1 : new Promise((r) => { img.onload = r; img.onerror = r }))).then(() => 1)')
await sleep(300)
const size = JSON.parse(String(await ev('JSON.stringify({ w: Math.ceil(document.body.scrollWidth), h: Math.ceil(document.body.scrollHeight) })'))) as { w: number; h: number }
await send('Emulation.setDeviceMetricsOverride', { width: size.w, height: size.h, deviceScaleFactor: 1, mobile: false })
await sleep(300)
const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: size.w, height: size.h, scale: 1 } })
const data = String(shot.data || '')
if (!data) { console.error('[montage] 截图失败'); process.exit(1) }
mkdirSync(path.dirname(path.resolve(out)), { recursive: true })
writeFileSync(out, Buffer.from(data, 'base64'))
sock.close()
console.log(JSON.stringify({ out, cells: images.length, width: size.w, height: size.h }))
process.exit(0)
