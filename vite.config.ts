import { defineConfig, type Connect, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import checker from 'vite-plugin-checker'
import { resolve } from 'path'
import { AsyncLocalStorage } from 'node:async_hooks'
import { loadEnvFile } from './scripts/env.mjs'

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
 * sitekey 绑定线上域名，localhost 渲染不出验证码、登录会被拒。此时在 .env 写
 * VITE_DEV_SESSION_TOKEN=<token>，dev server 会把它预置进 localStorage，直接进控制台。
 *
 * 不写这个变量就完全不注入，正常走登录流程（要验证就自己在本地后端造数据）。
 *
 * 安全约束（注入的是真实凭据，务必保持）：
 * - 只在 `vite dev`（apply: 'serve'）生效，构建产物里没有这段脚本；
 * - 只注入来自本机的请求：server.host 是 0.0.0.0，别把 token 发给局域网其它机器；
 * - 这些键不得写入浏览器端的 import.meta.env；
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

function injectDevSession(env: Record<string, string | undefined>): Plugin {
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

export default defineConfig(() => {
  const env = { ...loadEnvFile(__dirname), ...process.env }
  const publicEnv = Object.entries(env).filter(([key, value]) =>
    value !== undefined && key.startsWith('VITE_') && !key.startsWith('VITE_DEV_SESSION_'),
  )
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
    // 由项目加载根目录 .env，关闭 Vite 的多文件加载与自动变量暴露。
    envDir: false as const,
    envPrefix: [],
    define: Object.fromEntries(publicEnv.map(([key, value]) => [`import.meta.env.${key}`, JSON.stringify(value)])),
    plugins: [
      vue(),
      checker({
        vueTsc: true,
        // 并行开发时可用 VITE_CHECKER_OVERLAY=off 关掉全屏错误遮罩，便于截图验收
        overlay: env.VITE_CHECKER_OVERLAY !== 'off',
      }),
      injectPublicSettings(backendUrl),
      injectDevSession(env)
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
      /**
       * 启动时就预编译首屏要用的模块，避免「打开页面后干等好几秒」。
       *
       * 背景：vite dev 是按需编译的。首次访问 / 时浏览器要发 180+ 个模块请求，
       * 每个都得等 vite 现场转换；实测首屏要 4~5s 才挂载，而同一进程里第二次访问只要 0.3s。
       * 预热后这些转换在 vite 启动阶段就做完了，页面直接命中缓存。
       *
       * 只列首屏真正用到的（入口、路由、样式、store、首屏视图），不要贪多——
       * 预热是串行做的，列太多会拖慢 vite 启动本身。
       */
      warmup: {
        clientFiles: [
          './index.html',
          './src/main.ts',
          './src/App.vue',
          './src/router/index.ts',
          './src/style.css',
          './src/stores/*.ts',
          './src/i18n/index.ts',
          './src/theme/styles/*.css',
          './src/theme/views/HomeView.vue',
        ],
      },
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
        // ws: true 是必需的：管理端「实时 QPS」走 /api/v1/admin/ops/ws/qps 的 WebSocket，
        // 不开的话升级请求会被 dev server 当成普通 HTTP 处理，浏览器侧直接连不上。
        '/api': {
          target: backendUrl,
          changeOrigin: true,
          ws: true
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
        '/api': { target: backendUrl, changeOrigin: true, ws: true },
        '/v1': { target: backendUrl, changeOrigin: true },
        '/setup': { target: backendUrl, changeOrigin: true }
      }
    }
  }
})