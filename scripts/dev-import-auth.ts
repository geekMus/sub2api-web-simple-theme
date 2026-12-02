/**
 * 开发态登录态导入（仅 Vite dev，默认开启，本机访问限定）。
 *
 * 用途：官网已登录的浏览器里点一下书签，把 auth_token / refresh_token 带回
 * localhost，省掉手工复制 token 或改 .env 重启开发服务器的步骤。
 *
 * 数据流：官网 localStorage → 书签脚本 → URL hash → 本页脚本 → localhost localStorage。
 * - hash 不会随 HTTP 请求发给服务器，令牌不进 Vite 访问日志；
 * - 落地页立即 history.replaceState 抹掉 hash，不留在地址栏和历史记录；
 * - 中间件只服务本机 GET 请求，不记录令牌，apply: 'serve' 保证不进构建产物。
 */

import type { Plugin, ViteDevServer } from 'vite'
import type { IncomingMessage } from 'node:http'

const ACCESS_TOKEN_KEYS = ['auth_token', 'access_token', 'accessToken', 'token']
const REFRESH_TOKEN_KEYS = ['refresh_token', 'refreshToken']
const EXPIRES_AT_KEY = 'token_expires_at'
const AUTH_USER_KEY = 'auth_user'

/** 与 vite.config.ts 的 DEV_SESSION_STUB_USER 保持一致：auth store 要求 token 与 user 同时存在 */
const DEV_SESSION_STUB_USER = {
  id: 0,
  username: 'dev-session',
  email: 'dev@example.invalid',
  role: 'user',
}

/** 官网没给过期时间时的兜底有效期，与 dev session 的 400 小时一致 */
const DEFAULT_TTL_MS = 400 * 60 * 60 * 1000

function isLoopbackAddress(address: string | undefined): boolean {
  if (!address) return false
  const normalized = address.replace(/^::ffff:/i, '')
  return normalized === '127.0.0.1' || normalized === '::1' || normalized.startsWith('127.')
}

function isLocalRequest(req: IncomingMessage): boolean {
  const remote = req.socket?.remoteAddress || ''
  if (!isLoopbackAddress(remote)) return false
  const host = (req.headers.host || '').toLowerCase()
  const hostname = host.startsWith('[')
    ? host.slice(0, host.indexOf(']') + 1)
    : host.replace(/:\d+$/, '')
  return hostname === 'localhost' || hostname === '::1' || isLoopbackAddress(hostname)
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] || character)
}

/** 取开发服务器实际监听的端口（CLI 改端口时也能生成正确书签） */
function resolveImportUrl(server: ViteDevServer): string {
  const address = server.httpServer?.address()
  const actualPort = typeof address === 'object' && address ? address.port : undefined
  const port = actualPort || (typeof server.config.server.port === 'number' ? server.config.server.port : 3000)
  return `http://localhost:${port}/__dev/import-auth`
}

/** 在官网页面运行的书签脚本源码 */
function buildBookmarklet(importUrl: string): string {
  return [
    '(()=>{',
    `var accessKeys=${JSON.stringify(ACCESS_TOKEN_KEYS)};`,
    `var refreshKeys=${JSON.stringify(REFRESH_TOKEN_KEYS)};`,
    `var expiresKey=${JSON.stringify(EXPIRES_AT_KEY)};`,
    "function read(list){for(var i=0;i<list.length;i++){var k=list[i];try{var v=localStorage.getItem(k);if(v)return v;}catch(e){}try{var m=document.cookie.match(new RegExp('(^|;\\\\s*)'+k+'=([^;]*)'));if(m)return decodeURIComponent(m[2]);}catch(e){}}return '';}",
    'var access=read(accessKeys);',
    'var refresh=read(refreshKeys);',
    'var expires=read([expiresKey]);',
    "if(!access){alert('未找到访问令牌：请确认已在官网登录，且本站未禁用脚本读取存储。');return;}",
    "var p=new URLSearchParams();p.set('access',access);if(refresh)p.set('refresh',refresh);if(expires)p.set('expires',expires);",
    `window.open(${JSON.stringify(importUrl)}+'#'+p.toString(),'_blank');`,
    '})()',
  ].join('')
}

/** 落地页脚本：接收 hash、写入 localStorage、清理地址栏 */
function buildPageScript(): string {
  return [
    '(function(){',
    "'use strict';",
    `var stubUser=${JSON.stringify(DEV_SESSION_STUB_USER)};`,
    `var defaultTtl=${DEFAULT_TTL_MS};`,
    "var box=document.getElementById('import-result');",
    "function show(msg,ok){if(!box)return;box.textContent=msg;box.className=ok?'ok':'err';box.hidden=false;}",
    `function store(access,refresh,expires){if(!access){show('缺少 access token',false);return false;}try{localStorage.setItem('${ACCESS_TOKEN_KEYS[0]}',access);if(refresh)localStorage.setItem('${REFRESH_TOKEN_KEYS[0]}',refresh);localStorage.setItem('${EXPIRES_AT_KEY}',String(expires||Date.now()+defaultTtl));localStorage.setItem('${AUTH_USER_KEY}',JSON.stringify(stubUser));return true;}catch(e){show('写入 localStorage 失败: '+e.message,false);return false;}}`,
    "var hash=window.location.hash.replace(/^#/,'');",
    "if(hash){var p=new URLSearchParams(hash);var access=p.get('access')||'';var refresh=p.get('refresh')||'';var expires=Number(p.get('expires'))||0;window.history.replaceState(null,'',window.location.pathname);if(store(access,refresh,expires)){show('登录态已导入，正在进入控制台…',true);setTimeout(function(){window.location.href='/';},1200);}}",
    "var btn=document.getElementById('manual-import');",
    "if(btn){btn.addEventListener('click',function(){var a=document.getElementById('manual-access').value.trim();var r=document.getElementById('manual-refresh').value.trim();var e=Number(document.getElementById('manual-expires').value.trim())||0;if(store(a,r,e)){show('登录态已写入，可打开控制台验证。',true);}});}",
    '})()',
  ].join('\n')
}

function renderPage(importUrl: string): string {
  const bookmarklet = buildBookmarklet(importUrl)
  const href = `javascript:${encodeURIComponent(bookmarklet)}`

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="referrer" content="no-referrer" />
<title>开发态登录态导入</title>
<style>
:root{color-scheme:light dark;--bg:#f6f7f9;--fg:#1f2328;--muted:#5b6470;--card:#fff;--line:#d8dde3;--accent:#2563eb;--ok:#0a7f43;--err:#b42318}
@media(prefers-color-scheme:dark){:root{--bg:#12151a;--fg:#e6e9ee;--muted:#9aa4b2;--card:#1c2027;--line:#343b45;--accent:#7aa2ff;--ok:#4ade80;--err:#ff8a80}}
*{box-sizing:border-box}
body{margin:0;padding:32px 16px;background:var(--bg);color:var(--fg);font:14px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
main{max-width:720px;margin:0 auto}
h1{font-size:22px;margin:0 0 8px}
h2{font-size:16px;margin:0 0 10px}
.sub,.hint{color:var(--muted);margin:8px 0}
code{background:var(--card);border:1px solid var(--line);border-radius:4px;padding:1px 5px;font-size:12px}
ol{padding-left:22px;margin:16px 0 24px}
section{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:18px 20px;margin-bottom:16px}
.drag{display:inline-block;background:var(--accent);color:#fff;text-decoration:none;padding:8px 14px;border-radius:6px;font-weight:600;cursor:grab}
textarea,input{width:100%;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:6px;padding:8px 10px;font:12px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;resize:vertical}
label{display:block;color:var(--muted);margin:10px 0 4px}
button{margin-top:12px;background:var(--accent);color:#fff;border:0;border-radius:6px;padding:8px 16px;font-size:14px;cursor:pointer}
#import-result{margin-top:14px;padding:10px 12px;border-radius:6px;border:1px solid var(--line)}
#import-result.ok{color:var(--ok)}#import-result.err{color:var(--err)}
</style>
</head>
<body>
<main>
  <h1>开发态登录态导入</h1>
  <p class="sub">把官网浏览器里的访问令牌和刷新令牌带到 <code>${escapeHtml(importUrl)}</code>。仅 Vite 开发服务器提供，令牌不经过服务器。</p>
  <ol>
    <li>在<b>同一个浏览器</b>里登录官网。</li>
    <li>把下面的书签拖到书签栏（或复制脚本新建书签）。</li>
    <li>停留在官网页面点一下书签，会自动打开本页并写入登录态。</li>
  </ol>
  <section>
    <h2>方式一：书签脚本（推荐）</h2>
    <p><a class="drag" href="${escapeHtml(href)}">拖我到书签栏 · 导入官网登录态</a></p>
    <p class="hint">拖拽不生效时：新建书签，网址粘贴下面整段（以 <code>javascript:</code> 开头）。</p>
    <textarea readonly rows="5">${escapeHtml(href)}</textarea>
  </section>
  <section>
    <h2>方式二：手动粘贴</h2>
    <label for="manual-access">访问令牌（auth_token）</label>
    <input id="manual-access" type="text" autocomplete="off" placeholder="粘贴 access token" />
    <label for="manual-refresh">刷新令牌（refresh_token，可选）</label>
    <input id="manual-refresh" type="text" autocomplete="off" placeholder="粘贴 refresh token" />
    <label for="manual-expires">过期时间戳（毫秒，可选）</label>
    <input id="manual-expires" type="text" autocomplete="off" placeholder="留空则按 400 小时处理" />
    <button id="manual-import" type="button">写入本机登录态</button>
  </section>
  <div id="import-result" hidden></div>
</main>
<script>${buildPageScript()}</script>
</body>
</html>`
}

export function devImportAuth(enabled: boolean): Plugin {
  return {
    name: 'dev-import-auth',
    apply: 'serve',
    configureServer(server) {
      if (!enabled) return

      server.middlewares.use('/__dev/import-auth', (req, res) => {
        if (!isLocalRequest(req)) {
          res.statusCode = 403
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.setHeader('Cache-Control', 'no-store')
          res.end('import-auth 只允许本机访问')
          return
        }
        if (req.method !== 'GET') {
          res.statusCode = 405
          res.setHeader('Allow', 'GET')
          res.setHeader('Cache-Control', 'no-store')
          res.end()
          return
        }

        res.statusCode = 200
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.setHeader('Referrer-Policy', 'no-referrer')
        res.setHeader('X-Content-Type-Options', 'nosniff')
        res.end(renderPage(resolveImportUrl(server)))
      })
    },
  }
}
