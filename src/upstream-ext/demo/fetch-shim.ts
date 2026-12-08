/**
 * src/upstream-ext/demo/fetch-shim.ts —— 接管绕过 axios 的原生 fetch
 * ==============================================================
 *
 * 有几个页面不走 axios，直接 fetch 网关或公开接口：
 *   - src/theme/views/KeyUsageView.vue       → GET /v1/usage（用 API Key 查用量）
 *   - src/utils/agentImport.ts               → GET /v1/models（拉模型清单）
 *   - src/api/batchImage.ts                  → /v1/images/batches/**
 *   - src/theme/views/user/CustomPageView.vue → GET /api/v1/pages/<slug>（返回 Markdown 文本）
 *
 * 这些请求如果不拦，演示站会打到 Pages 上不存在的路径，页面显示「查询失败」。
 * 这里只接管「同源 + /v1/ 或 /api/v1/ 开头」的请求，其余（字体、图片、外部地理接口）
 * 原样放行给真正的 fetch。
 */
import { handleDemoRequest } from './handlers'
import type { DemoRequest } from './adapter'

let installed = false

/** 站点子路径，例如 /sub2api-web-simple-theme/ */
function siteBase(): string {
  const base = String(import.meta.env.BASE_URL || '/')
  return base === '/' ? '' : base.replace(/\/+$/, '')
}

/** 演示模型清单（/v1/models 与批量生图共用） */
const DEMO_MODELS = [
  'gpt-4o',
  'gpt-4.1',
  'gpt-4.1-mini',
  'o3-mini',
  'claude-sonnet-4-5',
  'claude-haiku-4-5',
  'gemini-2.5-pro',
  'text-embedding-3-small',
]

/** 演示自定义页面（Markdown 正文） */
const DEMO_PAGES: Record<string, string> = {
  demo: [
    '# 演示页面',
    '',
    '这是演示站里的自定义页面，正文由内存数据提供，不请求任何后端。',
    '',
    '## 这个页面用来验证什么',
    '',
    '- Markdown 渲染与目录（TOC）提取',
    '- 标题锚点跳转',
    '- 相对图片地址改写',
    '',
    '## 用法',
    '',
    '真实站点里，管理员在后台配置页面 slug 与 Markdown 正文，',
    '用户访问 `/custom/<slug>` 时前端拉取并渲染。',
  ].join('\n'),
}

/** 演示密钥的用量视图（KeyUsageView 的 /v1/usage 响应） */
function demoKeyUsage() {
  const today = {
    requests: 12,
    input_tokens: 18_420,
    output_tokens: 6_180,
    cache_creation_tokens: 2_048,
    cache_read_tokens: 4_096,
    total_tokens: 30_744,
    cost: 0.4126,
    actual_cost: 0.4126,
  }
  const total = {
    requests: 48,
    input_tokens: 74_120,
    output_tokens: 24_860,
    cache_creation_tokens: 8_192,
    cache_read_tokens: 16_384,
    total_tokens: 123_556,
    cost: 1.6482,
    actual_cost: 1.6482,
  }
  return {
    mode: 'wallet',
    isValid: true,
    status: 'active',
    planName: '演示密钥',
    balance: 888.5,
    usage: {
      today,
      total,
      rpm: 2.4,
      tpm: 3_800,
      average_duration_ms: 1_840,
    },
    model_stats: [
      { model: 'gpt-4o', requests: 18, total_tokens: 42_100, actual_cost: 0.62 },
      { model: 'claude-sonnet-4-5', requests: 14, total_tokens: 33_400, actual_cost: 0.54 },
      { model: 'gpt-4.1', requests: 10, total_tokens: 26_800, actual_cost: 0.31 },
      { model: 'o3-mini', requests: 6, total_tokens: 21_256, actual_cost: 0.18 },
    ],
    daily_usage: Array.from({ length: 7 }, (_, index) => {
      const day = new Date()
      day.setDate(day.getDate() - (6 - index))
      const date = day.toISOString().slice(0, 10)
      const requests = [5, 8, 6, 9, 7, 10, 3][index] ?? 6
      const input = 1_200 + index * 380
      const output = 420 + index * 120
      return {
        date,
        requests,
        input_tokens: input,
        output_tokens: output,
        cache_read_tokens: 512 + index * 64,
        cache_write_tokens: 256 + index * 32,
        total_tokens: input + output + 768 + index * 96,
        cost: Number((0.06 + index * 0.012).toFixed(4)),
        actual_cost: Number((0.06 + index * 0.012).toFixed(4)),
      }
    }),
  }
}

/** 批量生图任务列表（形状对齐 src/api/batchImage.ts 的 BatchImageJob；时间是秒级时间戳） */
function demoBatchJobs() {
  const nowSeconds = Math.floor(Date.now() / 1000)
  return [
    {
      id: 'demo-batch-1',
      object: 'batch',
      task_name: '演示任务 A',
      parent_batch_id: null,
      status: 'completed',
      model: 'gpt-image-1',
      provider: 'openai',
      item_count: 4,
      success_count: 4,
      fail_count: 0,
      estimated_cost: 0.16,
      hold_amount: 0,
      actual_cost: 0.16,
      created_at: nowSeconds - 7200,
      submitted_at: nowSeconds - 7200,
      settled_at: nowSeconds - 7000,
      downloaded_at: null,
      output_deleted_at: null,
    },
    {
      id: 'demo-batch-2',
      object: 'batch',
      task_name: '演示任务 B',
      parent_batch_id: null,
      status: 'running',
      model: 'gpt-image-1',
      provider: 'openai',
      item_count: 6,
      success_count: 3,
      fail_count: 0,
      estimated_cost: 0.24,
      hold_amount: 0.12,
      actual_cost: null,
      created_at: nowSeconds - 3600,
      submitted_at: nowSeconds - 3600,
      settled_at: null,
      downloaded_at: null,
      output_deleted_at: null,
    },
    {
      id: 'demo-batch-3',
      object: 'batch',
      task_name: '演示任务 C',
      parent_batch_id: null,
      status: 'queued',
      model: 'gpt-image-1',
      provider: 'openai',
      item_count: 2,
      success_count: 0,
      fail_count: 0,
      estimated_cost: 0.08,
      hold_amount: 0.08,
      actual_cost: null,
      created_at: nowSeconds - 600,
      submitted_at: nowSeconds - 600,
      settled_at: null,
      downloaded_at: null,
      output_deleted_at: null,
    },
  ]
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

function textResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/markdown; charset=utf-8' },
  })
}

/** 处理被接管的请求；返回 null 表示不接管 */
function resolveFetch(path: string, method: string, params: Record<string, unknown>, body: unknown): Response | null {
  // ---- 网关侧：/v1/** ----
  if (path === '/v1/usage' && method === 'GET') return jsonResponse(demoKeyUsage())

  if (path === '/v1/models' && method === 'GET') {
    return jsonResponse({ object: 'list', data: DEMO_MODELS.map((id) => ({ id, object: 'model' })) })
  }

  if (path === '/v1/images/batches/models' && method === 'GET') {
    return jsonResponse({
      data: [
        { id: 'gpt-image-1', name: 'GPT Image 1', provider: 'openai', sizes: ['1K', '2K'] },
        { id: 'gemini-2.5-flash-image', name: 'Gemini Flash Image', provider: 'gemini', sizes: ['1K'] },
      ],
    })
  }

  if (path === '/v1/images/batches' && method === 'GET') {
    const jobs = demoBatchJobs()
    return jsonResponse({ object: 'list', data: jobs, has_more: false })
  }

  if (path === '/v1/images/batches' && method === 'POST') {
    const created = demoBatchJobs()[2]
    return jsonResponse({ ...created, id: 'demo-batch-new', status: 'queued' })
  }

  const batchMatch = /^\/v1\/images\/batches\/([^/]+)$/.exec(path)
  if (batchMatch && method === 'GET') {
    const id = batchMatch[1]
    const job = demoBatchJobs().find((item) => item.id === id) ?? demoBatchJobs()[0]
    return jsonResponse({ ...job, id })
  }
  if (/^\/v1\/images\/batches\/[^/]+\/(items|cancel|download)$/.test(path)) {
    return jsonResponse({ data: [], items: [], has_more: false, message: '演示数据：不产生真实图片' })
  }

  // ---- 业务侧：/api/v1/pages/**（返回 Markdown 文本）----
  const pageMatch = /^\/api\/v1\/pages\/([^/]+)$/.exec(path)
  if (pageMatch && method === 'GET') {
    const slug = decodeURIComponent(pageMatch[1])
    const markdown = DEMO_PAGES[slug] ?? DEMO_PAGES.demo
    return textResponse(markdown)
  }

  // ---- 其它 /api/v1/** 走内存后端（与 axios 同一套 handlers）----
  if (path.startsWith('/api/v1/')) {
    const demoRequest: DemoRequest = {
      method,
      path: path.slice('/api/v1'.length) || '/',
      params,
      body,
      headers: {},
    }
    const result = handleDemoRequest(demoRequest)
    if (result !== null) return jsonResponse({ code: 0, message: 'ok', data: result })
  }

  return null
}

/** 安装 fetch 接管（幂等） */
export function installFetchShim(): void {
  if (installed) return
  installed = true

  const originalFetch = window.fetch.bind(window)

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url

    let parsed: URL
    try {
      parsed = new URL(rawUrl, window.location.origin)
    } catch {
      return originalFetch(input as RequestInfo, init)
    }

    // 只接管同源请求
    if (parsed.origin !== window.location.origin) {
      return originalFetch(input as RequestInfo, init)
    }

    let path = parsed.pathname
    const base = siteBase()
    if (base && path.startsWith(base)) path = path.slice(base.length)
    if (!path.startsWith('/v1/') && !path.startsWith('/api/v1/')) {
      return originalFetch(input as RequestInfo, init)
    }

    const method = String(init?.method || (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase()

    const params: Record<string, unknown> = {}
    parsed.searchParams.forEach((value, key) => {
      params[key] = value
    })

    let body: unknown
    if (typeof init?.body === 'string' && init.body.trim() !== '') {
      try {
        body = JSON.parse(init.body)
      } catch {
        body = init.body
      }
    }

    const response = resolveFetch(path, method, params, body)
    if (response) {
      // 尊重 AbortSignal：取消时抛 AbortError，和真实 fetch 一致
      if (init?.signal?.aborted) {
        throw new DOMException('The operation was aborted.', 'AbortError')
      }
      return response
    }

    return originalFetch(input as RequestInfo, init)
  }
}
