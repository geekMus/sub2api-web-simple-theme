import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import checker from 'vite-plugin-checker'
import { resolve } from 'path'
import { AsyncLocalStorage } from 'node:async_hooks'
import { devAgentImport } from './scripts/dev-agent-import'

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] || character)
}

function isSafeImageUrl(value: string): boolean {
  const trimmed = value.trim()
  if ((trimmed.startsWith('/') && !trimmed.startsWith('//')) || /^data:image\//i.test(trimmed)) {
    return true
  }
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function injectBranding(html: string, config: { site_name?: string; site_logo?: string }): string {
  let brandedHtml = html
  const siteName = config.site_name?.trim()
  if (siteName) {
    brandedHtml = brandedHtml.replace(
      /<title>[^<]*<\/title>/i,
      `<title>${escapeHtml(siteName)} - AI API Gateway</title>`,
    )
  }

  const siteLogo = config.site_logo?.trim()
  if (siteLogo && isSafeImageUrl(siteLogo)) {
    brandedHtml = brandedHtml.replace(
      /<link\s+rel=["']icon["'][^>]*>/i,
      `<link rel="icon" href="${escapeHtml(siteLogo)}" />`,
    )
  }
  return brandedHtml
}


/**
 * 开发态登录态注入（仅 .env 驱动，默认关闭）。
 *
 * 只在把 /api 反代到某个基于 sub2api 的中转站后端时才需要：对方开了 Cloudflare Turnstile，
 * sitekey 绑定线上域名，localhost 渲染不出验证码、登录会被拒。此时在 .env.local 写
 * VITE_DEV_SESSION_TOKEN=<token>，dev server 会把它预置进 localStorage，直接进控制台。
 *
 * 不写这个变量就完全不注入，正常走登录流程（要验证就自己在本地后端造数据）。
 *
 * 安全约束（注入的是真实凭据，务必保持）：
 * - 只在 `vite dev`（apply: 'serve'）生效，构建产物里没有这段脚本；
 * - 只注入来自本机的请求：server.host 是 0.0.0.0，别把 token 发给局域网其它机器；
 * - 这些键必须从 resolved.env 里删掉，否则 Vite 会把 VITE_* 序列化进浏览器端
 *   import.meta.env，token 会随每个模块下发；
 * - 日志里不输出 token。
 */

/** 缺省用户：auth store 要求 auth_token 与 auth_user 同时存在才恢复登录态，真实信息随后由 /auth/me 覆盖 */
const DEV_SESSION_STUB_USER = { id: 0, username: 'dev-session', email: 'dev@example.invalid', role: 'user' }

/** token 默认有效期（小时），与 scripts/dev/shot.mjs 一致 */
const DEV_SESSION_TTL_HOURS = 400

/**
 * 请求级标记：transformIndexHtml 拿不到当前 HTTP 请求，而 dev server 多请求并发，
 * 用 server 上的布尔标记会互相覆盖，可能把 token 发给远端请求。用 AsyncLocalStorage
 * 沿调用链精确传递。
 */
const devSessionScope = new AsyncLocalStorage<{ local: boolean }>()

/** 是否来自本机（兜底，不是安全边界；真正的开关是 .env 里有没有写 token） */
function isLocalRequest(req: Connect.IncomingMessage): boolean {
  const remote = req.socket?.remoteAddress || ''
  if (!(remote === '::1' || remote === '::ffff:127.0.0.1' || remote.startsWith('127.'))) return false
  const host = (req.headers.host || '').toLowerCase()
  const hostname = host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.replace(/:\d+$/, '')
  return hostname === 'localhost' || hostname === '[::1]' || hostname.startsWith('127.')
}

function injectDevSession(env: Record<string, string>): Plugin {
  const token = (env.VITE_DEV_SESSION_TOKEN || '').trim()
  let user: unknown = DEV_SESSION_STUB_USER
  const rawUser = (env.VITE_DEV_SESSION_USER || '').trim()
  if (rawUser) {
    try {
      user = JSON.parse(rawUser)
    } catch {
      console.warn('[vite] VITE_DEV_SESSION_USER 不是合法 JSON，已回退到占位用户')
    }
  }
  const ttl = Number((env.VITE_DEV_SESSION_TTL_HOURS || '').trim())
  const ttlHours = Number.isFinite(ttl) && ttl > 0 ? ttl : DEV_SESSION_TTL_HOURS

  return {
    name: 'inject-dev-session',
    apply: 'serve',
    configResolved(resolved) {
      // Vite 会把 .env 里的 VITE_* 序列化进浏览器端 import.meta.env，这里摘掉以免 token 泄露
      delete resolved.env.VITE_DEV_SESSION_TOKEN
      delete resolved.env.VITE_DEV_SESSION_USER
      delete resolved.env.VITE_DEV_SESSION_TTL_HOURS
    },
    configureServer(server) {
      if (!token) return
      server.middlewares.use((req, _res, next) => devSessionScope.run({ local: isLocalRequest(req) }, next))
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!token || !devSessionScope.getStore()?.local) return html
        const expiresAt = Date.now() + ttlHours * 3600 * 1000
        const script = [
          '<script>',
          '(function(){try{',
          'localStorage.setItem("auth_token",' + JSON.stringify(token) + ');',
          'localStorage.setItem("auth_user",' + JSON.stringify(JSON.stringify(user ?? {})) + ');',
          'localStorage.setItem("token_expires_at",String(' + expiresAt + '));',
          '}catch(e){}})();',
          '</script>',
        ].join('')
        return html.replace('</head>', script + '\n</head>')
      }
    }
  }
}

const DEV_AUTH_STORAGE_KEYS = ['auth_token', 'refresh_token', 'auth_user', 'token_expires_at']

/**
 * 开发模式专用：把 beichenapi.com 已登录的 localStorage 登录态导入本地预览页。
 * 仅由 dev server 提供，不会进入生产构建产物。
 */
function devAuthBridge(): Plugin {
  const snippet = `(() => {
  const keys = ${JSON.stringify(DEV_AUTH_STORAGE_KEYS)};
  const data = {};
  keys.forEach((key) => {
    const value = localStorage.getItem(key);
    if (value !== null) data[key] = value;
  });
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  let payload = btoa(binary).split('+').join('-').split('/').join('_');
  while (payload.endsWith('=')) payload = payload.slice(0, -1);
  location.href = '__LOCAL_ORIGIN__/__dev/import-auth#' + payload;
})();`

  return {
    name: 'dev-auth-bridge',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/import-auth', (_req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>导入线上登录态 - 北辰 API 本地预览</title>
<style>
  :root { color-scheme: light dark; --bg:#f4f7fb; --card:#ffffff; --text:#0f172a; --muted:#64748b; --line:#dbe3ef; --brand:#2563eb; }
  @media (prefers-color-scheme: dark) {
    :root { --bg:#0b1220; --card:#111a2c; --text:#e5edf9; --muted:#94a3b8; --line:#243149; --brand:#60a5fa; }
  }
  * { box-sizing: border-box; }
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:32px 20px; background:var(--bg); color:var(--text); font-family:system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif; }
  .card { width:100%; max-width:760px; background:var(--card); border:1px solid var(--line); border-radius:18px; padding:28px; box-shadow:0 18px 50px rgba(15,23,42,.08); }
  h1 { margin:0 0 8px; font-size:22px; }
  p { margin:8px 0; color:var(--muted); line-height:1.7; font-size:14px; }
  ol { color:var(--muted); line-height:1.9; font-size:14px; padding-left:22px; }
  pre { white-space:pre-wrap; word-break:break-all; background:rgba(37,99,235,.06); border:1px dashed var(--line); border-radius:12px; padding:14px; font-size:12px; line-height:1.65; color:var(--text); }
  textarea { width:100%; min-height:110px; margin-top:8px; padding:12px; border:1px solid var(--line); border-radius:12px; background:transparent; color:var(--text); font-size:13px; font-family:ui-monospace,Consolas,monospace; }
  .actions { display:flex; gap:12px; align-items:center; margin-top:16px; flex-wrap:wrap; }
  button, a.btn { appearance:none; border:0; border-radius:10px; padding:10px 16px; font-size:14px; cursor:pointer; text-decoration:none; display:inline-block; }
  .primary { background:var(--brand); color:#fff; }
  .ghost { background:transparent; color:var(--muted); border:1px solid var(--line); }
  .status { margin-top:14px; font-size:14px; }
  .status.ok { color:#15803d; }
  .status.err { color:#dc2626; }
  code { font-family:ui-monospace,Consolas,monospace; }
</style>
</head>
<body>
<div class="card">
  <h1>导入 beichenapi.com 登录态</h1>
  <p>本地预览页使用独立域名，无法直接读取线上的 localStorage。先在已登录的线上站点导出登录态，再导入本地即可跳过本地 Turnstile 验证。</p>
  <ol>
    <li>确认 Chrome 已登录 <a href="https://beichenapi.com/login" target="_blank" rel="noreferrer">https://beichenapi.com</a>。</li>
    <li>在该页面按 F12 打开 Console，粘贴并执行下面的脚本。</li>
    <li>脚本会自动跳回本页并完成导入，然后进入本地控制台。</li>
  </ol>
  <p><strong>更省事：</strong>把下面的「一键导入」按钮拖到 Chrome 书签栏。之后只要在已登录的 beichenapi.com 页面点一下该书签，就会自动带着登录态跳回本地控制台，不用打开 F12。</p>
  <p><a class="btn primary" id="bookmarklet" href="#" draggable="true">一键导入本地预览（拖到书签栏）</a></p>
  <p>如果 DevTools 首次提示“不要粘贴代码”，先在 Console 输入 <code>allow pasting</code> 回车，再粘贴脚本。</p>
  <pre id="snippet"></pre>
  <p>如果自动跳转失败，也可以在线上页面 Console 执行 <code>copy(JSON.stringify({ auth_token: localStorage.getItem('auth_token'), refresh_token: localStorage.getItem('refresh_token'), auth_user: localStorage.getItem('auth_user'), token_expires_at: localStorage.getItem('token_expires_at') }))</code>，再把剪贴板内容粘贴到下方。</p>
  <textarea id="payload" placeholder="粘贴登录态 JSON..."></textarea>
  <div class="actions">
    <button class="primary" id="import">导入并进入控制台</button>
    <button class="ghost" id="copy">复制导入脚本</button>
    <a class="btn ghost" href="/dashboard">进入本地控制台</a>
    <a class="btn ghost" href="https://beichenapi.com/login" target="_blank" rel="noreferrer">打开线上登录页</a>
    <button class="ghost" id="clear">清除本地登录态</button>
  </div>
  <div class="status" id="status"></div>
</div>
<script>
  const ALLOWED_KEYS = ${JSON.stringify(DEV_AUTH_STORAGE_KEYS)};
  const SNIPPET = ${JSON.stringify(snippet)}.split('__LOCAL_ORIGIN__').join(location.origin);
  const statusEl = document.getElementById('status');
  const payloadEl = document.getElementById('payload');
  document.getElementById('snippet').textContent = SNIPPET;
  document.getElementById('bookmarklet').href = 'javascript:' + encodeURIComponent(SNIPPET);

  function setStatus(message, type) {
    statusEl.textContent = message;
    statusEl.className = 'status' + (type ? ' ' + type : '');
  }

  function decode(value) {
    const raw = value.trim();
    if (!raw) throw new Error('登录态内容为空');
    if (raw.startsWith('{')) return JSON.parse(raw);
    let base64 = raw.split('-').join('+').split('_').join('/');
    while (base64.length % 4) base64 += '=';
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function apply(data) {
    if (!data || typeof data !== 'object') throw new Error('登录态格式不正确');
    if (!data.auth_token || !data.auth_user) throw new Error('缺少 auth_token 或 auth_user');
    localStorage.setItem('auth_token', String(data.auth_token));
    localStorage.setItem('auth_user', typeof data.auth_user === 'string' ? data.auth_user : JSON.stringify(data.auth_user));
    if (data.refresh_token) localStorage.setItem('refresh_token', String(data.refresh_token));
    else localStorage.removeItem('refresh_token');
    if (data.token_expires_at) localStorage.setItem('token_expires_at', String(data.token_expires_at));
    else localStorage.removeItem('token_expires_at');
  }

  function importFrom(value) {
    try {
      apply(decode(value));
      history.replaceState(null, '', location.pathname);
      setStatus('导入成功，正在进入控制台...', 'ok');
      location.replace('/dashboard');
    } catch (error) {
      setStatus('导入失败：' + (error && error.message ? error.message : String(error)), 'err');
    }
  }

  document.getElementById('import').addEventListener('click', () => importFrom(payloadEl.value));
  document.getElementById('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(SNIPPET);
      setStatus('脚本已复制。请到 beichenapi.com 的 Console 粘贴执行。', 'ok');
    } catch (error) {
      setStatus('复制失败，请手动选中脚本复制。', 'err');
    }
  });
  document.getElementById('clear').addEventListener('click', () => {
    ALLOWED_KEYS.forEach((key) => localStorage.removeItem(key));
    setStatus('已清除本地登录态。', 'ok');
  });

  if (location.hash.length > 1) {
    importFrom(location.hash.slice(1));
  }
</script>
</body>
</html>`)
      })
    }
  }
}

/**
 * Vite 插件：开发模式下注入公开配置到 index.html
 * 与生产模式的后端注入行为保持一致，消除闪烁
 */
function injectPublicSettings(backendUrl: string): Plugin {
  return {
    name: 'inject-public-settings',
    apply: 'serve',
    transformIndexHtml: {
      order: 'pre',
      async handler(html) {
        try {
          const response = await fetch(`${backendUrl}/api/v1/settings/public`, {
            signal: AbortSignal.timeout(2000)
          })
          if (response.ok) {
            const data = await response.json()
            if (data.code === 0 && data.data) {
              const script = `<script>window.__APP_CONFIG__=${JSON.stringify(data.data)};</script>`
              return injectBranding(html, data.data).replace('</head>', `${script}\n</head>`)
            }
          }
        } catch (e) {
          console.warn('[vite] 无法获取公开配置，将回退到 API 调用:', (e as Error).message)
        }
        return html
      }
    }
  }
}

export default defineConfig(({ mode }) => {
  // 加载环境变量
  const env = loadEnv(mode, process.cwd(), '')
  const backendUrl = env.VITE_DEV_PROXY_TARGET || 'http://localhost:8080'
  const devPort = Number(env.VITE_DEV_PORT || 3000)
  const previewPort = Number(env.VITE_PREVIEW_PORT || 4173)
  // 构建产物目录：默认 dist；可用 VITE_OUT_DIR 指定（例如指向后端 embed 目录）
  const outDir = env.VITE_OUT_DIR || 'dist'

  /**
   * dev server 允许的 Host 白名单（反代/自定义域名用）。
   * Vite 5 默认只允许 localhost 与 IP，走反向代理会报
   * "This host is not allowed"；可用 VITE_ALLOWED_HOSTS 逗号分隔追加。
   */
  const defaultAllowedHosts: string[] = []
  const envAllowedHosts = (env.VITE_ALLOWED_HOSTS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  const allowedHosts = [...new Set([...defaultAllowedHosts, ...envAllowedHosts])]

  return {
    plugins: [
      vue(),
      checker({
        vueTsc: true,
        // 并行开发时可用 VITE_CHECKER_OVERLAY=off 关掉全屏错误遮罩，便于截图验收
        overlay: process.env.VITE_CHECKER_OVERLAY !== 'off',
      }),
      injectPublicSettings(backendUrl),
      injectDevSession(env),
      devAuthBridge(),
      devAgentImport()
    ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      // 使用 vue-i18n 运行时版本，避免 CSP unsafe-eval 问题；
      // v10 起 JIT 编译恒开启，消息编译为 AST 对象而非 JS 代码，无需 unsafe-eval
      'vue-i18n': 'vue-i18n/dist/vue-i18n.runtime.esm-bundler.js'
    }
  },
  build: {
    outDir,
    emptyOutDir: true,
    rollupOptions: {
      output: {
        /**
         * 手动分包配置
         * 分离第三方库并按功能合并应用代码，避免循环依赖
         */
        manualChunks(id: string) {
          if (id.includes('node_modules')) {
            // Vue 核心库
            if (
              id.includes('/vue/') ||
              id.includes('/vue-router/') ||
              id.includes('/pinia/') ||
              id.includes('/@vue/')
            ) {
              return 'vendor-vue'
            }

            // UI 工具库（较大，单独分离）
            if (id.includes('/@vueuse/') || id.includes('/xlsx/')) {
              return 'vendor-ui'
            }

            // 图表库
            if (id.includes('/chart.js/') || id.includes('/vue-chartjs/')) {
              return 'vendor-chart'
            }

            // 国际化
            if (id.includes('/vue-i18n/') || id.includes('/@intlify/')) {
              return 'vendor-i18n'
            }

            // Stripe 仅在支付流程中按需加载，避免进入首页公共依赖。
            if (id.includes('/@stripe/stripe-js/')) {
              return 'vendor-stripe'
            }

            // 其他小型第三方库合并
            return 'vendor-misc'
          }

          // 应用代码：按入口点自动分包，不手动干预
          // 这样可以避免循环依赖，同时保持合理的 chunk 数量
        }
      }
    }
  },
    server: {
      host: '0.0.0.0',
      port: devPort,
      allowedHosts,
      // 某些编辑工具会写原子替换临时目录，chokidar 监听它会 EBUSY 崩掉 dev server
      watch: {
        ignored: [
          '**/.*.tmpdir/**',
          '**/*.tmp',
          '**/.git/**',
          // 无头浏览器临时用户目录：内部 Cookies 等文件被浏览器独占，监听会 EBUSY 崩掉 dev server
          /\.tmp-edge-profile/,
          /\.tmp-shots/,
        ],
      },
      proxy: {
        '/api': {
          target: backendUrl,
          changeOrigin: true
        },
        '/v1': {
          target: backendUrl,
          changeOrigin: true
        },
        '/setup': {
          target: backendUrl,
          changeOrigin: true
        }
      }
    },
    // 预览本地构建产物时同样把 API 转发到后端，便于验证“独立项目 + 真实后端”的联调
    preview: {
      host: '0.0.0.0',
      port: previewPort,
      allowedHosts,
      proxy: {
        '/api': { target: backendUrl, changeOrigin: true },
        '/v1': { target: backendUrl, changeOrigin: true },
        '/setup': { target: backendUrl, changeOrigin: true }
      }
    }
  }
})