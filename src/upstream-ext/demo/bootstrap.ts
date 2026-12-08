/**
 * src/upstream-ext/demo/bootstrap.ts —— 演示站启动器
 * ================================================
 *
 * 由 src/main.ts 在构建期通过 `import.meta.env.VITE_DEMO === '1'` 条件动态导入，
 * 生产构建里这段代码永远不会执行（单独成 chunk，不下载）。
 *
 * 做三件事：
 *   1. 把 axios 的传输层换成内存实现 —— 覆盖已存在的实例（apiClient）、全局默认
 *      （tokenRefresh 里直接 import 的 axios），并接管之后 create 出来的实例；
 *      src/api/** 一行都不用改；
 *   2. 预置 window.__APP_CONFIG__，让首屏直接拿到公开配置，不闪、不发请求；
 *   3. 底部挂一条「演示数据」提示，说明数据只在浏览器内存里、刷新重置。
 */
import axios from 'axios'
import { apiClient } from '@/api/client'
import { DEMO_SETTINGS } from './data'
import { handleDemoRequest } from './handlers'
import { createDemoAdapter, type DemoRequest } from './adapter'
import { installFetchShim } from './fetch-shim'

let installed = false

/** 演示站是否已安装（幂等，热更新时重复调用无副作用） */
export function isDemoInstalled(): boolean {
  return installed
}

/** 兜底：认不出的端点返回空壳，避免任何页面因为 404 白屏 */
function resolveOrFallback(request: DemoRequest): unknown {
  const result = handleDemoRequest(request)
  if (result !== null) return result
  const isCollection = request.method === 'GET' && /(^|\/)s$/.test(request.path)
  return isCollection ? { items: [], total: 0, page: 1, page_size: 20, pages: 1 } : {}
}

/** 安装演示环境：替换 adapter、注入公开配置、挂提示条 */
export function installDemo(): void {
  if (installed) return
  installed = true

  const adapter = createDemoAdapter(resolveOrFallback)

  // 1) 传输层。
  //
  // 关键点：axios.create() 在「创建那一刻」就把 defaults 合并进实例，
  // adapter 会被拷贝成快照。所以只改 axios.defaults 不够 ——
  // src/api/client.ts 的 apiClient 在模块加载阶段就已创建，必须单独替换。
  apiClient.defaults.adapter = adapter
  axios.defaults.adapter = adapter

  // 之后才创建的实例（按需加载的模块里可能有）也一并接管
  const originalCreate = axios.create.bind(axios)
  axios.create = ((config?: Record<string, unknown>) =>
    originalCreate({ ...(config ?? {}), adapter })) as typeof axios.create

  // 2) 原生 fetch：少数页面绕过 axios 直连网关（密钥用量查询、批量生图、模型清单、
  //    自定义页 Markdown），这里一并接管，否则演示站会打到不存在的路径。
  installFetchShim()

  // 3) 公开配置：首屏同步可用，不触发 /settings/public 请求
  window.__APP_CONFIG__ = { ...DEMO_SETTINGS }

  // 4) 提示条：等 DOM 就绪再插，避免和 Vue 挂载抢节点
  const mountBanner = () => {
    if (document.getElementById('demo-banner')) return
    const banner = document.createElement('div')
    banner.id = 'demo-banner'
    banner.setAttribute('role', 'note')
    banner.textContent =
      '演示站：数据只存在于浏览器内存，刷新即重置；不连接任何真实后端。演示账号 demo@local.com / demo123'
    banner.style.cssText = [
      'position:fixed',
      'left:50%',
      'bottom:14px',
      'transform:translateX(-50%)',
      'z-index:2147483000',
      'max-width:calc(100vw - 24px)',
      'padding:8px 14px',
      'border-radius:999px',
      'border:1px solid rgba(120,120,140,.35)',
      'background:rgba(20,20,26,.86)',
      'color:#f2f3f7',
      'font:12px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif',
      'text-align:center',
      'pointer-events:none',
      'box-shadow:0 6px 24px rgba(0,0,0,.28)',
    ].join(';')
    document.body.appendChild(banner)
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountBanner, { once: true })
  } else {
    mountBanner()
  }
}
