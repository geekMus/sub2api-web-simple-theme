/**
 * scripts/dev/smoke.ts —— 无头浏览器冒烟脚本
 * ==========================================
 *
 * 需要本地开发栈已启动（bun run dev）。流程：
 *   1) 调后端登录接口拿 token（不经过 UI，避免验证码）；
 *   2) 无头浏览器注入 localStorage，逐个访问关键页面；
 *   3) 断言关键选择器 / 截图，失败退出码 1。
 *
 * 用法：
 *   bun scripts/dev/smoke.ts --email <email> --password <password>
 *   SMOKE_EMAIL=... SMOKE_PASSWORD=... bun scripts/dev/smoke.ts
 *
 * 可选：--base http://127.0.0.1:3000 --api http://127.0.0.1:8891
 *       --out .tmp-shots/smoke --browser <chromium 可执行文件路径>
 */

import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import mri from 'mri'

interface PageCheck {
  path: string
  selector: string
  name: string
}

interface SmokeOptions {
  base: string
  api: string
  email: string
  password: string
  out: string
  browser: string
  headed: boolean
}

const PAGE_CHECKS: PageCheck[] = [
  { path: '/dashboard', selector: '.dash, .dashboard, .st-section', name: '仪表盘' },
  { path: '/keys', selector: '.keys__card', name: 'API 密钥卡片' },
  { path: '/batch-image', selector: '.bi-filters', name: '批量生图筛选栏' },
]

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
    '/usr/bin/chromium-browser',
  ]
  for (const candidate of candidates) {
    try {
      if (existsSync(candidate)) return candidate
    } catch { /* ignore */ }
  }
  throw new Error('找不到 Chromium 内核浏览器，请用 --browser 指定')
}

function launchBrowser(options: SmokeOptions): { child: ChildProcess; profileDir: string; port: number } {
  const port = 9300 + Math.floor(Math.random() * 300)
  const profileDir = mkdtempSync(join(tmpdir(), 'sub2api-smoke-'))
  const args = [
    options.headed ? '' : '--headless=new',
    '--remote-debugging-port=' + port,
    '--user-data-dir=' + profileDir,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--window-size=1440,900',
    'about:blank',
  ].filter(Boolean)
  const child = spawn(options.browser, args, { stdio: 'ignore' })
  return { child, profileDir, port }
}

async function waitForPage(port: number): Promise<string> {
  for (let i = 0; i < 120; i += 1) {
    try {
      const list = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()) as Array<{ type: string; webSocketDebuggerUrl: string }>
      const page = list.find((item) => item.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch { /* ignore */ }
    await sleep(150)
  }
  throw new Error('无头浏览器未就绪')
}

async function run(): Promise<void> {
  const args = mri(process.argv.slice(2), {
    string: ['base', 'api', 'email', 'password', 'out', 'browser'],
    boolean: ['headed'],
    default: { base: 'http://127.0.0.1:3000', api: 'http://127.0.0.1:8891', out: '.tmp-shots/smoke', headed: false },
  }) as Partial<SmokeOptions> & Record<string, unknown>
  const options: SmokeOptions = {
    base: String(args.base),
    api: String(args.api),
    email: String(args.email || process.env.SMOKE_EMAIL || ''),
    password: String(args.password || process.env.SMOKE_PASSWORD || ''),
    out: String(args.out),
    browser: String(args.browser || ''),
    headed: Boolean(args.headed),
  }
  if (!options.email || !options.password) {
    console.log('缺少登录凭据：--email/--password 或 SMOKE_EMAIL/SMOKE_PASSWORD')
    process.exit(2)
  }
  options.browser = options.browser || findBrowser()

  const loginResponse = await fetch(options.api + '/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: options.email, password: options.password }),
  })
  const login = (await loginResponse.json()) as { code?: number; data?: { access_token?: string; user?: unknown }; message?: string }
  if (!loginResponse.ok || login.code !== 0 || !login.data?.access_token) {
    console.log('登录失败：' + (login.message || loginResponse.status))
    process.exit(1)
  }

  mkdirSync(options.out, { recursive: true })
  const { child, profileDir, port } = launchBrowser(options)
  const failures: string[] = []
  try {
    const wsUrl = await waitForPage(port)
    const ws = new WebSocket(wsUrl)
    await new Promise((resolve, reject) => {
      ws.onopen = resolve
      ws.onerror = reject
    })
    let seq = 0
    const pending = new Map<number, (message: { id?: number; result?: unknown; error?: unknown }) => void>()
    ws.onmessage = (event) => {
      const message = JSON.parse(String(event.data)) as { id?: number; result?: unknown; error?: unknown }
      if (message.id && pending.has(message.id)) {
        pending.get(message.id)?.(message)
        pending.delete(message.id)
      }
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
    await send('Page.navigate', { url: options.base + '/login' })
    await sleep(1500)
    await evaluate(`(() => {
      localStorage.setItem('auth_token', ${JSON.stringify(login.data?.access_token)})
      localStorage.setItem('auth_user', ${JSON.stringify(JSON.stringify(login.data?.user))})
      localStorage.setItem('token_expires_at', String(Date.now() + 86400000))
      return 'ok'
    })()`)

    for (const check of PAGE_CHECKS) {
      await send('Page.navigate', { url: options.base + check.path })
      await sleep(2200)
      const state = (await evaluate(`(() => {
        const node = document.querySelector(${JSON.stringify(check.selector)})
        return JSON.stringify({
          path: location.pathname,
          text: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 120),
          found: !!node,
          count: document.querySelectorAll(${JSON.stringify(check.selector)}).length,
        })
      })()`)) as string
      const parsed = JSON.parse(state) as { path: string; found: boolean; count: number }
      const label = check.name + ' ' + check.path
      if (parsed.found) {
        console.log('✓ ' + label + '（' + parsed.count + '）')
      } else {
        failures.push(label + '（未找到 ' + check.selector + '，当前 ' + parsed.path + '）')
        console.log('✗ ' + label)
      }
      const shot = (await send('Page.captureScreenshot', { format: 'png' })) as { data: string }
      writeFileSync(join(options.out, check.path.replace(/^\//, '').replace(/\//g, '_') + '.png'), Buffer.from(shot.data, 'base64'))
    }
    ws.close()
  } finally {
    child.kill('SIGKILL')
    try {
      rmSync(profileDir, { recursive: true, force: true })
    } catch { /* ignore */ }
  }
  if (failures.length) {
    console.log('\n冒烟失败：\n' + failures.map((item) => ' - ' + item).join('\n'))
    process.exit(1)
  }
  console.log('\n冒烟通过，截图在 ' + options.out)
}

run().catch((error) => {
  console.error('冒烟脚本异常：', error)
  process.exit(1)
})
