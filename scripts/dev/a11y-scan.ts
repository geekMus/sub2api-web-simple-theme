/**
 * scripts/dev/a11y-scan.ts —— 无头浏览器无障碍扫描（axe-core）
 * ==========================================================
 *
 * 需要本地开发栈已启动（bun run dev）。复用登录流程注入登录态，
 * 在暗/亮两套主题下扫描关键页面，输出 WCAG A/AA 违规摘要。
 *
 * 用法：
 *   SMOKE_EMAIL=... SMOKE_PASSWORD=... bun scripts/dev/a11y-scan.ts
 *   ... --paths /keys,/batch-image --themes dark,light --fail-on serious
 */

import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import mri from 'mri'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function findBrowser(): string {
  if (process.env.SMOKE_BROWSER) return process.env.SMOKE_BROWSER
  const candidates = [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ]
  for (const candidate of candidates) {
    try {
      if (existsSync(candidate)) return candidate
    } catch { /* ignore */ }
  }
  throw new Error('找不到 Chromium 内核浏览器，请用 --browser 指定')
}

async function openPage(port: number, base: string, path: string, theme: string): Promise<{ send: (method: string, params?: Record<string, unknown>) => Promise<unknown>; evaluate: (expression: string) => Promise<unknown>; close: () => void; child: ChildProcess; profileDir: string }> {
  const profileDir = mkdtempSync(join(tmpdir(), 'sub2api-a11y-'))
  const browser = findBrowser()
  const child = spawn(browser, [
    '--headless=new',
    '--remote-debugging-port=' + port,
    '--user-data-dir=' + profileDir,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--window-size=1440,900',
    'about:blank',
  ], { stdio: 'ignore' })
  let wsUrl = ''
  for (let i = 0; i < 120; i += 1) {
    try {
      const list = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()) as Array<{ type: string; webSocketDebuggerUrl: string }>
      const page = list.find((item) => item.type === 'page')
      if (page) { wsUrl = page.webSocketDebuggerUrl; break }
    } catch { /* ignore */ }
    await sleep(150)
  }
  if (!wsUrl) throw new Error('无头浏览器未就绪')
  const ws = new WebSocket(wsUrl)
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject })
  let seq = 0
  const pending = new Map<number, (message: { error?: unknown; result?: unknown }) => void>()
  ws.onmessage = (event) => {
    const message = JSON.parse(String(event.data)) as { id?: number; error?: unknown; result?: unknown }
    if (message.id && pending.has(message.id)) { pending.get(message.id)?.(message); pending.delete(message.id) }
  }
  const send = (method: string, params: Record<string, unknown> = {}): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const id = ++seq
      pending.set(id, (message) => (message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result)))
      ws.send(JSON.stringify({ id, method, params }))
    })
  const evaluate = async (expression: string): Promise<unknown> => {
    const result = (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })) as { result?: { value?: unknown } }
    return result.result?.value
  }
  await send('Page.enable')
  await send('Page.navigate', { url: base + '/login' })
  await sleep(1500)
  await evaluate(`localStorage.setItem('theme', ${JSON.stringify(JSON.stringify(theme))})`)
  await send('Page.navigate', { url: base + path })
  await sleep(2200)
  const closeBrowser = (): void => {
    try {
      ws.close()
    } catch {
      /* ignore */
    }
    child.kill('SIGKILL')
    setTimeout(() => {
      try {
        rmSync(profileDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 })
      } catch {
        /* 临时目录留给系统清理 */
      }
    }, 800)
  }
  return { send, evaluate, close: closeBrowser, child, profileDir }
}

async function run(): Promise<void> {
  const args = mri(process.argv.slice(2), {
    string: ['base', 'api', 'email', 'password', 'paths', 'themes', 'fail-on', 'out'],
    default: { base: 'http://127.0.0.1:3000', api: 'http://127.0.0.1:8891', paths: '/dashboard,/keys,/batch-image', themes: 'dark,light', out: '.tmp-shots/a11y' },
  }) as Record<string, string>
  const email = args.email || process.env.SMOKE_EMAIL || ''
  const password = args.password || process.env.SMOKE_PASSWORD || ''
  if (!email || !password) {
    console.log('缺少登录凭据：--email/--password 或 SMOKE_EMAIL/SMOKE_PASSWORD')
    process.exit(2)
  }
  const loginResponse = await fetch(args.api + '/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const login = (await loginResponse.json()) as { code?: number; data?: { access_token?: string; user?: unknown } }
  if (login.code !== 0 || !login.data?.access_token) {
    console.log('登录失败')
    process.exit(1)
  }
  const axeSource = readFileSync(join('node_modules', 'axe-core', 'axe.min.js'), 'utf8')
  mkdirSync(args.out, { recursive: true })
  const pages = args.paths.split(',').filter(Boolean)
  const themes = args.themes.split(',').filter(Boolean)
  const failures: string[] = []
  const report: Array<Record<string, unknown>> = []

  for (const page of pages) {
    for (const theme of themes) {
      const port = 9400 + Math.floor(Math.random() * 300)
      const browser = await openPage(port, args.base, page, theme)
      try {
        await browser.evaluate(`(() => {
          localStorage.setItem('auth_token', ${JSON.stringify(login.data?.access_token)})
          localStorage.setItem('auth_user', ${JSON.stringify(JSON.stringify(login.data?.user))})
          localStorage.setItem('token_expires_at', String(Date.now() + 86400000))
          return 'ok'
        })()`)
        await browser.send('Page.navigate', { url: args.base + page })
        await sleep(2400)
        await browser.evaluate(axeSource)
        const raw = (await browser.evaluate(`(async () => {
          const results = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })
          return JSON.stringify(results.violations.map((v) => ({
            id: v.id, impact: v.impact, description: v.description,
            nodes: v.nodes.slice(0, 3).map((n) => ({ target: n.target, failureSummary: n.failureSummary })),
            count: v.nodes.length,
          })))
        })()`)) as string
        const violations = JSON.parse(raw) as Array<{ id: string; impact: string | null; count: number }>
        const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
        console.log(page + ' [' + theme + '] 违规 ' + violations.length + ' 条（serious/critical ' + serious.length + '）')
        for (const v of violations.slice(0, 6)) console.log('  - ' + v.id + ' (' + v.impact + ' × ' + v.count + ')')
        report.push({ page, theme, violations })
        if (args['fail-on'] && serious.some((v) => v.impact === args['fail-on'] || v.impact === 'critical')) {
          failures.push(page + ' [' + theme + '] 存在 ' + args['fail-on'] + ' 违规')
        }
      } finally {
        browser.close()
      }
    }
  }
  writeFileSync(join(args.out, 'report.json'), JSON.stringify(report, null, 2))
  if (failures.length) {
    console.log('\n无障碍扫描失败：\n' + failures.map((item) => ' - ' + item).join('\n'))
    process.exit(1)
  }
  console.log('\n报告已写入 ' + args.out + '/report.json')
}

run().catch((error) => {
  console.error('a11y 扫描异常：', error)
  process.exit(1)
})
