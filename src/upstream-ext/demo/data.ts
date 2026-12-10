/**
 * src/upstream-ext/demo/data.ts —— 演示站的内存数据仓库
 * ====================================================
 *
 * 只给 GitHub Pages 上的 live demo 用：所有数据都活在浏览器内存里，
 * 刷新即回到初始种子状态，不连任何后端、不发任何真实请求。
 *
 * 为什么放在 upstream-ext：这是「组装/扩展」区，允许引用 kernel 的类型，
 * 也允许引用 theme；且不会被 scripts/sync-upstream.ts 覆盖。
 *
 * 数据形状对齐 src/types 里的接口，字段值刻意贴近真实站点，
 * 让仪表盘、使用记录、密钥列表这些页面看起来是有内容的。
 */
import type {
  ApiKey,
  Group,
  PublicSettings,
  SubscriptionProgress,
  TrendDataPoint,
  ModelStat,
  GroupStat,
  User,
  UserAnnouncement,
  UserErrorRequestDetail,
  UserSubscription,
  UsageLog,
} from '@/types'
// 仓库地址不写第二份：直接取归属信息里的常量，公告里的链接与首页页脚同源。
import { ATTRIBUTION } from '@/utils/attribution'

/**
 * 本项目的构建版本号（如 `0.2.28-2026.12.09`）。
 *
 * 直接读 build-version.ts 注入的 `#app-version-info`，不 import
 * `@/utils/attribution` 的 APP_VERSION —— 那个模块在顶层读 DOM，
 * 与 data.ts 互相引用时求值顺序会让 APP_VERSION 变成 undefined，
 * 把整个 DEMO_SETTINGS 对象搞坏（曾导致侧边栏版本为空、公告渲染报错）。
 *
 * 开发环境没有这个节点，回退到 'dev'（与 attribution.ts 的兜底一致）。
 */
function runtimeVersion(): string {
  if (typeof document === 'undefined') return 'dev'
  const node = document.getElementById('app-version-info')
  if (!node?.textContent) return 'dev'
  try {
    const info = JSON.parse(node.textContent) as { frontendVersion?: string }
    return info.frontendVersion || 'dev'
  } catch {
    return 'dev'
  }
}

/**
 * 构建时间：`scripts/build-version.ts` 在打包时写进 `#app-version-info`。
 * 开发环境没有这段，回退到当前时间，保证公告时间仍然自然。
 */
function runtimeBuildTime(): string {
  if (typeof document !== 'undefined') {
    const node = document.getElementById('app-version-info')
    if (node?.textContent) {
      try {
        const info = JSON.parse(node.textContent) as { buildTime?: string }
        if (info.buildTime) return info.buildTime
      } catch {
        // 构建信息损坏时按“刚刚”处理
      }
    }
  }
  return new Date().toISOString()
}

/** 演示账号（只存在于浏览器内存） */
export const DEMO_EMAIL = 'demo@local.com'
export const DEMO_PASSWORD = 'demo123'

/** 相对当前时间生成 ISO 时间戳：daysAgo 天前，hour 点 */
function iso(daysAgo: number, hour = 12, minute = 0): string {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  d.setHours(hour, minute, 0, 0)
  return d.toISOString()
}

/** 相对当前时间生成 YYYY-MM-DD */
function ymd(daysAgo: number): string {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return d.getFullYear() + '-' + m + '-' + day
}

/** 公开配置：决定首页、导航、功能开关、计费面 */
export const DEMO_SETTINGS: PublicSettings = {
  registration_enabled: true,
  email_verify_enabled: false,
  force_email_on_third_party_signup: false,
  registration_email_suffix_whitelist: [],
  promo_code_enabled: true,
  password_reset_enabled: true,
  invitation_code_enabled: false,
  turnstile_enabled: false,
  turnstile_site_key: '',
  site_name: 'Sub2API 演示',
  // 站点图标必须带 base 前缀：演示站部署在 GitHub Pages 的子路径下，
  // 写死 '/logo.svg' 会被解析到域名根，导致图标 404。
  site_logo: `${import.meta.env.BASE_URL}logo.svg`,
  site_subtitle: '在浏览器里跑起来的用户端主题演示',
  api_base_url: '',
  contact_info: 'qq_name: 演示交流群; qq: 100000000',
  doc_url: '',
  home_content: '',
  compact_home_enabled: false,
  hide_ccs_import_button: false,
  payment_enabled: true,
  risk_control_enabled: false,
  table_default_page_size: 20,
  table_page_size_options: [10, 20, 50, 100],
  custom_menu_items: [
    {
      id: 'demo',
      label: '演示页面',
      icon_svg: '',
      url: 'md:demo',
      page_slug: 'demo',
      hide_open_button: false,
      visibility: 'user',
      sort_order: 1,
    },
  ],
  custom_endpoints: [],
  linuxdo_oauth_enabled: false,
  wechat_oauth_enabled: false,
  oidc_oauth_enabled: false,
  oidc_oauth_provider_name: 'OIDC',
  github_oauth_enabled: false,
  google_oauth_enabled: false,
  backend_mode_enabled: false,
  // 侧边栏底部显示的「后端版本」。演示站没有后端，这里放本项目的真实发布版本，
  // 与 Release、页脚、公告里的版本号保持一致（ConsoleShell 会给纯数字开头补 v）。
  // 注意：这里不能直接写 runtimeVersion() —— DEMO_SETTINGS 是模块级常量，
  // 求值时机早于 index.html 里 #app-version-info 的注入位置，读到的是空。
  // 真实取值在 bootstrap.ts 调 makeDemoSettings() 时完成。
  version: '',
  balance_low_notify_enabled: false,
  account_quota_notify_enabled: false,
  balance_low_notify_threshold: 0,
  channel_monitor_enabled: true,
  // 演示站用 v1 渠道状态视图（v2 是管理端监控面板，用户端展示用 v1 更直观）
  channel_monitor_mode: 'v1',
  channel_monitor_default_interval_seconds: 300,
  available_channels_enabled: true,
  subscription_enabled: true,
  purchase_subscription_enabled: true,
  payment_balance_disabled: false,
  model_plaza_enabled: true,
  model_plaza_require_auth: false,
  plugin_management_enabled: false,
  service_quota_enabled: false,
  affiliate_enabled: true,
  allow_user_view_error_requests: true,
  mcp_enabled: false,
}

/** 演示用户 */
export function makeUser(): User {
  return {
    id: 2,
    username: 'demo',
    email: DEMO_EMAIL,
    avatar_url: null,
    role: 'user',
    balance: 888.5,
    frozen_balance: 0,
    concurrency: 5,
    rpm_limit: 0,
    status: 'active',
    allowed_groups: null,
    balance_notify_enabled: false,
    balance_notify_threshold: null,
    balance_notify_extra_emails: [],
    created_at: iso(90),
    updated_at: iso(1),
  }
}

/** 分组工厂：把一堆必填的布尔/价格字段收在一处 */
function makeGroup(input: {
  id: number
  name: string
  description: string
  platform: Group['platform']
  rate_multiplier: number
  subscription_type?: Group['subscription_type']
  daily_limit_usd?: number | null
}): Group {
  return {
    id: input.id,
    name: input.name,
    description: input.description,
    platform: input.platform,
    rate_multiplier: input.rate_multiplier,
    is_exclusive: false,
    status: 'active',
    subscription_type: input.subscription_type ?? 'standard',
    daily_limit_usd: input.daily_limit_usd ?? null,
    weekly_limit_usd: null,
    monthly_limit_usd: null,
    long_context_pricing_enabled: false,
    allow_image_generation: false,
    // 演示站不展示批量生图，所有分组一律关闭该能力
    allow_batch_image_generation: false,
    image_count_billing: false,
    image_rate_independent: false,
    image_rate_multiplier: 1,
    batch_image_discount_multiplier: 1,
    batch_image_hold_multiplier: 1,
    image_price_1k: null,
    image_price_2k: null,
    image_price_4k: null,
    video_rate_independent: false,
    video_rate_multiplier: 1,
    video_price_480p: null,
    video_price_720p: null,
    video_price_1080p: null,
    web_search_price_per_call: null,
    search_price_per_1k: null,
    audio_realtime_price_per_min: null,
    audio_tts_price_per_million_chars: null,
    audio_stt_price_per_hour: null,
    peak_rate_enabled: false,
    peak_start: '09:00',
    peak_end: '18:00',
    peak_rate_multiplier: 1,
    claude_code_only: false,
    fallback_group_id: null,
    fallback_group_id_on_invalid_request: null,
    allow_live: false,
    require_oauth_only: false,
    require_privacy_set: false,
    created_at: iso(80),
    updated_at: iso(2),
  }
}

export const DEMO_GROUPS: Group[] = [
  makeGroup({ id: 1, name: '默认分组', description: '通用模型，全平台可用', platform: 'openai', rate_multiplier: 1 }),
  makeGroup({ id: 2, name: 'Claude 专用', description: 'Anthropic 官方渠道', platform: 'anthropic', rate_multiplier: 1.5 }),
  // 演示站不展示批量生图入口：该入口要求存在「gemini 平台 + 开启批量生图」的可用密钥
  // （见 src/composables/useBatchImageAccess.ts），因此这里保持关闭。
  makeGroup({
    id: 4,
    name: 'Gemini 专用',
    description: 'Gemini 官方渠道',
    platform: 'gemini',
    rate_multiplier: 1,
  }),
  
  makeGroup({
    id: 3,
    name: '订阅套餐 A',
    description: '每日限额的订阅分组',
    platform: 'openai',
    rate_multiplier: 0.8,
    subscription_type: 'subscription',
    daily_limit_usd: 5,
  }),
]

/** 演示 API 密钥 */
export function makeKeys(): ApiKey[] {
  const base = {
    user_id: 2,
    ip_whitelist: [],
    ip_blacklist: [],
    current_concurrency: 0,
    rate_limit_5h: 0,
    rate_limit_1d: 0,
    rate_limit_7d: 0,
    usage_5h: 0,
    usage_1d: 0,
    usage_7d: 0,
    window_5h_start: null,
    window_1d_start: null,
    window_7d_start: null,
    reset_5h_at: null,
    reset_1d_at: null,
    reset_7d_at: null,
    created_at: iso(30),
    updated_at: iso(2),
  }
  return [
    {
      ...base,
      id: 101,
      key: 'sk-demo-0001',
      name: '生产环境',
      group_id: 4,
      status: 'active',
      last_used_at: iso(0, 9, 12),
      last_used_ip: '203.0.113.24',
      quota: 0,
      quota_used: 128.44,
      expires_at: null,
      group: DEMO_GROUPS.find((g) => g.id === 4),
    },
    {
      ...base,
      id: 102,
      key: 'sk-demo-0002',
      name: '测试环境',
      group_id: 2,
      status: 'active',
      last_used_at: iso(1, 20, 3),
      last_used_ip: '203.0.113.24',
      quota: 50,
      quota_used: 12.06,
      expires_at: iso(-30),
      group: DEMO_GROUPS[1],
    },
    {
      ...base,
      id: 103,
      key: 'sk-demo-0003',
      name: '已停用的旧密钥',
      group_id: 1,
      status: 'inactive',
      last_used_at: iso(21),
      last_used_ip: null,
      quota: 20,
      quota_used: 20,
      expires_at: null,
      group: DEMO_GROUPS[0],
    },
  ]
}

const MODELS = [
  { name: 'gpt-4o', input: 0.0000025, output: 0.00001, weight: 26 },
  { name: 'gpt-4.1', input: 0.000002, output: 0.000008, weight: 18 },
  { name: 'claude-sonnet-4-5', input: 0.000003, output: 0.000015, weight: 20 },
  { name: 'claude-haiku-4-5', input: 0.0000008, output: 0.000004, weight: 14 },
  { name: 'o3-mini', input: 0.0000011, output: 0.0000044, weight: 10 },
  { name: 'gemini-2.5-pro', input: 0.00000125, output: 0.00001, weight: 8 },
  { name: 'text-embedding-3-small', input: 0.00000002, output: 0, weight: 4 },
]

const ENDPOINTS = ['/v1/chat/completions', '/v1/messages', '/v1/responses', '/v1/embeddings']

/** 演示用量记录（最近 7 天，几十条，分布有差异便于图表好看） */
export function makeUsageLogs(): UsageLog[] {
  const logs: UsageLog[] = []
  let id = 5000
  for (let day = 0; day < 7; day += 1) {
    const count = [9, 7, 8, 6, 7, 5, 6][day] ?? 6
    for (let i = 0; i < count; i += 1) {
      const m = MODELS[(day * 3 + i) % MODELS.length]
      const inputTokens = 800 + ((day * 37 + i * 53) % 2400)
      const outputTokens = 120 + ((day * 29 + i * 41) % 900)
      const totalCost = Number((inputTokens * m.input + outputTokens * m.output).toFixed(6))
      const rateMultiplier = i % 3 === 0 ? 1.5 : 1
      const actualCost = Number((totalCost * rateMultiplier).toFixed(6))
      id += 1
      logs.push({
        id,
        user_id: 2,
        api_key_id: i % 3 === 0 ? 102 : 101,
        account_id: null,
        request_id: 'demo-' + id,
        model: m.name,
        response_model: m.name,
        service_tier: null,
        reasoning_effort: m.name.startsWith('o3') ? 'medium' : null,
        inbound_endpoint: ENDPOINTS[i % ENDPOINTS.length],
        upstream_endpoint: ENDPOINTS[i % ENDPOINTS.length],
        group_id: i % 3 === 0 ? 2 : 1,
        subscription_id: null,
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        cache_creation_tokens: i % 4 === 0 ? 640 : 0,
        cache_read_tokens: i % 3 === 0 ? 1280 : 0,
        cache_creation_5m_tokens: i % 4 === 0 ? 640 : 0,
        cache_creation_1h_tokens: 0,
        input_cost: Number((inputTokens * m.input).toFixed(6)),
        output_cost: Number((outputTokens * m.output).toFixed(6)),
        cache_creation_cost: i % 4 === 0 ? 0.0016 : 0,
        cache_read_cost: i % 3 === 0 ? 0.0004 : 0,
        total_cost: totalCost,
        actual_cost: actualCost,
        rate_multiplier: rateMultiplier,
        // 每 5 条来一条长上下文计费，让费用列的「长上下文」标签在演示里可见
        long_context_billing_applied: i % 5 === 2,
        billing_type: 0,
        request_type: i % 2 === 0 ? 'stream' : 'sync',
        stream: i % 2 === 0,
        native_compaction_v2: false,
        duration_ms: 900 + ((i * 173) % 4200),
        first_token_ms: 220 + ((i * 91) % 900),
        image_count: 0,
        image_size: null,
        image_input_size: null,
        image_output_size: null,
        image_size_source: null,
        image_size_breakdown: null,
        image_input_tokens: 0,
        image_input_cost: 0,
        image_output_tokens: 0,
        image_output_cost: 0,
        user_agent: 'demo-client/1.0',
        ip_address: '203.0.113.24',
        cache_ttl_overridden: false,
        // 演示里混合三种计费模式：按 token（空值即默认）、按次、按图片。
        // 全填 null 会让整列都显示「按 Token」，看不出这一列的作用。
        billing_mode: i % 7 === 3 ? 'per_request' : i % 11 === 5 ? 'image' : null,
        created_at: iso(day, 8 + (i % 12), (i * 7) % 60),
        api_key: i % 3 === 0
          ? { id: 102, name: '测试环境' } as ApiKey
          : { id: 101, name: '生产环境' } as ApiKey,
        group: i % 3 === 0 ? DEMO_GROUPS[1] : DEMO_GROUPS[0],
      })
    }
  }
  return logs
}

/** 演示错误请求：列表字段与 /usage/errors 对齐，详情弹窗再补 error_body。 */
export interface DemoErrorRequest extends UserErrorRequestDetail {
  /** 仅演示筛选用：真实接口的列表不返回 api_key_id，筛选由后端完成。 */
  api_key_id: number
}

/**
 * 演示错误请求（最近 7 天，20 条）。
 *
 * 覆盖认证、限流、余额、参数、上游 5xx 等分类，让「错误请求」页签有真实内容：
 * 表格筛选、排序、分页与详情弹窗都能在这份数据上操作。
 */
export function makeErrorRequests(): DemoErrorRequest[] {
  const scenarios: Array<{
    status_code: number
    category: string
    message: string
    platform: string
    model: string
    endpoint: string
  }> = [
    { status_code: 429, category: 'rate_limit', message: 'Rate limit exceeded: retry after 20s', platform: 'openai', model: 'gpt-4o', endpoint: '/v1/chat/completions' },
    { status_code: 500, category: 'upstream', message: 'Upstream returned 500 Internal Server Error', platform: 'anthropic', model: 'claude-sonnet-4-5', endpoint: '/v1/messages' },
    { status_code: 502, category: 'service_unavailable', message: 'Bad gateway from upstream provider', platform: 'gemini', model: 'gemini-2.5-pro', endpoint: '/v1/chat/completions' },
    { status_code: 401, category: 'auth', message: 'Invalid API key provided', platform: 'openai', model: 'gpt-4.1', endpoint: '/v1/responses' },
    { status_code: 400, category: 'invalid_request', message: 'max_tokens must be greater than 0', platform: 'openai', model: 'gpt-4o', endpoint: '/v1/chat/completions' },
    { status_code: 403, category: 'quota', message: 'Insufficient balance for this request', platform: 'anthropic', model: 'claude-haiku-4-5', endpoint: '/v1/messages' },
    { status_code: 504, category: 'upstream', message: 'Upstream request timeout after 60s', platform: 'openai', model: 'o3-mini', endpoint: '/v1/responses' },
    { status_code: 503, category: 'service_unavailable', message: 'No available channel for model', platform: 'gemini', model: 'gemini-2.5-pro', endpoint: '/v1/embeddings' },
    { status_code: 429, category: 'rate_limit', message: 'Concurrency limit reached for group', platform: 'anthropic', model: 'claude-sonnet-4-5', endpoint: '/v1/messages' },
    { status_code: 500, category: 'internal', message: 'Internal error while writing usage record', platform: 'openai', model: 'gpt-4.1', endpoint: '/v1/chat/completions' },
    { status_code: 404, category: 'invalid_request', message: 'The model does not exist', platform: 'openai', model: 'text-embedding-3-small', endpoint: '/v1/embeddings' },
    { status_code: 408, category: 'upstream', message: 'Upstream request timeout', platform: 'anthropic', model: 'claude-haiku-4-5', endpoint: '/v1/messages' },
  ]
  const perDay = [3, 3, 3, 2, 3, 3, 3]
  const rows: DemoErrorRequest[] = []
  let id = 9000
  let index = 0
  for (let day = 0; day < perDay.length; day += 1) {
    for (let n = 0; n < perDay[day]; n += 1) {
      const scenario = scenarios[index % scenarios.length]
      const keyId = index === 17 ? 103 : index % 4 === 0 ? 102 : 101
      const keyName = keyId === 103 ? '已停用的旧密钥' : keyId === 102 ? '测试环境' : '生产环境'
      const requestType = [1, 2, 3][index % 3]
      id += 1
      rows.push({
        id,
        created_at: iso(day, 9 + ((index * 3) % 12), (index * 13) % 60),
        model: scenario.model,
        inbound_endpoint: scenario.endpoint,
        status_code: scenario.status_code,
        category: scenario.category,
        platform: scenario.platform,
        message: scenario.message,
        key_name: keyName,
        key_deleted: keyId === 103,
        client_ip: '203.0.113.' + (24 + (index % 6)),
        group_name: index % 3 === 0 ? DEMO_GROUPS[1].name : DEMO_GROUPS[0].name,
        request_type: requestType,
        stream: requestType !== 1,
        user_agent: ['demo-client/1.0', 'openai-python/1.52.0', 'claude-cli/2.0.1'][index % 3],
        api_key_id: keyId,
        error_body: JSON.stringify({
          error: {
            message: scenario.message,
            type: scenario.category,
            code: scenario.status_code,
          },
        }, null, 2),
        upstream_status_code: scenario.status_code >= 500 || scenario.status_code === 429 ? scenario.status_code : undefined,
      })
      index += 1
    }
  }
  return rows
}

/**
 * 把一条用量记录归到某个小时桶：date 用 "YYYY-MM-DD HH:00"，与真实后端一致。
 *
 * 用**本地时间**而不是直接截 ISO 串：后端返回的就是本地小时
 * （实测种子数据本地 12:56 的调用对应 "2026-12-08 12:00"），
 * 截 ISO 串会得到 UTC 小时，东八区下会整体偏 8 小时。
 */
function hourKey(createdAt: string): string {
  const d = new Date(createdAt)
  const pad = (n: number) => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':00'
}

/**
 * 由用量记录聚合出趋势。
 *
 * - granularity='day'（默认）：固定 7 天窗口，空天也保留 —— 7 天趋势图需要连续刻度。
 * - granularity='hour'：只输出有数据的小时，和真实后端一致（后端对无数据的桶不返回点）。
 */
export function aggregateTrend(logs: UsageLog[], granularity: 'day' | 'hour' = 'day'): TrendDataPoint[] {
  if (granularity === 'hour') {
    const byHour = new Map<string, TrendDataPoint>()
    for (const log of logs) {
      const key = hourKey(log.created_at)
      let row = byHour.get(key)
      if (!row) {
        row = {
          date: key,
          requests: 0,
          input_tokens: 0,
          output_tokens: 0,
          cache_creation_tokens: 0,
          cache_read_tokens: 0,
          total_tokens: 0,
          cost: 0,
          actual_cost: 0,
        }
        byHour.set(key, row)
      }
      row.requests += 1
      row.input_tokens += log.input_tokens
      row.output_tokens += log.output_tokens
      row.cache_creation_tokens += log.cache_creation_tokens
      row.cache_read_tokens += log.cache_read_tokens
      row.total_tokens += log.input_tokens + log.output_tokens + log.cache_creation_tokens + log.cache_read_tokens
      row.cost = Number((row.cost + log.total_cost).toFixed(6))
      row.actual_cost = Number((row.actual_cost + log.actual_cost).toFixed(6))
    }
    return [...byHour.values()].sort((a, b) => a.date.localeCompare(b.date))
  }

  const byDate = new Map<string, TrendDataPoint>()
  for (let day = 6; day >= 0; day -= 1) {
    const date = ymd(day)
    byDate.set(date, {
      date,
      requests: 0,
      input_tokens: 0,
      output_tokens: 0,
      cache_creation_tokens: 0,
      cache_read_tokens: 0,
      total_tokens: 0,
      cost: 0,
      actual_cost: 0,
    })
  }
  for (const log of logs) {
    const date = log.created_at.slice(0, 10)
    const row = byDate.get(date)
    if (!row) continue
    row.requests += 1
    row.input_tokens += log.input_tokens
    row.output_tokens += log.output_tokens
    row.cache_creation_tokens += log.cache_creation_tokens
    row.cache_read_tokens += log.cache_read_tokens
    row.total_tokens += log.input_tokens + log.output_tokens + log.cache_creation_tokens + log.cache_read_tokens
    row.cost = Number((row.cost + log.total_cost).toFixed(6))
    row.actual_cost = Number((row.actual_cost + log.actual_cost).toFixed(6))
  }
  return Array.from(byDate.values())
}

/** 由用量记录聚合出模型分布 */
export function aggregateModels(logs: UsageLog[]): ModelStat[] {
  const byModel = new Map<string, ModelStat>()
  for (const log of logs) {
    let row = byModel.get(log.model)
    if (!row) {
      row = {
        model: log.model,
        requests: 0,
        input_tokens: 0,
        output_tokens: 0,
        cache_creation_tokens: 0,
        cache_read_tokens: 0,
        total_tokens: 0,
        cost: 0,
        actual_cost: 0,
      }
      byModel.set(log.model, row)
    }
    row.requests += 1
    row.input_tokens += log.input_tokens
    row.output_tokens += log.output_tokens
    row.cache_creation_tokens += log.cache_creation_tokens
    row.cache_read_tokens += log.cache_read_tokens
    row.total_tokens += log.input_tokens + log.output_tokens
    row.cost = Number((row.cost + log.total_cost).toFixed(6))
    row.actual_cost = Number((row.actual_cost + log.actual_cost).toFixed(6))
  }
  return Array.from(byModel.values()).sort((a, b) => b.requests - a.requests)
}

/** 由用量记录聚合出分组分布 */
export function aggregateGroups(logs: UsageLog[]): GroupStat[] {
  const byGroup = new Map<number, GroupStat>()
  for (const log of logs) {
    const gid = log.group_id ?? 0
    let row = byGroup.get(gid)
    if (!row) {
      row = {
        group_id: gid,
        group_name: DEMO_GROUPS.find((g) => g.id === gid)?.name ?? '未分组',
        requests: 0,
        total_tokens: 0,
        cost: 0,
        actual_cost: 0,
      }
      byGroup.set(gid, row)
    }
    row.requests += 1
    row.total_tokens += log.input_tokens + log.output_tokens
    row.cost = Number((row.cost + log.total_cost).toFixed(6))
    row.actual_cost = Number((row.actual_cost + log.actual_cost).toFixed(6))
  }
  return Array.from(byGroup.values()).sort((a, b) => b.requests - a.requests)
}

/**
 * 演示用的公开配置。
 *
 * 为什么是函数而不是直接用 DEMO_SETTINGS：版本号要等 DOM 里的
 * `#app-version-info` 就绪才能读（它在 index.html 中位于模块脚本之后），
 * 而模块级常量求值时还拿不到。bootstrap.ts 在 mount 前调用本函数。
 */
export function makeDemoSettings(): PublicSettings {
  return { ...DEMO_SETTINGS, version: runtimeVersion() }
}

/** 演示公告 */
export function makeAnnouncements(): UserAnnouncement[] {
  const buildTime = runtimeBuildTime()
  const daysBeforeBuild = (days: number): string => {
    const date = new Date(buildTime)
    date.setDate(date.getDate() - days)
    return date.toISOString()
  }
  return [
    {
      id: 12,
      title: '演示站说明',
      content: [
        '这是一个只跑在浏览器内存里的演示站：所有数据都是假的，刷新页面会回到初始状态，不连接任何真实后端。',
        '',
        '- 演示账号：' + DEMO_EMAIL + ' / ' + DEMO_PASSWORD,
        '- 源码仓库：[' + ATTRIBUTION.name + '](' + ATTRIBUTION.repository + ')',
        '- 当前版本：`' + runtimeVersion() + '`',
        '',
        '它展示的是 sub2api-web-simple-theme 的用户端界面。',
      ].join('\n'),
      notify_mode: 'popup',
      starts_at: buildTime,
      created_at: buildTime,
      updated_at: buildTime,
    },
    {
      id: 11,
      title: '新模型上线：gemini-2.5-pro',
      content: '默认分组已接入 gemini-2.5-pro，按官方价计费。',
      notify_mode: 'silent',
      starts_at: daysBeforeBuild(3),
      created_at: daysBeforeBuild(3),
      updated_at: daysBeforeBuild(3),
    },
  ]
}

/** 演示订阅 */
export function makeSubscriptions(): UserSubscription[] {
  return [
    {
      id: 9001,
      user_id: 2,
      group_id: 3,
      status: 'active',
      starts_at: iso(12),
      daily_usage_usd: 1.42,
      weekly_usage_usd: 6.18,
      monthly_usage_usd: 14.06,
      daily_window_start: iso(0, 0, 0),
      weekly_window_start: iso(3, 0, 0),
      monthly_window_start: iso(12, 0, 0),
      created_at: iso(12),
      updated_at: iso(0),
      expires_at: iso(-18),
      group: DEMO_GROUPS[2],
    },
  ]
}

export function makeSubscriptionProgress(): SubscriptionProgress[] {
  return [
    {
      subscription_id: 9001,
      daily: { used: 1.42, limit: 5, percentage: 28.4, reset_in_seconds: 21600 },
      weekly: { used: 6.18, limit: 25, percentage: 24.7, reset_in_seconds: 190000 },
      monthly: { used: 14.06, limit: 100, percentage: 14.1, reset_in_seconds: 900000 },
      expires_at: iso(-18),
      days_remaining: 18,
    },
  ]
}

/**
 * 公告已读状态的存储键。
 *
 * 用 sessionStorage 而不是 localStorage，语义正好是想要的：
 *   - 同一标签页内刷新：sessionStorage 保留 → 不再重复弹，不挡演示；
 *   - 新开标签页 / 新窗口进来：sessionStorage 是全新的 → 再弹一次。
 * 换句话说「每次进入站点弹一次」，而不是「这个浏览器只弹一次」。
 */
const READ_ANNOUNCEMENT_STORAGE_KEY = 'sub2api-demo:read-announcements'

/** 演示公告已读状态（读 sessionStorage，同一标签页内只弹一次） */
export function makeReadAnnouncementIds(): Set<number> {
  if (typeof window === 'undefined') return new Set<number>()
  try {
    const raw = window.sessionStorage.getItem(READ_ANNOUNCEMENT_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return new Set<number>()
    return new Set(parsed.filter((id): id is number => typeof id === 'number'))
  } catch {
    // 隐私模式等场景读不到 sessionStorage：退化成「刷新后重弹」，不影响页面
    return new Set<number>()
  }
}

/** 记住一条已读公告（写 sessionStorage；写失败只影响「不再重弹」，不影响演示） */
export function rememberReadAnnouncementId(id: number): void {
  if (typeof window === 'undefined') return
  try {
    const ids = makeReadAnnouncementIds()
    ids.add(id)
    window.sessionStorage.setItem(READ_ANNOUNCEMENT_STORAGE_KEY, JSON.stringify([...ids]))
  } catch {
    /* 忽略：存储不可用时公告会再弹一次，属于可接受降级 */
  }
}

/** 演示用量统计（供 /usage/stats 用，按日期范围粗算） */
export function buildUsageStats(logs: UsageLog[]): Record<string, unknown> {
  const totalRequests = logs.length
  const totalInput = logs.reduce((s, l) => s + l.input_tokens, 0)
  const totalOutput = logs.reduce((s, l) => s + l.output_tokens, 0)
  const totalCacheCreation = logs.reduce((s, l) => s + l.cache_creation_tokens, 0)
  const totalCacheRead = logs.reduce((s, l) => s + l.cache_read_tokens, 0)
  const totalCost = logs.reduce((s, l) => s + l.total_cost, 0)
  const totalActual = logs.reduce((s, l) => s + l.actual_cost, 0)
  const durations = logs.map((l) => l.duration_ms ?? 0).filter((v) => v > 0)
  const endpoints = new Map<string, { endpoint: string; requests: number; total_tokens: number; cost: number; actual_cost: number }>()
  for (const log of logs) {
    const key = log.inbound_endpoint ?? '/v1/chat/completions'
    let row = endpoints.get(key)
    if (!row) {
      row = { endpoint: key, requests: 0, total_tokens: 0, cost: 0, actual_cost: 0 }
      endpoints.set(key, row)
    }
    row.requests += 1
    row.total_tokens += log.input_tokens + log.output_tokens
    row.cost = Number((row.cost + log.total_cost).toFixed(6))
    row.actual_cost = Number((row.actual_cost + log.actual_cost).toFixed(6))
  }
  const models: Record<string, number> = {}
  for (const log of logs) models[log.model] = (models[log.model] ?? 0) + 1
  return {
    total_requests: totalRequests,
    total_input_tokens: totalInput,
    total_output_tokens: totalOutput,
    total_cache_tokens: totalCacheCreation + totalCacheRead,
    total_cache_read_tokens: totalCacheRead,
    total_cache_creation_tokens: totalCacheCreation,
    total_tokens: totalInput + totalOutput + totalCacheCreation + totalCacheRead,
    total_cost: Number(totalCost.toFixed(6)),
    total_actual_cost: Number(totalActual.toFixed(6)),
    average_duration_ms: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0,
    models,
    endpoints: Array.from(endpoints.values()).sort((a, b) => b.requests - a.requests),
    upstream_endpoints: [],
    endpoint_paths: [],
  }
}

export { iso, ymd }
