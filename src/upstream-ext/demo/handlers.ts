/**
 * src/upstream-ext/demo/handlers.ts —— 演示站的「内存后端」
 * ======================================================
 *
 * 只覆盖用户端会用到的端点（约 40 个），形状对齐 src/types 与 src/api 的读取方式。
 * 写操作（建密钥、改资料、兑换、下单等）直接改内存，刷新即还原。
 *
 * 设计取舍：
 *   - 认不出的路径一律返回空壳（列表给分页壳、对象给 {}），保证任何漏网页面都不白屏；
 *   - 不返回 401：client.ts 里 401 会 window.location.href = '/login'（绝对路径），
 *     在 GitHub Pages 子路径下会跳丢，所以演示站永远认为「已登录」；
 *   - 登录只接受演示账号（登录页已预填，访客点一下即可），
 *     输错时返回 400 并把错误显示在登录框上，与真实站点行为一致。
 */
import type { ApiKey, User, UserAnnouncement, UserSubscription } from '@/types'
import { BILLING_MODE_TOKEN } from '@/utils/billingMode'
import { DemoHttpError, type DemoRequest } from './adapter'
import {
  DEMO_EMAIL,
  DEMO_GROUPS,
  DEMO_PASSWORD,
  DEMO_SETTINGS,
  aggregateGroups,
  aggregateModels,
  aggregateTrend,
  buildUsageStats,
  makeAnnouncements,
  makeErrorRequests,
  makeKeys,
  makeSubscriptionProgress,
  makeSubscriptions,
  makeUsageLogs,
  makeReadAnnouncementIds,
  makeUser,
  rememberReadAnnouncementId,
  ymd,
} from './data'

interface DemoState {
  user: User
  keys: ApiKey[]
  usageLogs: ReturnType<typeof makeUsageLogs>
  errorRequests: ReturnType<typeof makeErrorRequests>
  announcements: UserAnnouncement[]
  readAnnouncementIds: Set<number>
  subscriptions: UserSubscription[]
  nextKeyId: number
}

/** 内存状态：整个应用生命周期只有这一份 */
const state: DemoState = {
  user: makeUser(),
  keys: makeKeys(),
  usageLogs: makeUsageLogs(),
  errorRequests: makeErrorRequests(),
  announcements: makeAnnouncements(),
  // 已读状态从 localStorage 恢复：刷新后「演示站说明」不再重复弹出
  readAnnouncementIds: makeReadAnnouncementIds(),
  subscriptions: makeSubscriptions(),
  nextKeyId: 200,
}

/** 演示会话的 token（前端只把它当字符串存取） */
const DEMO_TOKEN = 'demo-access-token'
const DEMO_REFRESH_TOKEN = 'demo-refresh-token'

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

/** 通用分页壳 */
function paginate<T>(items: T[], page: number, pageSize: number) {
  const total = items.length
  const pages = pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1
  const start = (page - 1) * pageSize
  return {
    items: items.slice(start, start + pageSize),
    total,
    page,
    page_size: pageSize,
    pages,
  }
}

function authResponse() {
  return {
    access_token: DEMO_TOKEN,
    refresh_token: DEMO_REFRESH_TOKEN,
    expires_in: 60 * 60 * 24 * 30,
    token_type: 'Bearer',
    user: { ...state.user, run_mode: 'standard' },
  }
}

/** 日期过滤：把 usageLogs 按 start_date / end_date 收窄 */
/** 请求里的粒度参数：只认 'hour'，其余一律按天。 */
function granularityOf(params: Record<string, unknown>): 'day' | 'hour' {
  return str(params.granularity) === 'hour' ? 'hour' : 'day'
}

function filterLogsByDate(params: Record<string, unknown>) {
  const start = str(params.start_date)
  const end = str(params.end_date)
  const apiKeyId = params.api_key_id === undefined ? null : num(params.api_key_id, -1)
  const model = str(params.model)
  return state.usageLogs.filter((log) => {
    const date = log.created_at.slice(0, 10)
    if (start && date < start) return false
    if (end && date > end) return false
    if (apiKeyId !== null && apiKeyId > 0 && log.api_key_id !== apiKeyId) return false
    if (model && log.model !== model) return false
    return true
  })
}

/** 排序方向：缺省按倒序，与用户端列表默认一致。 */
function sortOrderOf(params: Record<string, unknown>): 'asc' | 'desc' {
  return str(params.sort_order) === 'asc' ? 'asc' : 'desc'
}

/** 用量明细排序：页面上的「时间」列头会传 sort_by=created_at / sort_order。 */
function sortUsageLogs(logs: ReturnType<typeof makeUsageLogs>, params: Record<string, unknown>) {
  const sortBy = str(params.sort_by, 'created_at')
  const order = sortOrderOf(params)
  const keyOf = (log: (typeof logs)[number]) => sortBy === 'model' ? log.model : log.created_at
  return [...logs].sort((a, b) => {
    const av = keyOf(a)
    const bv = keyOf(b)
    const diff = typeof av === 'number' && typeof bv === 'number'
      ? av - bv
      : String(av).localeCompare(String(bv))
    return order === 'asc' ? diff : -diff
  })
}

/** 错误请求筛选：对齐 /usage/errors 的常用查询参数。 */
function filterErrorRequests(params: Record<string, unknown>) {
  const start = str(params.start_date)
  const end = str(params.end_date)
  const apiKeyId = params.api_key_id === undefined || params.api_key_id === null ? null : num(params.api_key_id, -1)
  const model = str(params.model).toLowerCase()
  const category = str(params.category)
  const statusCode = params.status_code === undefined || params.status_code === null ? null : num(params.status_code, -1)
  return state.errorRequests.filter((row) => {
    const date = row.created_at.slice(0, 10)
    if (start && date < start) return false
    if (end && date > end) return false
    if (apiKeyId !== null && apiKeyId > 0 && row.api_key_id !== apiKeyId) return false
    if (model && !row.model.toLowerCase().includes(model)) return false
    if (category && row.category !== category) return false
    if (statusCode !== null && statusCode > 0 && row.status_code !== statusCode) return false
    return true
  })
}

/** 错误请求排序：列头支持 model / status_code / created_at。 */
function sortErrorRequests(rows: ReturnType<typeof makeErrorRequests>, params: Record<string, unknown>) {
  const sortBy = str(params.sort_by, 'created_at')
  const order = sortOrderOf(params)
  const keyOf = (row: (typeof rows)[number]) =>
    sortBy === 'model' ? row.model : sortBy === 'status_code' || sortBy === 'status' ? row.status_code : row.created_at
  return [...rows].sort((a, b) => {
    const av = keyOf(a)
    const bv = keyOf(b)
    const diff = typeof av === 'number' && typeof bv === 'number'
      ? av - bv
      : String(av).localeCompare(String(bv))
    return order === 'asc' ? diff : -diff
  })
}

/** 近 N 天的记录（演示站固定 7 天窗口） */
function recentLogs(days: number) {
  const from = ymd(days - 1)
  return state.usageLogs.filter((log) => log.created_at.slice(0, 10) >= from)
}

/** 演示模型广场数据 */
function modelPlaza() {
  const models = [
    { name: 'gpt-4o', platform: 'openai', input: 2.5, output: 10 },
    { name: 'gpt-4.1', platform: 'openai', input: 2, output: 8 },
    { name: 'claude-sonnet-4-5', platform: 'anthropic', input: 3, output: 15 },
    { name: 'claude-haiku-4-5', platform: 'anthropic', input: 0.8, output: 4 },
    { name: 'gemini-2.5-pro', platform: 'gemini', input: 1.25, output: 10 },
    { name: 'o3-mini', platform: 'openai', input: 1.1, output: 4.4 },
  ]
  return {
    description: '演示数据：价格为「每百万 token 的美元价」，仅用于展示排版。',
    groups: DEMO_GROUPS.filter((g) => g.subscription_type === 'standard').map((group) => ({
      id: group.id,
      name: group.name,
      description: group.description ?? '',
      platform: group.platform,
      subscription_type: group.subscription_type,
      rate_multiplier: group.rate_multiplier,
      peak_rate_enabled: false,
      peak_start: '09:00',
      peak_end: '18:00',
      peak_rate_multiplier: 1,
      is_exclusive: false,
      image_rate_independent: false,
      image_rate_multiplier: 1,
      video_rate_independent: false,
      video_rate_multiplier: 1,
      long_context_pricing_enabled: false,
      models: models.map((m) => ({
        name: m.name,
        platform: m.platform,
        pricing: {
          // 必须用 BILLING_MODE_TOKEN（'token'）：模型广场按它筛选计费方式与价格档，
          // 写成 'per_token' 不在允许列表里，价格会被整段丢弃、卡片显示「未配置定价」。
          billing_mode: BILLING_MODE_TOKEN,
          input_price: m.input / 1_000_000,
          output_price: m.output / 1_000_000,
          cache_write_price: (m.input / 1_000_000) * 1.25,
          cache_read_price: (m.input / 1_000_000) * 0.1,
          image_input_price: null,
          image_output_price: null,
          per_request_price: null,
          intervals: [],
        },
        official_pricing: {
          input_price: m.input / 1_000_000,
          output_price: m.output / 1_000_000,
          cache_write_price: (m.input / 1_000_000) * 1.25,
          cache_read_price: (m.input / 1_000_000) * 0.1,
        },
      })),
    })),
  }
}

/** 演示可用渠道 */
function availableChannels() {
  const platform = (name: string, models: string[]) => ({
    platform: name,
    groups: DEMO_GROUPS.map((g) => ({
      id: g.id,
      name: g.name,
      description: g.description ?? '',
      rate_multiplier: g.rate_multiplier,
      subscription_type: g.subscription_type,
    })),
    supported_models: models.map((m) => ({ name: m, platform: name, pricing: null })),
  })
  return [
    {
      name: '官方直连',
      description: '演示数据：OpenAI / Anthropic 官方渠道',
      platforms: [
        platform('openai', ['gpt-4o', 'gpt-4.1', 'o3-mini']),
        platform('anthropic', ['claude-sonnet-4-5', 'claude-haiku-4-5']),
      ],
    },
  ]
}

/** 演示渠道监控（v2 视图要的几个端点） */
function monitorDimensions() {
  return {
    platforms: [
      { value: 'openai', label: 'OpenAI', request_count: 62 },
      { value: 'anthropic', label: 'Anthropic', request_count: 34 },
      { value: 'gemini', label: 'Gemini', request_count: 11 },
    ],
    groups: DEMO_GROUPS.map((g) => ({ id: g.id, name: g.name, platform: g.platform, request_count: 20 })),
    models: aggregateModels(state.usageLogs).map((m) => ({
      value: m.model,
      label: m.model,
      platform: 'openai',
      request_count: m.requests,
    })),
  }
}

function monitorMetric(successRate = 0.98) {
  const requests = 120
  const errors = Math.round(requests * (1 - successRate))
  return {
    success_requests: requests - errors,
    error_requests: errors,
    request_count: requests,
    token_count: 184_000,
    rpm: 3.4,
    tpm: 5200,
    error_rate: 1 - successRate,
    cache_rate: 0.32,
    cache_rate_numerator: 58,
    cache_rate_denominator: 180,
    ttft: { p50: 640, p90: 1180, p99: 2100, avg: 720 },
    duration: { p50: 2400, p90: 5200, p99: 8600, avg: 2800 },
  }
}

function monitorHealth() {
  return {
    overall: 'healthy',
    error_rate: 'healthy',
    ttft: 'healthy',
    cache: 'healthy',
    score: 92,
    error_rate_score: 95,
    ttft_score: 90,
    cache_score: 88,
    minimum_sample: 20,
  }
}

function monitorCoverage() {
  const now = new Date().toISOString()
  return {
    requested_start: now,
    requested_end: now,
    coverage_start: now,
    data_through: now,
    computed_at: now,
    aggregation_lag_seconds: 30,
    coverage_complete: true,
    bucket_seconds: 3600,
  }
}

function channelMonitorDetail(id: number) {
  const details: Record<number, unknown> = {
    1: {
      id: 1,
      name: 'OpenAI 主渠道',
      provider: 'openai',
      group_name: '默认分组',
      models: [
        { model: 'gpt-4o', latest_status: 'operational', latest_latency_ms: 720, availability_7d: 99.6, availability_15d: 99.3, availability_30d: 99.0, avg_latency_7d_ms: 760 },
        { model: 'gpt-4.1', latest_status: 'operational', latest_latency_ms: 810, availability_7d: 99.4, availability_15d: 99.1, availability_30d: 98.7, avg_latency_7d_ms: 845 },
        { model: 'o3-mini', latest_status: 'degraded', latest_latency_ms: 1680, availability_7d: 97.8, availability_15d: 98.1, availability_30d: 98.3, avg_latency_7d_ms: 1515 },
        { model: 'text-embedding-3-small', latest_status: 'operational', latest_latency_ms: 240, availability_7d: 99.9, availability_15d: 99.8, availability_30d: 99.7, avg_latency_7d_ms: 260 },
      ],
    },
    2: {
      id: 2,
      name: 'Anthropic 主渠道',
      provider: 'anthropic',
      group_name: 'Claude 专用',
      models: [
        { model: 'claude-sonnet-4-5', latest_status: 'operational', latest_latency_ms: 940, availability_7d: 99.1, availability_15d: 99.0, availability_30d: 98.9, avg_latency_7d_ms: 965 },
        { model: 'claude-haiku-4-5', latest_status: 'operational', latest_latency_ms: 520, availability_7d: 99.7, availability_15d: 99.5, availability_30d: 99.4, avg_latency_7d_ms: 540 },
      ],
    },
  }
  return details[id] ?? null
}

function monitorConfig() {
  return {
    version: 2,
    enabled: true,
    refresh_interval_seconds: 300,
    platforms: [
      { platform: 'openai', enabled: true, models: ['gpt-4o', 'gpt-4.1'] },
      { platform: 'anthropic', enabled: true, models: ['claude-sonnet-4-5'] },
    ],
    group_ids: DEMO_GROUPS.map((g) => g.id),
    health_thresholds: {
      minimum_sample: 20,
      warning_error_rate: 0.05,
      critical_error_rate: 0.2,
      target_ttft_ms: 900,
      warning_ttft_ms: 1800,
      critical_ttft_ms: 4000,
      warning_cache_rate: 0.2,
      critical_cache_rate: 0.05,
      error_weight: 0.5,
      ttft_weight: 0.3,
    },
  }
}

function monitorSnapshot() {
  const bucket = new Date().toISOString()
  return {
    config: monitorConfig(),
    coverage: monitorCoverage(),
    metrics: monitorMetric(),
    health: monitorHealth(),
    trend: Array.from({ length: 12 }, (_, i) => ({
      bucket_start: new Date(Date.now() - (11 - i) * 3600_000).toISOString(),
      metrics: monitorMetric(0.95 + (i % 4) * 0.01),
      health: monitorHealth(),
    })),
    bucket,
  }
}

/** 演示订单（我的订单页） */
function demoOrders() {
  const now = Date.now()
  return [
    {
      id: 7001,
      user_id: 2,
      amount: 50,
      pay_amount: 50,
      currency: 'CNY',
      fee_rate: 0,
      payment_type: 'alipay',
      out_trade_no: 'DEMO202612080001',
      status: 'COMPLETED',
      order_type: 'balance',
      created_at: new Date(now - 3 * 86400_000).toISOString(),
      expires_at: new Date(now - 3 * 86400_000 + 30 * 60_000).toISOString(),
      paid_at: new Date(now - 3 * 86400_000 + 60_000).toISOString(),
      completed_at: new Date(now - 3 * 86400_000 + 90_000).toISOString(),
      refund_amount: 0,
    },
    {
      id: 7002,
      user_id: 2,
      amount: 100,
      pay_amount: 100,
      currency: 'CNY',
      fee_rate: 0,
      payment_type: 'wxpay',
      out_trade_no: 'DEMO202612010002',
      status: 'EXPIRED',
      order_type: 'balance',
      created_at: new Date(now - 10 * 86400_000).toISOString(),
      expires_at: new Date(now - 10 * 86400_000 + 30 * 60_000).toISOString(),
      refund_amount: 0,
    },
  ]
}

function paymentConfig() {
  return {
    payment_enabled: true,
    min_amount: 1,
    max_amount: 10000,
    daily_limit: 5000,
    max_pending_orders: 3,
    order_timeout_minutes: 30,
    balance_disabled: false,
    balance_recharge_multiplier: 1,
    subscription_usd_to_cny_rate: 7.2,
    enabled_payment_types: ['alipay', 'wxpay'],
    help_image_url: '',
    help_text: '演示站：不会真的下单，点击后只会在内存里生成一条订单。',
    stripe_publishable_key: 'demo-key-',
  }
}

function methodLimits() {
  return {
    methods: {
      alipay: {
        currency: 'CNY',
        display_name: '支付宝',
        daily_limit: 5000,
        daily_used: 0,
        daily_remaining: 5000,
        single_min: 1,
        single_max: 5000,
        fee_rate: 0,
        available: true,
      },
      wxpay: {
        currency: 'CNY',
        display_name: '微信支付',
        daily_limit: 5000,
        daily_used: 0,
        daily_remaining: 5000,
        single_min: 1,
        single_max: 5000,
        fee_rate: 0,
        available: true,
      },
    },
    global_min: 1,
    global_max: 5000,
  }
}

function subscriptionPlans() {
  return [
    {
      id: 1,
      group_id: 3,
      group_platform: 'openai',
      group_name: '订阅套餐 A',
      rate_multiplier: 0.8,
      daily_limit_usd: 5,
      weekly_limit_usd: 25,
      monthly_limit_usd: 100,
      name: '月付套餐',
      description: '演示数据：每日 $5 额度',
      price: 29,
      original_price: 39,
      currency: 'CNY',
      validity_days: 30,
      validity_unit: 'day',
      features: ['每日 5 美元额度', '全模型可用', '优先排队'],
      for_sale: true,
      sort_order: 1,
    },
    {
      id: 2,
      group_id: 3,
      group_platform: 'openai',
      group_name: '订阅套餐 A',
      rate_multiplier: 0.8,
      daily_limit_usd: 20,
      weekly_limit_usd: 100,
      monthly_limit_usd: 400,
      name: '季付套餐',
      description: '演示数据：每日 $20 额度',
      price: 79,
      currency: 'CNY',
      validity_days: 90,
      validity_unit: 'day',
      features: ['每日 20 美元额度', '全模型可用', '专属客服'],
      for_sale: true,
      sort_order: 2,
    },
  ]
}

function checkoutInfo() {
  return {
    ...methodLimits(),
    plans: subscriptionPlans(),
    balance_disabled: false,
    balance_recharge_multiplier: 1,
    subscription_usd_to_cny_rate: 7.2,
    recharge_fee_rate: 0,
    help_text: '演示站：不会真的下单。',
    help_image_url: '',
    stripe_publishable_key: 'demo-key-',
  }
}

function affiliateDetail() {
  return {
    user_id: 2,
    aff_code: 'DEMO2026',
    inviter_id: null,
    aff_count: 3,
    aff_quota: 12.5,
    aff_frozen_quota: 0,
    aff_history_quota: 30,
    effective_rebate_rate_percent: 10,
    invitees: [
      { user_id: 21, email: 'friend1@example.invalid', username: 'friend1', created_at: ymd(20), total_rebate: 6.5 },
      { user_id: 22, email: 'friend2@example.invalid', username: 'friend2', created_at: ymd(9), total_rebate: 4 },
      { user_id: 23, email: 'friend3@example.invalid', username: 'friend3', created_at: ymd(2), total_rebate: 2 },
    ],
  }
}

function redeemHistory() {
  return [
    {
      id: 1,
      code: 'DEMO-REDEEM-0001',
      type: 'balance',
      value: 20,
      status: 'used',
      used_at: ymd(15),
      created_at: ymd(15),
    },
    {
      id: 2,
      code: 'DEMO-REDEEM-0002',
      type: 'concurrency',
      value: 2,
      status: 'used',
      used_at: ymd(6),
      created_at: ymd(6),
    },
  ]
}

function findKey(id: number): ApiKey {
  const key = state.keys.find((item) => item.id === id)
  if (!key) throw new DemoHttpError(404, '密钥不存在（演示数据）', 'NOT_FOUND')
  return key
}

function makeKeyFromRequest(body: unknown, id: number): ApiKey {
  const input = asRecord(body)
  const groupId = input.group_id === undefined || input.group_id === null ? null : num(input.group_id)
  const group = DEMO_GROUPS.find((g) => g.id === groupId) ?? null
  return {
    id,
    user_id: 2,
    key: 'sk-demo-' + String(id),
    name: str(input.name, '新密钥'),
    group_id: groupId,
    status: 'active',
    ip_whitelist: Array.isArray(input.ip_whitelist) ? (input.ip_whitelist as string[]) : [],
    ip_blacklist: Array.isArray(input.ip_blacklist) ? (input.ip_blacklist as string[]) : [],
    last_used_at: null,
    last_used_ip: null,
    quota: num(input.quota, 0),
    quota_used: 0,
    expires_at: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    current_concurrency: 0,
    group: group ?? undefined,
    rate_limit_5h: num(input.rate_limit_5h, 0),
    rate_limit_1d: num(input.rate_limit_1d, 0),
    rate_limit_7d: num(input.rate_limit_7d, 0),
    usage_5h: 0,
    usage_1d: 0,
    usage_7d: 0,
    window_5h_start: null,
    window_1d_start: null,
    window_7d_start: null,
    reset_5h_at: null,
    reset_1d_at: null,
    reset_7d_at: null,
  }
}

/** 主分发：认不出的路径返回 null，由上层兜底 */
export function handleDemoRequest(request: DemoRequest): unknown {
  const { method, path, params, body } = request
  const p = path

  // ==================== 公开配置 / 安装状态 ====================
  if (p === '/settings/public') return clone(DEMO_SETTINGS)
  if (p === '/setup/status') return { needs_setup: false, step: 'done' }

  // ==================== 鉴权 ====================
  if (p === '/auth/login' && method === 'POST') {
    const input = asRecord(body)
    const email = str(input.email).trim().toLowerCase()
    const password = str(input.password)
    if (email === '' || password === '') {
      throw new DemoHttpError(400, '请填写邮箱和密码', 'INVALID_CREDENTIALS')
    }
    // 只接受演示账号，行为与真实站点一致（登录页已预填，访客点一下即可）。
    // 用 400 而不是 401：401 会触发 client.ts 的 window.location.href = '/login'，
    // 在 GitHub Pages 子路径下会跳丢；400 只会把错误显示在登录框上。
    if (email !== DEMO_EMAIL || password !== DEMO_PASSWORD) {
      throw new DemoHttpError(400, '邮箱或密码错误（演示账号见登录页提示）', 'INVALID_CREDENTIALS')
    }
    return authResponse()
  }
  if (p === '/auth/login/2fa') return authResponse()
  if (p === '/auth/register') return authResponse()
  if (p === '/auth/me') return { ...clone(state.user), run_mode: 'standard' }
  if (p === '/auth/refresh') {
    return {
      access_token: DEMO_TOKEN,
      refresh_token: DEMO_REFRESH_TOKEN,
      expires_in: 60 * 60 * 24 * 30,
      token_type: 'Bearer',
    }
  }
  if (p === '/auth/logout') return { message: 'ok' }
  if (p === '/auth/revoke-all-sessions') return { message: 'ok' }
  if (p === '/auth/send-verify-code') return { message: '演示站不发邮件', countdown: 60 }
  if (p === '/auth/validate-promo-code') return { valid: true, discount: 0, message: '演示站优惠码' }
  if (p === '/auth/validate-invitation-code') return { valid: true }
  if (p === '/auth/forgot-password') return { message: '演示站不发邮件' }
  if (p === '/auth/reset-password') return { message: '演示站不修改密码' }

  // ==================== 用户资料 ====================
  if (p === '/user/profile') return clone(state.user)
  if (p === '/user' && (method === 'PUT' || method === 'PATCH')) {
    const input = asRecord(body)
    const patch: Record<string, unknown> = {}
    for (const key of ['username', 'avatar_url', 'balance_notify_enabled', 'balance_notify_threshold']) {
      if (input[key] !== undefined) patch[key] = input[key]
    }
    state.user = { ...state.user, ...patch, updated_at: new Date().toISOString() } as User
    return clone(state.user)
  }
  if (p === '/user/password') return { message: '演示站不修改密码' }
  if (p === '/user/notify-email/send-code') return { message: '演示站不发邮件', countdown: 60 }
  if (p === '/user/notify-email/verify') return clone(state.user)
  if (p === '/user/notify-email/toggle') return clone(state.user)
  if (p.startsWith('/user/notify-email')) return clone(state.user)
  if (p.startsWith('/user/account-bindings')) return clone(state.user)
  if (p === '/user/aff') return affiliateDetail()
  if (p === '/user/aff/transfer') {
    const transferred = state.user.balance + 12.5
    state.user = { ...state.user, balance: transferred }
    return { transferred_quota: 12.5, balance: transferred }
  }
  if (p === '/user/platform-quotas') {
    return {
      platform_quotas: DEMO_GROUPS.map((g) => ({
        platform: g.platform,
        daily_limit_usd: g.daily_limit_usd,
        weekly_limit_usd: null,
        monthly_limit_usd: null,
        daily_usage_usd: 1.2,
        weekly_usage_usd: 5.6,
        monthly_usage_usd: 18.3,
      })),
    }
  }

  // ==================== TOTP / Passkey / MCP ====================
  if (p === '/user/totp/status') return { enabled: false, enabled_at: null, feature_enabled: true }
  if (p === '/user/totp/verification-method') return { method: 'password' }
  if (p === '/user/totp/send-code') return { success: true }
  if (p === '/user/totp/setup') {
    return {
      secret: '', // 公开示例密钥，仅用于展示二维码排版
      qr_code_url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
      setup_token: 'demo-setup-token',
      countdown: 300,
    }
  }
  if (p === '/user/totp/enable') return { success: true }
  if (p === '/user/totp/disable') return { success: true }
  if (p === '/user/totp/step-up') return { success: true }
  if (p === '/user/passkeys') return []
  if (p.startsWith('/auth/passkey')) return { message: '演示站不支持 Passkey' }
  if (p === '/user/mcp/config') return { resource: 'demo' }
  if (p === '/user/mcp/grants') return []
  if (p.startsWith('/user/mcp')) return { redirect_url: '/dashboard' }

  // ==================== API 密钥 ====================
  if (p === '/keys' && method === 'GET') {
    const page = Math.max(1, num(params.page, 1))
    const pageSize = Math.max(1, num(params.page_size, 20))
    const search = str(params.search).toLowerCase()
    const status = str(params.status)
    const filtered = state.keys.filter((key) => {
      if (search && !key.name.toLowerCase().includes(search) && !key.key.toLowerCase().includes(search)) return false
      if (status && key.status !== status) return false
      return true
    })
    return paginate(clone(filtered), page, pageSize)
  }
  if (p === '/keys' && method === 'POST') {
    const key = makeKeyFromRequest(body, state.nextKeyId)
    state.nextKeyId += 1
    state.keys.unshift(key)
    return clone(key)
  }
  const keyMatch = /^\/keys\/(\d+)$/.exec(p)
  if (keyMatch) {
    const id = Number(keyMatch[1])
    const key = findKey(id)
    if (method === 'GET') return clone(key)
    if (method === 'PUT' || method === 'PATCH') {
      const input = asRecord(body)
      if (input.reset_quota === true) key.quota_used = 0
      if (input.reset_rate_limit_usage === true) {
        key.usage_5h = 0
        key.usage_1d = 0
        key.usage_7d = 0
      }
      if (input.name !== undefined) key.name = str(input.name, key.name)
      if (input.status !== undefined) key.status = input.status as ApiKey['status']
      if (input.quota !== undefined) key.quota = num(input.quota, key.quota)
      if (input.group_id !== undefined) {
        key.group_id = input.group_id === null ? null : num(input.group_id)
        key.group = DEMO_GROUPS.find((g) => g.id === key.group_id)
      }
      key.updated_at = new Date().toISOString()
      return clone(key)
    }
    if (method === 'DELETE') {
      state.keys = state.keys.filter((item) => item.id !== id)
      return { message: '已删除（演示数据，刷新即恢复）' }
    }
  }

  // ==================== 分组 / 渠道 ====================
  if (p === '/groups/available') return clone(DEMO_GROUPS)
  if (p === '/groups/rates') return {}
  if (p === '/channels/available') return availableChannels()

  // ==================== 用量 ====================
  if (p === '/usage' && method === 'GET') {
    const logs = sortUsageLogs(filterLogsByDate(params), params)
    const page = Math.max(1, num(params.page, 1))
    const pageSize = Math.max(1, num(params.page_size, 20))
    return paginate(clone(logs), page, pageSize)
  }
  if (p === '/usage/stats') return buildUsageStats(filterLogsByDate(params))
  if (p === '/usage/dashboard/stats') {
    const logs = recentLogs(7)
    const today = recentLogs(1)
    const sum = (rows: typeof logs, pick: (l: (typeof logs)[number]) => number) =>
      rows.reduce((acc, row) => acc + pick(row), 0)
    const totalCost = sum(logs, (l) => l.total_cost)
    const totalActual = sum(logs, (l) => l.actual_cost)
    const todayCost = sum(today, (l) => l.total_cost)
    const todayActual = sum(today, (l) => l.actual_cost)
    const inputTotal = sum(logs, (l) => l.input_tokens)
    const outputTotal = sum(logs, (l) => l.output_tokens)
    const cacheCreation = sum(logs, (l) => l.cache_creation_tokens)
    const cacheRead = sum(logs, (l) => l.cache_read_tokens)
    const durations = logs.map((l) => l.duration_ms ?? 0).filter((v) => v > 0)
    return {
      total_api_keys: state.keys.length,
      active_api_keys: state.keys.filter((k) => k.status === 'active').length,
      total_requests: logs.length,
      total_input_tokens: inputTotal,
      total_output_tokens: outputTotal,
      total_cache_creation_tokens: cacheCreation,
      total_cache_read_tokens: cacheRead,
      total_tokens: inputTotal + outputTotal + cacheCreation + cacheRead,
      total_cost: Number(totalCost.toFixed(6)),
      total_actual_cost: Number(totalActual.toFixed(6)),
      today_requests: today.length,
      today_input_tokens: sum(today, (l) => l.input_tokens),
      today_output_tokens: sum(today, (l) => l.output_tokens),
      today_cache_creation_tokens: sum(today, (l) => l.cache_creation_tokens),
      today_cache_read_tokens: sum(today, (l) => l.cache_read_tokens),
      today_tokens: sum(today, (l) => l.input_tokens + l.output_tokens),
      today_cost: Number(todayCost.toFixed(6)),
      today_actual_cost: Number(todayActual.toFixed(6)),
      average_duration_ms: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0,
      rpm: 2.4,
      tpm: 3800,
      by_platform: [
        { platform: 'openai', total_requests: 48, total_tokens: 120_000, total_actual_cost: 2.1, today_requests: 7, today_tokens: 18_000, today_actual_cost: 0.3 },
        { platform: 'anthropic', total_requests: 26, total_tokens: 74_000, total_actual_cost: 1.6, today_requests: 4, today_tokens: 11_000, today_actual_cost: 0.2 },
      ],
    }
  }
  if (p === '/usage/dashboard/trend') {
    const logs = filterLogsByDate(params)
    return {
      trend: aggregateTrend(logs, granularityOf(params)),
      start_date: str(params.start_date, ymd(6)),
      end_date: str(params.end_date, ymd(0)),
      granularity: str(params.granularity, 'day'),
    }
  }
  if (p === '/usage/dashboard/models') {
    const logs = filterLogsByDate(params)
    return {
      models: aggregateModels(logs),
      start_date: str(params.start_date, ymd(6)),
      end_date: str(params.end_date, ymd(0)),
    }
  }
  if (p === '/usage/dashboard/snapshot-v2') {
    const logs = filterLogsByDate(params)
    return {
      generated_at: new Date().toISOString(),
      start_date: str(params.start_date, ymd(6)),
      end_date: str(params.end_date, ymd(0)),
      granularity: str(params.granularity, 'day'),
      trend: aggregateTrend(logs, granularityOf(params)),
      models: aggregateModels(logs),
      groups: aggregateGroups(logs),
    }
  }
  if (p === '/usage/dashboard/api-keys-usage') {
    const input = asRecord(body)
    const ids = Array.isArray(input.api_key_ids) ? (input.api_key_ids as number[]).map((v) => num(v)) : []
    const stats: Record<string, unknown> = {}
    for (const id of ids) {
      const rows = state.usageLogs.filter((log) => log.api_key_id === id)
      const today = rows.filter((log) => log.created_at.slice(0, 10) === ymd(0))
      stats[String(id)] = {
        api_key_id: id,
        today_actual_cost: Number(today.reduce((s, l) => s + l.actual_cost, 0).toFixed(6)),
        total_actual_cost: Number(rows.reduce((s, l) => s + l.actual_cost, 0).toFixed(6)),
      }
    }
    return { stats }
  }
  if (p === '/usage/errors' && method === 'GET') {
    const rows = sortErrorRequests(filterErrorRequests(params), params)
    return paginate(clone(rows), Math.max(1, num(params.page, 1)), Math.max(1, num(params.page_size, 20)))
  }
  const errorDetail = /^\/usage\/errors\/(\d+)$/.exec(p)
  if (errorDetail && method === 'GET') {
    const id = Number(errorDetail[1])
    const row = state.errorRequests.find((item) => item.id === id)
    if (!row) throw new DemoHttpError(404, '错误记录不存在（演示数据）', 'NOT_FOUND')
    return clone(row)
  }
  const usageDetail = /^\/usage\/(\d+)$/.exec(p)
  if (usageDetail) {
    const id = Number(usageDetail[1])
    const log = state.usageLogs.find((item) => item.id === id)
    if (!log) throw new DemoHttpError(404, '记录不存在（演示数据）', 'NOT_FOUND')
    return clone(log)
  }

  // ==================== 订阅 ====================
  if (p === '/subscriptions') return clone(state.subscriptions)
  if (p === '/subscriptions/active') return clone(state.subscriptions.filter((s) => s.status === 'active'))
  if (p === '/subscriptions/progress') return makeSubscriptionProgress()
  if (p === '/subscriptions/summary') {
    return {
      active_count: state.subscriptions.filter((s) => s.status === 'active').length,
      subscriptions: state.subscriptions.map((s) => ({
        id: s.id,
        group_name: s.group?.name ?? '订阅分组',
        status: s.status,
        daily_progress: 28,
        weekly_progress: 25,
        monthly_progress: 14,
        expires_at: s.expires_at,
        days_remaining: 18,
      })),
    }
  }
  const subProgress = /^\/subscriptions\/(\d+)\/progress$/.exec(p)
  if (subProgress) return makeSubscriptionProgress()[0]

  // ==================== 兑换 ====================
  if (p === '/redeem' && method === 'POST') {
    const input = asRecord(body)
    const code = str(input.code)
    if (!code) throw new DemoHttpError(400, '请输入兑换码', 'INVALID_CODE')
    state.user = { ...state.user, balance: state.user.balance + 10 }
    return {
      message: '兑换成功（演示数据）',
      type: 'balance',
      value: 10,
      new_balance: state.user.balance,
      new_concurrency: state.user.concurrency,
    }
  }
  if (p === '/redeem/history') {
    return paginate(redeemHistory(), Math.max(1, num(params.page, 1)), Math.max(1, num(params.page_size, 20)))
  }

  // ==================== 支付 ====================
  if (p === '/payment/config') return paymentConfig()
  if (p === '/payment/limits') return methodLimits()
  if (p === '/payment/plans') return subscriptionPlans()
  if (p === '/payment/checkout-info') return checkoutInfo()
  if (p === '/payment/orders/my') {
    return paginate(demoOrders(), Math.max(1, num(params.page, 1)), Math.max(1, num(params.page_size, 20)))
  }
  if (p === '/payment/orders' && method === 'POST') {
    const input = asRecord(body)
    const amount = num(input.amount, 0)
    const id = 7100 + Math.floor(Math.random() * 100)
    return {
      order_id: id,
      amount,
      pay_amount: amount,
      pay_url: '',
      qr_code: '',
      currency: 'CNY',
      fee_rate: 0,
      expires_at: new Date(Date.now() + 30 * 60_000).toISOString(),
      result_type: 'order_created',
    }
  }
  const orderMatch = /^\/payment\/orders\/(\d+)$/.exec(p)
  if (orderMatch) {
    const id = Number(orderMatch[1])
    const order = demoOrders().find((item) => item.id === id) ?? demoOrders()[0]
    return { ...order, id }
  }
  if (/^\/payment\/orders\/\d+\/cancel$/.test(p)) return { message: '已取消（演示数据）' }
  if (/^\/payment\/orders\/\d+\/refund-request$/.test(p)) return { message: '已提交退款申请（演示数据）' }
  if (p === '/payment/orders/refund-eligible-providers') return { provider_instance_ids: [] }
  if (p === '/payment/orders/verify') return { out_trade_no: 'DEMO', status: 'PAID', paid: true, created_at: new Date().toISOString(), expires_at: new Date().toISOString() }
  if (p.startsWith('/payment/public/orders')) {
    return { out_trade_no: 'DEMO', status: 'PAID', paid: true, created_at: new Date().toISOString(), expires_at: new Date().toISOString() }
  }

  // ==================== 公告 ====================
  if (p === '/announcements') {
    return clone(
      state.announcements.map((item) => ({
        ...item,
        read_at: state.readAnnouncementIds.has(item.id) ? new Date().toISOString() : undefined,
      })),
    )
  }
  const readMatch = /^\/announcements\/(\d+)\/read$/.exec(p)
  if (readMatch) {
    const id = Number(readMatch[1])
    state.readAnnouncementIds.add(id)
    // 已读状态写进 localStorage：演示站刷新即重置，但公告只该弹一次
    rememberReadAnnouncementId(id)
    return { message: 'ok' }
  }

  // ==================== 模型广场 / 渠道监控 ====================
  if (p === '/model-plaza') return modelPlaza()
  if (p === '/channel-monitors') {
    return {
      items: [
        {
          id: 1,
          name: 'OpenAI 主渠道',
          provider: 'openai',
          group_name: '默认分组',
          primary_model: 'gpt-4o',
          primary_status: 'operational',
          primary_latency_ms: 720,
          primary_ping_latency_ms: 42,
          availability_7d: 99.6,
          extra_models: [
            { model: 'gpt-4.1', status: 'operational', latency_ms: 810 },
            { model: 'o3-mini', status: 'degraded', latency_ms: 1680 },
          ],
          timeline: Array.from({ length: 12 }, (_, i) => ({
            status: i === 9 ? 'degraded' : 'operational',
            latency_ms: 700 + (i % 5) * 60,
            ping_latency_ms: 40 + (i % 3) * 5,
            checked_at: new Date(Date.now() - (11 - i) * 3600_000).toISOString(),
          })),
        },
        {
          id: 2,
          name: 'Anthropic 主渠道',
          provider: 'anthropic',
          group_name: 'Claude 专用',
          primary_model: 'claude-sonnet-4-5',
          primary_status: 'operational',
          primary_latency_ms: 940,
          primary_ping_latency_ms: 38,
          availability_7d: 99.1,
          extra_models: [{ model: 'claude-haiku-4-5', status: 'operational', latency_ms: 520 }],
          timeline: Array.from({ length: 12 }, (_, i) => ({
            status: 'operational',
            latency_ms: 900 + (i % 4) * 70,
            ping_latency_ms: 36 + (i % 3) * 4,
            checked_at: new Date(Date.now() - (11 - i) * 3600_000).toISOString(),
          })),
        },
      ],
    }
  }
  const monitorDetailMatch = /^\/channel-monitors\/(\d+)\/status$/.exec(p)
  if (monitorDetailMatch) {
    const id = Number(monitorDetailMatch[1])
    const detail = channelMonitorDetail(id)
    if (!detail) throw new DemoHttpError(404, '监控渠道不存在（演示数据）', 'NOT_FOUND')
    return detail
  }
  if (p === '/channel-monitor-v2/dimensions') return monitorDimensions()
  if (p === '/channel-monitor-v2/snapshot') return monitorSnapshot()
  if (p === '/channel-monitor-v2/matrix') {
    return {
      coverage: monitorCoverage(),
      group_by: str(params.group_by, 'model'),
      items: aggregateModels(state.usageLogs).map((m) => ({
        platform: 'openai',
        group_id: 1,
        group_name: '默认分组',
        model: m.model,
        metrics: monitorMetric(0.97),
        health: monitorHealth(),
        buckets: [],
      })),
    }
  }
  if (p === '/channel-monitor-v2/models') {
    return {
      coverage: monitorCoverage(),
      items: aggregateModels(state.usageLogs).map((m) => ({
        platform: 'openai',
        model: m.model,
        metrics: monitorMetric(0.97),
        health: monitorHealth(),
      })),
    }
  }
  if (p === '/channel-monitor-v2/errors') return { coverage: monitorCoverage(), items: [] }
  if (p === '/channel-monitor-v2/users') return { coverage: monitorCoverage(), items: [] }
  if (p === '/admin/channel-monitor-v2/config') return monitorConfig()

  // ==================== 自定义页面 / 法律文档 ====================
  if (p.startsWith('/pages/')) return { slug: p.split('/')[2] ?? '', title: '演示页面', content_md: '', updated_at: new Date().toISOString() }

  return null
}

/** 演示账号提示（登录页用） */
export const DEMO_CREDENTIALS = { email: DEMO_EMAIL, password: DEMO_PASSWORD }
