/**
 * scripts/devstack/seed-data.ts —— 演示用户全页面数据铺设
 * ==========================================================
 *
 * 给 DEMO_USER（usd@local.com）铺满用户端每个页面的演示数据：
 * 仪表盘 / API Keys / 订阅 / 充值购买 / 兑换码 / 推广返佣 / 公告 /
 * 渠道监控 / 模型广场 / 可用渠道 / 个人设置 / 充值（卡密商城入口）。
 *
 * 只走 sub2api 的公开 REST 契约（src/api/** 与 src/types/** 为准），
 * 纯 Node + fetch，不引入任何依赖，不直接写数据库。
 *
 * 幂等：每一类数据都先查列表按名 / 标题 / 类型查重，重复执行不产生重复数据。
 * 每个子步骤失败只 log.warn 不中断（旧版本后端缺接口时不能拦住启动），
 * 结果汇总在返回值 { created, failed } 里。
 *
 * 已知造不出数据的页面（后端契约限制，不是遗漏）：
 * - /usage 用量记录、/key-usage、仪表盘用量图表：usage log 只能由真实网关
 *   调用产生；管理端只有查询与清理接口（src/api/admin/usage.ts），没有
 *   写入 / 导入接口，data-management 也只做备份恢复，故不硬造。
 * - /orders 我的订单与 /payment/qrcode、/payment/result、/payment/stripe、
 *   /payment/airwallex、/payment/stripe-popup：订单只能由真实支付流程产生，
 *   管理端没有建单接口；这里只铺套餐（/purchase 购买页有内容）。
 * - /settings/mcp：MCP 授权需要 MCP_PUBLIC_URL 与完整 OAuth(PKCE) 流程，
 *   开发栈默认未启用，授权列表为空。
 * - /custom/:id 自定义页：正文来自 GET /pages/<slug>，src/api 里没有对应的
 *   管理端上传契约，不猜接口。
 * - /batch-image 为静态教程页，无需数据。
*/

import type { Logger } from './types.ts'

/** seed-data 只用到 log 的四个方法（normalizeLog 的回退也只提供这四个） */
type SeedLogger = Pick<Logger, 'ok' | 'warn' | 'dim' | 'step'>

/** 演示账号（本机 .devstack 固定契约，勿用于任何线上实例） */
export const DEMO_USER = { email: 'usd@local.com', password: 'pw000000', role: 'user', balance: 888 }

/** 松散的 JSON 对象：后端各接口字段很多，只按名读取用到的 */
type JsonObject = Record<string, unknown>

/** 后端返回的实体 id（接口层按 number|string 都能接受，这里不猜后端具体类型） */
type EntityId = number | string

/** api() 的请求选项；token 可为 null（演示用户尚未登录时） */
interface ApiOptions {
  method?: string
  token?: string | null
  body?: unknown
}

/** 后端响应体：多数接口包一层 { data }，错误时带 message / error / reason / code */
interface ApiEnvelope {
  data?: unknown
  message?: string
  error?: string
  reason?: string
  code?: string
  [key: string]: unknown
}

/** api() 的返回：data 为解析后的 JSON 或 null（非 JSON 响应） */
interface ApiResponse {
  status: number
  data: ApiEnvelope | null
}

/** 用户列表项（/admin/users）用到的字段 */
interface UserRow {
  id?: EntityId
  email?: string
  [key: string]: unknown
}

/** 用户详情（/admin/users/:id、/user/profile）用到的字段 */
interface UserDetail {
  id?: EntityId
  balance?: number | string
  username?: string
  [key: string]: unknown
}

/** 登录响应里的 data 载荷 */
interface LoginPayload {
  access_token?: string
}

/** 分组列表项（/admin/groups）用到的字段 */
interface GroupRow {
  id?: EntityId
  name?: string
  [key: string]: unknown
}

/** 我的订阅列表项用到的字段 */
interface SubscriptionRow {
  group_id?: EntityId
  status?: string
  [key: string]: unknown
}

/** API Key 列表项用到的字段 */
interface KeyRow {
  id?: EntityId
  name?: string
  status?: string
  [key: string]: unknown
}

/** 待创建的 Key 规格（body 为创建请求体，inactive 表示建完后要再停用） */
interface KeySpec {
  name: string
  body: JsonObject
  inactive?: boolean
}

/** 渠道列表项用到的字段 */
interface ChannelRow {
  name?: string
  [key: string]: unknown
}

/** 管理端账号列表行（只需 id / name 查重） */
interface AccountRow {
  id?: EntityId
  name?: string
  [key: string]: unknown
}

/** 支付套餐列表项用到的字段 */
interface PlanRow {
  name?: string
  [key: string]: unknown
}

/** 兑换码列表项用到的字段 */
interface RedeemCodeRow {
  code?: string
  type?: string
  value?: number
  status?: string
  used_by?: EntityId | null
  group_id?: EntityId
  [key: string]: unknown
}

/** 待生成的兑换码规格 */
interface RedeemSpec {
  type: string
  value: number
  count: number
  groupId?: EntityId
  body: JsonObject
}

/** 兑换记录列表项用到的字段 */
interface RedeemHistoryRow {
  type?: string
  [key: string]: unknown
}

/** 公告列表项用到的字段 */
interface AnnouncementRow {
  title?: string
  [key: string]: unknown
}

/** 推广概览（/admin/affiliates/users/:id/overview）用到的字段 */
interface AffiliateOverview {
  rebate_rate_percent?: number
  aff_code?: string
  [key: string]: unknown
}

/** 推广信息（/user/aff）用到的字段 */
interface AffiliateInfo {
  aff_code?: string
  invitees?: unknown[]
  [key: string]: unknown
}

/** 公开设置（/settings/public）用到的字段 */
interface PublicSettings {
  registration_enabled?: boolean
  turnstile_enabled?: boolean
  tencent_captcha_enabled?: boolean
  aliyun_captcha_enabled?: boolean
  email_verify_enabled?: boolean
  invitation_code_enabled?: boolean
  [key: string]: unknown
}

/** 自定义菜单项（settings.custom_menu_items）用到的字段 */
interface CustomMenuItem {
  id?: string
  label?: string
  icon_svg?: string
  url?: string
  visibility?: string
  sort_order?: number
  [key: string]: unknown
}

/** 系统设置（/admin/settings）：按功能开关名读取，其余字段不枚举 */
interface SystemSettings {
  subscription_enabled?: boolean
  model_plaza_enabled?: boolean
  available_channels_enabled?: boolean
  affiliate_enabled?: boolean
  channel_monitor_enabled?: boolean
  channel_monitor_mode?: string
  model_plaza_description?: string
  custom_menu_items?: CustomMenuItem[]
  [key: string]: unknown
}

/** 支付配置（/admin/payment/config）用到的字段 */
interface PaymentConfig {
  enabled?: boolean
  [key: string]: unknown
}

/** 渠道监控列表项用到的字段 */
interface MonitorRow {
  id?: EntityId
  name?: string
  [key: string]: unknown
}

/** 子步骤失败记录 */
export interface SeedFailure {
  step: string
  message: string
}

/** seedDemoData 的汇总 */
export interface SeedSummary {
  created: number
  failed: SeedFailure[]
}

/** seedDemoData 的入参 */
export interface SeedDemoOptions {
  baseUrl: string
  adminToken: string
  log?: Logger | null
}

/** 被邀请人（推广返佣页的邀请记录来源；注册失败只 warn） */
const INVITEE = { email: 'usd-invitee@local.com', password: 'pw000000' }

const COMPLIANCE_PHRASE =
  'I have read, understood, and agree to the Sub2API Deployment and Operation Compliance Commitment'

const STD_GROUP = '演示-标准分组'
const SUB_GROUP = '演示-订阅分组'
const CHANNEL_NAME = '演示渠道'
const PLAN_NAME = '演示订阅套餐（30 天）'
const MONITOR_NAME = '演示-Anthropic 探活'
const SHOP_MENU_ID = 'devstack-demo-shop'
/** 真实用量链路（见 mock-upstream.ts；端口与 paths.ts 的 PORTS.mock 一致） */
const MOCK_PORT = 18080
const OPENAI_GROUP = '演示-OpenAI 分组'
const MOCK_ACCOUNT = '演示-mock 上游'
const OPENAI_CHANNEL = '演示-OpenAI 渠道'
const USAGE_KEY = '演示-用量'
/** 每个分组一套 mock 上游链路（分组 / 账号 / 渠道 / Key），让「分组使用分布」有多条 */
interface UsagePipeline {
  group: string
  account: string
  channel: string
  key: string
}

const USAGE_PIPELINES: readonly UsagePipeline[] = [
  { group: OPENAI_GROUP, account: MOCK_ACCOUNT, channel: OPENAI_CHANNEL, key: USAGE_KEY },
  { group: OPENAI_GROUP + '-高级', account: MOCK_ACCOUNT + '-高级', channel: OPENAI_CHANNEL + '-高级', key: USAGE_KEY + '-高级' },
  { group: OPENAI_GROUP + '-轻量', account: MOCK_ACCOUNT + '-轻量', channel: OPENAI_CHANNEL + '-轻量', key: USAGE_KEY + '-轻量' },
]

/** 每个分组打哪些模型、走哪个端点、各几次（模型名与 mock-upstream 的 REPLIES 对齐） */
type UsageEndpoint = 'chat' | 'embeddings' | 'responses'
const USAGE_PLAN: ReadonlyArray<{ pipeline: number; endpoint: UsageEndpoint; model: string; times: number }> = [
  // 分组 0（主演示分组）：常规对话模型，次数拉开差距
  { pipeline: 0, endpoint: 'chat', model: 'gpt-4o', times: 6 },
  { pipeline: 0, endpoint: 'chat', model: 'gpt-4o-mini', times: 9 },
  { pipeline: 0, endpoint: 'chat', model: 'gpt-4.1', times: 4 },
  { pipeline: 0, endpoint: 'responses', model: 'gpt-4.1', times: 3 },
  // 分组 1（高级）：推理模型 + 大向量
  { pipeline: 1, endpoint: 'chat', model: 'o3-mini', times: 5 },
  { pipeline: 1, endpoint: 'chat', model: 'o4-mini', times: 4 },
  { pipeline: 1, endpoint: 'chat', model: 'gpt-4.1', times: 3 },
  { pipeline: 1, endpoint: 'embeddings', model: 'text-embedding-3-large', times: 5 },
  // 分组 2（轻量）：便宜模型 + 小向量
  { pipeline: 2, endpoint: 'chat', model: 'gpt-4o-mini', times: 8 },
  { pipeline: 2, endpoint: 'chat', model: 'gpt-3.5-turbo', times: 7 },
  { pipeline: 2, endpoint: 'chat', model: 'gpt-4.1-mini', times: 4 },
  { pipeline: 2, endpoint: 'embeddings', model: 'text-embedding-3-small', times: 6 },
]

/** 模型定价（USD / token，与 ChannelModelPricing 契约一致） */
function demoModelPricing() {
  return [
    {
      platform: 'anthropic',
      models: ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-opus-4-1'],
      billing_mode: 'token',
      input_price: 0.000003,
      output_price: 0.000015,
      cache_write_price: 0.00000375,
      cache_read_price: 0.0000003,
      image_input_price: null,
      image_output_price: null,
      per_request_price: null,
      intervals: [],
      time_pricing: null,
    },
  ]
}

/** log 缺省回退 console；只要求 { ok, warn, dim, step } 形状 */
function normalizeLog(log: unknown): SeedLogger {
  const fallback: SeedLogger = {
    ok: (m) => console.log(m),
    warn: (m) => console.warn(m),
    dim: (m) => console.log(m),
    step: (m) => console.log(m),
  }
  if (!log || typeof log !== 'object') return fallback
  const candidate = log as Partial<Record<keyof SeedLogger, unknown>>
  // 逐个检查是否为可调用对象，是则绑定 this（保持原对象的 this 语义）
  const pick = (key: keyof SeedLogger): SeedLogger[typeof key] => {
    const fn = candidate[key]
    return typeof fn === 'function' ? (fn as SeedLogger[typeof key]).bind(log) : fallback[key]
  }
  return { ok: pick('ok'), warn: pick('warn'), dim: pick('dim'), step: pick('step') }
}

/** 统一请求：15s 超时；返回 { status, data }（data 为解析后的 JSON 或 null） */
async function api(baseUrl: string, path: string, { method = 'GET', token, body }: ApiOptions = {}): Promise<ApiResponse> {
  const res = await fetch(baseUrl + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
  })
  let data: ApiEnvelope | null = null
  try {
    data = (await res.json()) as ApiEnvelope
  } catch {
    /* 非 JSON 响应 */
  }
  return { status: res.status, data }
}

/** 后端多数接口包一层 { data: ... }，个别直接返回 */
function unwrap(res: ApiResponse): unknown {
  return res.data?.data ?? res.data
}

function okStatus(res: ApiResponse): boolean {
  return res.status >= 200 && res.status < 300
}

function errMsg(res: ApiResponse): string {
  return res.data?.message || res.data?.error || 'HTTP ' + res.status
}

/** 列表载荷：数组或 { items | list }；元素形状由调用处按 T 指定 */
function listOf<T extends object = JsonObject>(res: ApiResponse): T[] {
  const body = unwrap(res) as T[] | { items?: T[]; list?: T[] } | null | undefined
  if (Array.isArray(body)) return body
  return body?.items || body?.list || []
}

/**
 * 给演示用户铺满各页面数据。
 * @returns {Promise<SeedSummary>}
 */
export async function seedDemoData({ baseUrl, adminToken, log }: SeedDemoOptions): Promise<SeedSummary> {
  const L = normalizeLog(log)
  const base = String(baseUrl || '').replace(/\/+$/, '')
  const summary: SeedSummary = { created: 0, failed: [] }

  /** 管理端请求：423（未签合规声明）时代签一次并重试 */
  let complianceAccepted = false
  async function adminApi(path: string, opts: ApiOptions = {}): Promise<ApiResponse> {
    let res = await api(base, path, { ...opts, token: adminToken })
    if (res.status === 423 && !complianceAccepted) {
      const accept = await api(base, '/api/v1/admin/compliance/accept', {
        method: 'POST',
        token: adminToken,
        body: { phrase: COMPLIANCE_PHRASE, language: 'en' },
      })
      if (okStatus(accept)) {
        complianceAccepted = true
        L.dim('已代签本地合规声明（仅本机 .devstack）')
        res = await api(base, path, { ...opts, token: adminToken })
      }
    }
    return res
  }

  /** 子步骤包装：失败只 warn + 汇总，不中断后续步骤 */
  async function step(name: string, fn: () => Promise<void>): Promise<void> {
    try {
      return await fn()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      L.warn(name + ' 失败：' + message)
      summary.failed.push({ step: name, message })
      return undefined
    }
  }

  function fail(name: string, res: ApiResponse): void {
    const message = errMsg(res)
    L.warn(name + ' 失败：' + message)
    summary.failed.push({ step: name, message })
  }

  // ---------- 1. 确保演示用户存在 ----------
  let userId: EntityId | null = null
  await step('创建演示用户', async () => {
    const res = await adminApi('/api/v1/admin/users', {
      method: 'POST',
      body: {
        email: DEMO_USER.email,
        password: DEMO_USER.password,
        role: DEMO_USER.role,
        balance: DEMO_USER.balance,
        concurrency: 5,
      },
    })
    if (okStatus(res)) {
      userId = (unwrap(res) as UserDetail | null)?.id ?? null
      summary.created += 1
      L.ok('已创建演示用户：' + DEMO_USER.email)
      return
    }
    const code = res.data?.reason || res.data?.code
    if (res.status === 409 || code === 'EMAIL_EXISTS' || /already exists/i.test(String(res.data?.message || ''))) {
      const found = await adminApi('/api/v1/admin/users?page=1&page_size=50&search=' + encodeURIComponent(DEMO_USER.email))
      userId = listOf<UserRow>(found).find((u) => u.email === DEMO_USER.email)?.id ?? null
      if (userId == null) throw new Error('用户已存在但按邮箱查不到 id')
      L.dim('演示用户已存在，跳过：' + DEMO_USER.email)
      return
    }
    throw new Error(errMsg(res))
  })

  // ---------- 2. 登录演示用户 ----------
  let userToken: string | null = null
  await step('登录演示用户', async () => {
    const res = await api(base, '/api/v1/auth/login', {
      method: 'POST',
      body: { email: DEMO_USER.email, password: DEMO_USER.password },
    })
    const token = (unwrap(res) as LoginPayload | null)?.access_token
    if (!okStatus(res) || !token) throw new Error(errMsg(res))
    userToken = token
    L.dim('演示用户登录成功')
  })

  const userApi = (path: string, opts: ApiOptions = {}): Promise<ApiResponse> => api(base, path, { ...opts, token: userToken })

  // ---------- 3. 余额对齐（订阅 / 账单相关页面有余额与变动记录） ----------
  await step('对齐演示余额', async () => {
    if (userId == null) throw new Error('缺少用户 id')
    const detail = await adminApi('/api/v1/admin/users/' + userId)
    if (!okStatus(detail)) return fail('读取用户详情', detail)
    const balance = Number((unwrap(detail) as UserDetail | null)?.balance ?? 0)
    if (balance === DEMO_USER.balance) {
      L.dim('余额已是 $' + DEMO_USER.balance + '，跳过')
      return
    }
    const res = await adminApi('/api/v1/admin/users/' + userId + '/balance', {
      method: 'POST',
      body: { balance: DEMO_USER.balance, operation: 'set', notes: 'devstack 演示数据' },
    })
    if (!okStatus(res)) return fail('设置余额', res)
    summary.created += 1
    L.ok('演示余额设为 $' + DEMO_USER.balance)
  })

  // ---------- 4. 打开用户端功能开关（只补当前关闭的，幂等） ----------
  let settings: SystemSettings | null = null
  await step('功能开关', async () => {
    const res = await adminApi('/api/v1/admin/settings')
    if (!okStatus(res)) return fail('读取系统设置', res)
    settings = (unwrap(res) as SystemSettings | null) || {}
    const patch: SystemSettings = {}
    for (const flag of [
      'subscription_enabled',
      'model_plaza_enabled',
      'available_channels_enabled',
      'affiliate_enabled',
      'channel_monitor_enabled',
    ]) {
      if (settings[flag] === false) patch[flag] = true
    }
    // 渠道监控铺的是 v1 主动探活数据；v2 是被动聚合（无用量时为空）
    if (settings!.channel_monitor_mode && settings!.channel_monitor_mode !== 'v1') {
      patch.channel_monitor_mode = 'v1'
    }
    if (!settings!.model_plaza_description) {
      patch.model_plaza_description = '开发栈演示价目：以下分组与模型定价由 seed-data 自动创建，仅供本机演示。'
    }
    if (Object.keys(patch).length === 0) {
      L.dim('功能开关已就绪，跳过')
      return
    }
    const up = await adminApi('/api/v1/admin/settings', { method: 'PUT', body: patch })
    if (!okStatus(up)) return fail('更新功能开关', up)
    settings = { ...settings, ...patch }
    summary.created += 1
    L.ok('已打开演示所需功能开关：' + Object.keys(patch).join(', '))
  })

  // ---------- 5. 分组（模型广场 / 可用渠道 / 订阅 / Key 绑定都依赖） ----------
  // 命中已有分组时直接取其 id（接口没返回 id 时会是 undefined，与 null 同样走「缺少分组」分支）
  let stdGroupId: EntityId | null | undefined = null
  let subGroupId: EntityId | null | undefined = null
  await step('创建演示分组', async () => {
    const all = await adminApi('/api/v1/admin/groups/all?include_inactive=true')
    if (!okStatus(all)) return fail('读取分组列表', all)
    const groups = listOf<GroupRow>(all)
    const wanted: Array<{ name: string; body: JsonObject }> = [
      {
        name: STD_GROUP,
        body: {
          name: STD_GROUP,
          description: 'devstack 演示标准分组（按量计费）',
          platform: 'anthropic',
          subscription_type: 'standard',
          rate_multiplier: 1,
          is_exclusive: false,
          model_pricing: demoModelPricing(),
        },
      },
      {
        name: SUB_GROUP,
        body: {
          name: SUB_GROUP,
          description: 'devstack 演示订阅分组（日 / 周 / 月限额）',
          platform: 'anthropic',
          subscription_type: 'subscription',
          rate_multiplier: 1,
          is_exclusive: false,
          daily_limit_usd: 5,
          weekly_limit_usd: 25,
          monthly_limit_usd: 100,
          model_pricing: demoModelPricing(),
        },
      },
    ]
    for (const item of wanted) {
      const hit = groups.find((g) => g.name === item.name)
      if (hit) {
        if (item.name === STD_GROUP) stdGroupId = hit.id
        else subGroupId = hit.id
        L.dim('分组已存在，跳过：' + item.name)
        continue
      }
      const res = await adminApi('/api/v1/admin/groups', { method: 'POST', body: item.body })
      if (!okStatus(res)) {
        fail('创建分组 ' + item.name, res)
        continue
      }
      const id = (unwrap(res) as GroupRow | null)?.id ?? null
      if (item.name === STD_GROUP) stdGroupId = id
      else subGroupId = id
      summary.created += 1
      L.ok('已创建分组：' + item.name)
    }
  })

  // ---------- 6. 订阅（/subscriptions 我的订阅页） ----------
  await step('发放演示订阅', async () => {
    if (userId == null || subGroupId == null) throw new Error('缺少用户 id 或订阅分组')
    const mine = await adminApi('/api/v1/admin/users/' + userId + '/subscriptions?page=1&page_size=100')
    if (okStatus(mine) && listOf<SubscriptionRow>(mine).some((s) => s.group_id === subGroupId && s.status === 'active')) {
      L.dim('演示订阅已存在，跳过')
      return
    }
    const res = await adminApi('/api/v1/admin/subscriptions/assign', {
      method: 'POST',
      body: { user_id: userId, group_id: subGroupId, validity_days: 30 },
    })
    if (!okStatus(res)) return fail('发放订阅', res)
    summary.created += 1
    L.ok('已发放 30 天演示订阅（' + SUB_GROUP + '）')
  })

  // ---------- 7. API Keys（/keys 页，多种状态） ----------
  await step('创建演示 API Keys', async () => {
    if (!userToken) throw new Error('演示用户未登录')
    const existing = await userApi('/api/v1/keys?page=1&page_size=100')
    if (!okStatus(existing)) return fail('读取 Key 列表', existing)
    const have = new Map(listOf<KeyRow>(existing).map((k) => [k.name, k]))
    const wanted: KeySpec[] = [
      { name: '演示-默认', body: {} },
      { name: '演示-有额度', body: { quota: 50 } },
      { name: '演示-限速', body: { rate_limit_5h: 100, rate_limit_1d: 500, rate_limit_7d: 2000 } },
      { name: '演示-会过期', body: { expires_in_days: 30 } },
      { name: '演示-停用', body: {}, inactive: true },
    ]
    if (stdGroupId != null) wanted[0].body.group_id = stdGroupId
    if (subGroupId != null) wanted[1].body.group_id = subGroupId
    for (const item of wanted) {
      const hit = have.get(item.name)
      if (hit) {
        // 停用状态也要幂等对齐
        if (item.inactive && hit.status !== 'inactive') {
          const off = await userApi('/api/v1/keys/' + hit.id, { method: 'PUT', body: { status: 'inactive' } })
          if (!okStatus(off)) fail('停用 Key ' + item.name, off)
        } else {
          L.dim('Key 已存在，跳过：' + item.name)
        }
        continue
      }
      const res = await userApi('/api/v1/keys', { method: 'POST', body: { name: item.name, ...item.body } })
      if (!okStatus(res)) {
        fail('创建 Key ' + item.name, res)
        continue
      }
      summary.created += 1
      L.ok('已创建 Key：' + item.name)
      if (item.inactive) {
        const id = (unwrap(res) as KeyRow | null)?.id
        if (id != null) {
          const off = await userApi('/api/v1/keys/' + id, { method: 'PUT', body: { status: 'inactive' } })
          if (!okStatus(off)) fail('停用 Key ' + item.name, off)
        }
      }
    }
  })

  // ---------- 8. 渠道（/available-channels 可用渠道页） ----------
  await step('创建演示渠道', async () => {
    const groupIds = [stdGroupId, subGroupId].filter((id) => id != null)
    if (groupIds.length === 0) throw new Error('没有可绑定的分组')
    const list = await adminApi('/api/v1/admin/channels?page=1&page_size=100&search=' + encodeURIComponent(CHANNEL_NAME))
    if (okStatus(list) && listOf<ChannelRow>(list).some((c) => c.name === CHANNEL_NAME)) {
      L.dim('演示渠道已存在，跳过')
      return
    }
    const res = await adminApi('/api/v1/admin/channels', {
      method: 'POST',
      body: {
        name: CHANNEL_NAME,
        description: 'devstack 演示渠道（模型价目见模型广场）',
        group_ids: groupIds,
        model_pricing: demoModelPricing(),
        restrict_models: false,
      },
    })
    if (!okStatus(res)) return fail('创建渠道', res)
    summary.created += 1
    L.ok('已创建渠道：' + CHANNEL_NAME)
  })

  // ---------- 9. 支付套餐（/purchase 购买订阅页；订单无法凭空造，见文件头） ----------
  await step('创建演示订阅套餐', async () => {
    if (subGroupId == null) throw new Error('缺少订阅分组')
    const cfg = await adminApi('/api/v1/admin/payment/config')
    if (okStatus(cfg) && (unwrap(cfg) as PaymentConfig | null)?.enabled === false) {
      const on = await adminApi('/api/v1/admin/payment/config', { method: 'PUT', body: { enabled: true } })
      if (!okStatus(on)) fail('打开支付开关', on)
    }
    const plans = await adminApi('/api/v1/admin/payment/plans')
    if (okStatus(plans) && listOf<PlanRow>(plans).some((p) => p.name === PLAN_NAME)) {
      L.dim('演示套餐已存在，跳过')
      return
    }
    const res = await adminApi('/api/v1/admin/payment/plans', {
      method: 'POST',
      body: {
        name: PLAN_NAME,
        group_id: subGroupId,
        description: 'devstack 演示套餐：' + SUB_GROUP + ' 30 天',
        price: 9.9,
        original_price: 19.9,
        currency: '',
        validity_days: 30,
        validity_unit: 'days',
        sort_order: 0,
        for_sale: true,
        features: '每日 $5 限额\n每周 $25 限额\n每月 $100 限额\n演示数据，仅供本机查看',
      },
    })
    if (!okStatus(res)) return fail('创建套餐', res)
    summary.created += 1
    L.ok('已创建订阅套餐：' + PLAN_NAME)
  })

  // ---------- 10. 兑换码（/redeem 页：管理端生成 + 用户兑换记录） ----------
  await step('铺设兑换码', async () => {
    const list = await adminApi('/api/v1/admin/redeem-codes?page=1&page_size=100')
    if (!okStatus(list)) return fail('读取兑换码列表', list)
    let codes = listOf<RedeemCodeRow>(list)
    const unused = (type: string, value: number | undefined, groupId: EntityId | undefined): RedeemCodeRow[] =>
      codes.filter((c) => c.type === type && !c.used_by && (c.status === 'unused' || c.status === 'active') &&
        (value === undefined || c.value === value) && (groupId === undefined || c.group_id === groupId))

    const wanted: RedeemSpec[] = [
      { type: 'balance', value: 10, count: 2, body: { count: 2, type: 'balance', value: 10 } },
      { type: 'concurrency', value: 2, count: 1, body: { count: 1, type: 'concurrency', value: 2 } },
    ]
    if (subGroupId != null) {
      wanted.push({
        type: 'subscription', value: 30, count: 1, groupId: subGroupId,
        body: { count: 1, type: 'subscription', value: 30, group_id: subGroupId, validity_days: 30 },
      })
    }
    for (const item of wanted) {
      const missing = item.count - unused(item.type, item.value, item.groupId).length
      if (missing <= 0) {
        L.dim('兑换码已就绪（' + item.type + '），跳过')
        continue
      }
      const res = await adminApi('/api/v1/admin/redeem-codes/generate', {
        method: 'POST',
        body: { ...item.body, count: missing },
      })
      if (!okStatus(res)) {
        fail('生成兑换码 ' + item.type, res)
        continue
      }
      const generated = unwrap(res) as RedeemCodeRow[] | null
      if (Array.isArray(generated)) codes = codes.concat(generated)
      summary.created += missing
      L.ok('已生成兑换码 ' + item.type + ' x' + missing)
    }

    // 用户兑换记录：按历史里已有的类型判断，缺哪类兑哪类（幂等）
    if (!userToken) return
    const history = await userApi('/api/v1/redeem/history?page=1&page_size=100')
    if (!okStatus(history)) return fail('读取兑换记录', history)
    const redeemedTypes = new Set(listOf<RedeemHistoryRow>(history).map((h) => h.type))
    for (const type of ['balance', 'subscription']) {
      if (redeemedTypes.has(type)) continue
      const candidate = codes.find((c) => c.type === type && !c.used_by && (c.status === 'unused' || c.status === 'active'))
      if (!candidate) continue
      const res = await userApi('/api/v1/redeem', { method: 'POST', body: { code: candidate.code } })
      if (!okStatus(res)) {
        fail('兑换 ' + type + ' 码', res)
        continue
      }
      candidate.used_by = userId
      summary.created += 1
      L.ok('演示用户已兑换 ' + type + ' 码')
    }
  })

  // ---------- 11. 公告（仪表盘弹窗 + 列表） ----------
  await step('发布演示公告', async () => {
    const list = await adminApi('/api/v1/admin/announcements?page=1&page_size=100')
    if (!okStatus(list)) return fail('读取公告列表', list)
    const titles = new Set(listOf<AnnouncementRow>(list).map((a) => a.title))
    const wanted = [
      {
        title: '开发栈演示公告（弹窗）',
        content: '这是 seed-data 自动创建的弹窗公告，用于验证公告弹窗与已读状态。仅本机 .devstack 演示数据。',
        notify_mode: 'popup',
      },
      {
        title: '开发栈演示公告（列表）',
        content: '这是 seed-data 自动创建的静默公告，出现在公告列表里。仅本机 .devstack 演示数据。',
        notify_mode: 'silent',
      },
    ]
    for (const item of wanted) {
      if (titles.has(item.title)) {
        L.dim('公告已存在，跳过：' + item.title)
        continue
      }
      const res = await adminApi('/api/v1/admin/announcements', {
        method: 'POST',
        body: { title: item.title, content: item.content, status: 'active', notify_mode: item.notify_mode, targeting: { any_of: [] } },
      })
      if (!okStatus(res)) {
        fail('发布公告 ' + item.title, res)
        continue
      }
      summary.created += 1
      L.ok('已发布公告：' + item.title)
    }
  })

  // ---------- 12. 推广返佣（/affiliate 页：专属码 + 返利比例 + 邀请记录） ----------
  await step('铺设推广返佣', async () => {
    if (userId == null) throw new Error('缺少用户 id')
    const overview = await adminApi('/api/v1/admin/affiliates/users/' + userId + '/overview')
    if (okStatus(overview)) {
      const info: AffiliateOverview = (unwrap(overview) as AffiliateOverview | null) || {}
      const patch: JsonObject = {}
      if (info.rebate_rate_percent !== 20) patch.aff_rebate_rate_percent = 20
      if (info.aff_code !== 'USDDEMO') patch.aff_code = 'USDDEMO'
      if (Object.keys(patch).length > 0) {
        const up = await adminApi('/api/v1/admin/affiliates/users/' + userId, { method: 'PUT', body: patch })
        if (!okStatus(up)) fail('设置推广配置', up)
        else {
          summary.created += 1
          L.ok('演示推广码 USDDEMO / 返利 20%')
        }
      } else {
        L.dim('推广配置已就绪，跳过')
      }
    } else {
      fail('读取推广概览', overview)
    }

    // 邀请记录：注册一个被邀请人（带 aff_code）。注册受验证码 / 邮箱校验限制时只 warn。
    if (!userToken) return
    const aff = await userApi('/api/v1/user/aff')
    if (!okStatus(aff)) return fail('读取推广信息', aff)
    const detail: AffiliateInfo = (unwrap(aff) as AffiliateInfo | null) || {}
    if (Array.isArray(detail.invitees) && detail.invitees.length > 0) {
      L.dim('已有邀请记录，跳过注册被邀请人')
      return
    }
    const pub = await api(base, '/api/v1/settings/public')
    const pubSettings: PublicSettings = (unwrap(pub) as PublicSettings | null) || {}
    if (pubSettings.registration_enabled === false) {
      L.warn('注册已关闭，跳过被邀请人注册（推广页邀请记录为空）')
      return
    }
    if (pubSettings.turnstile_enabled || pubSettings.tencent_captcha_enabled || pubSettings.aliyun_captcha_enabled || pubSettings.email_verify_enabled) {
      L.warn('注册需要验证码 / 邮箱校验，跳过被邀请人注册（推广页邀请记录为空）')
      return
    }
    const body: JsonObject & { email: string; password: string; aff_code: string } = { email: INVITEE.email, password: INVITEE.password, aff_code: detail.aff_code || 'USDDEMO' }
    if (pubSettings.invitation_code_enabled) {
      const inv = await adminApi('/api/v1/admin/redeem-codes/generate', {
        method: 'POST',
        body: { count: 1, type: 'invitation', value: 0 },
      })
      const code = okStatus(inv) ? (unwrap(inv) as RedeemCodeRow[] | null)?.[0]?.code : null
      if (!code) return fail('生成邀请码', inv)
      body.invitation_code = code
    }
    const reg = await api(base, '/api/v1/auth/register', { method: 'POST', body })
    if (okStatus(reg)) {
      summary.created += 1
      L.ok('已注册被邀请人：' + INVITEE.email)
    } else if (reg.status === 409 || /already exists/i.test(String(reg.data?.message || ''))) {
      L.dim('被邀请人已存在，跳过')
    } else {
      fail('注册被邀请人', reg)
    }
  })

  // ---------- 13. 渠道监控（/monitor 页，v1 主动探活） ----------
  await step('创建演示渠道监控', async () => {
    const list = await adminApi('/api/v1/admin/channel-monitors?page=1&page_size=100')
    if (!okStatus(list)) return fail('读取监控列表', list)
    const hit = listOf<MonitorRow>(list).find((m) => m.name === MONITOR_NAME)
    if (hit) {
      L.dim('演示监控已存在，跳过')
      return
    }
    // 用无效 key 探活官方端点：得到真实的失败 / 延迟数据（红色状态也是演示内容）
    const res = await adminApi('/api/v1/admin/channel-monitors', {
      method: 'POST',
      body: {
        name: MONITOR_NAME,
        provider: 'anthropic',
        endpoint: 'https://api.anthropic.com',
        api_key: 'sk-ant-devstack-demo-invalid',
        primary_model: 'claude-sonnet-4-5',
        extra_models: ['claude-haiku-4-5'],
        group_name: STD_GROUP,
        enabled: true,
        interval_seconds: 300,
      },
    })
    if (!okStatus(res)) return fail('创建监控', res)
    summary.created += 1
    L.ok('已创建渠道监控：' + MONITOR_NAME)
    const id = (unwrap(res) as MonitorRow | null)?.id
    if (id != null) {
      const run = await adminApi('/api/v1/admin/channel-monitors/' + id + '/run', { method: 'POST' })
      if (!okStatus(run)) L.warn('监控立即探活失败（稍后由调度器重试）：' + errMsg(run))
    }
  })

  // ---------- 14. 充值页（/topup：第三方卡密商城入口来自 custom_menu_items） ----------
  await step('铺设充值入口', async () => {
    const res = await adminApi('/api/v1/admin/settings')
    if (!okStatus(res)) return fail('读取系统设置', res)
    const current: SystemSettings = (unwrap(res) as SystemSettings | null) || {}
    const items: CustomMenuItem[] = Array.isArray(current.custom_menu_items) ? current.custom_menu_items : []
    const hasShop = items.some((item) => {
      if (item.visibility === 'admin' || !item.url) return false
      try {
        return new URL(item.url, base).pathname.startsWith('/shop/')
      } catch {
        return false
      }
    })
    if (hasShop) {
      L.dim('已有卡密商城入口，跳过')
      return
    }
    const next = items.concat([{
      id: SHOP_MENU_ID,
      label: '演示卡密商城（示例链接）',
      icon_svg: '',
      url: 'https://example.com/shop/devstack-demo',
      visibility: 'user',
      sort_order: items.length,
    }])
    const up = await adminApi('/api/v1/admin/settings', { method: 'PUT', body: { custom_menu_items: next } })
    if (!okStatus(up)) return fail('添加充值入口', up)
    summary.created += 1
    L.ok('已添加演示卡密商城入口（/topup）')
  })

  // ---------- 15. 个人资料（/profile 页） ----------
  await step('完善演示资料', async () => {
    if (!userToken) throw new Error('演示用户未登录')
    const profile = await userApi('/api/v1/user/profile')
    if (!okStatus(profile)) return fail('读取个人资料', profile)
    if ((unwrap(profile) as UserDetail | null)?.username) {
      L.dim('用户名已设置，跳过')
      return
    }
    const up = await userApi('/api/v1/user', { method: 'PUT', body: { username: 'USD 演示用户' } })
    if (!okStatus(up)) return fail('设置用户名', up)
    summary.created += 1
    L.ok('已设置演示用户名')
  })

  // ---------- 16. 真实网关调用（仪表盘模型分布 / Token 趋势 / 最近调用、使用记录页） ----------
  //
  // 用量日志只能由网关真实转发产生（管理端没有写入口），所以这里建一条**能跑通**的链路：
  //   openai 分组 → apikey 账号（base_url 指向 devstack 常驻的 mock 上游 :18080）
  //   → 转发渠道 → USD 用户一个绑定该分组的 Key → 对几个模型各打几次 /v1/chat/completions
  // 后端据此记用量、按内置定价算费用；USD 用户的这把 Key 在整个开发期间都能真的调通。
  // 时间戳只能是「现在」（后端不接回填），所以趋势图只有当天有点；每次 reset && dev 都会重新打。
  await step('铺设真实用量', async () => {
    if (!userToken) throw new Error('演示用户未登录')
    const mockUrl = 'http://127.0.0.1:' + MOCK_PORT

    // 16.1 逐个分组铺链路：每个分组一个 mock 账号 / 渠道 / Key，
    //      这样「分组使用分布」才有多个分组，而不是只有一条。
    const existingGroups = await adminApi('/api/v1/admin/groups?page=1&page_size=100')
    if (!okStatus(existingGroups)) return fail('读取分组', existingGroups)
    const groupList = listOf<GroupRow>(existingGroups)

    const pipelines: Array<{ keyValue: string }> = []

    for (const preset of USAGE_PIPELINES) {
      // 16.1.1 分组
      let group = groupList.find((g) => g.name === preset.group)
      if (!group) {
        const res = await adminApi('/api/v1/admin/groups', {
          method: 'POST',
          body: {
            name: preset.group,
            description: 'devstack 演示分组：真实转发到本地 mock 上游，产生用量数据',
            platform: 'openai',
            subscription_type: 'standard',
            rate_multiplier: 1,
            is_exclusive: false,
          },
        })
        if (!okStatus(res)) return fail('创建分组 ' + preset.group, res)
        group = unwrap(res) as GroupRow
        summary.created += 1
        L.ok('已创建分组：' + preset.group)
      }
      if (group?.id == null) return fail('创建分组 ' + preset.group, existingGroups)

      // 16.1.2 账号（base_url → mock 上游）
      const accounts = await adminApi('/api/v1/admin/accounts?page=1&page_size=100&search=' + encodeURIComponent(preset.account))
      let accountId: EntityId | null = null
      if (okStatus(accounts)) {
        const hit = listOf<AccountRow>(accounts).find((a) => a.name === preset.account)
        if (hit?.id != null) accountId = hit.id
      }
      if (accountId == null) {
        const res = await adminApi('/api/v1/admin/accounts', {
          method: 'POST',
          body: {
            name: preset.account,
            platform: 'openai',
            type: 'apikey',
            credentials: { api_key: 'sk-mock-local', base_url: mockUrl },
            group_ids: [group.id],
            concurrency: 5,
            priority: 1,
            rate_multiplier: 1,
          },
        })
        if (!okStatus(res)) return fail('创建 mock 上游账号 ' + preset.account, res)
        accountId = ((unwrap(res) as AccountRow | null)?.id) ?? null
        summary.created += 1
        L.ok('已创建 mock 上游账号：' + preset.account)
      }
      if (accountId == null) return fail('创建 mock 上游账号 ' + preset.account, accounts)

      // 16.1.3 转发渠道
      const channels = await adminApi('/api/v1/admin/channels?page=1&page_size=100&search=' + encodeURIComponent(preset.channel))
      if (!okStatus(channels) || !listOf<ChannelRow>(channels).some((c) => c.name === preset.channel)) {
        const res = await adminApi('/api/v1/admin/channels', {
          method: 'POST',
          body: {
            name: preset.channel,
            type: 'openai_custom',
            status: 'active',
            priority: 1,
            weight: 1,
            account_ids: [accountId],
            group_ids: [group.id],
            model_mapping: {},
          },
        })
        if (!okStatus(res)) return fail('创建渠道 ' + preset.channel, res)
        summary.created += 1
        L.ok('已创建转发渠道：' + preset.channel)
      }

      // 16.1.4 该分组的 Key
      const keys = await userApi('/api/v1/keys?page=1&page_size=100')
      if (!okStatus(keys)) return fail('读取 Key', keys)
      let usageKey = listOf<KeyRow>(keys).find((k) => k.name === preset.key)
      if (!usageKey) {
        const res = await userApi('/api/v1/keys', { method: 'POST', body: { name: preset.key, group_id: group.id } })
        if (!okStatus(res)) return fail('创建 Key ' + preset.key, res)
        usageKey = unwrap(res) as KeyRow
        summary.created += 1
        L.ok('已创建 Key：' + preset.key)
      }
      const keyValue = (usageKey as { key?: string } | null)?.key
      if (!keyValue) return fail('创建 Key ' + preset.key, keys)
      pipelines.push({ keyValue })
    }

    // 16.2 按计划打真实调用：不同分组 × 不同模型 × 不同端点（chat / embeddings / responses）
    let calls = 0
    for (const item of USAGE_PLAN) {
      const pipeline = pipelines[item.pipeline]
      if (!pipeline) continue
      const path = item.endpoint === 'embeddings'
        ? '/v1/embeddings'
        : item.endpoint === 'responses'
          ? '/v1/responses'
          : '/v1/chat/completions'
      for (let i = 0; i < item.times; i += 1) {
        const payload = item.endpoint === 'chat'
          ? { model: item.model, messages: [{ role: 'user', content: 'devstack seed ' + (i + 1) }] }
          : { model: item.model, input: 'devstack seed ' + (i + 1) }
        const res = await fetch(base + path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + pipeline.keyValue },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(20000),
        })
        if (res.ok) calls += 1
        else L.warn('网关调用失败（' + item.model + ' ' + path + '，HTTP ' + res.status + '）：' + (await res.text()).slice(0, 120))
      }
    }

    // 用量是异步落库的，等它一下再读统计
    await new Promise((r) => setTimeout(r, 1500))
    const stats = await userApi('/api/v1/usage/dashboard/stats')
    const total = okStatus(stats) ? ((unwrap(stats) as UserDetail | null)?.total_requests ?? null) : null
    L.ok('网关真实调用 ' + calls + ' 次，累计请求 ' + (total ?? '?'))
  })

  L.step('演示数据铺设完成：新增 ' + summary.created + ' 项，失败 ' + summary.failed.length + ' 项')
  return summary
}

export default seedDemoData
