/**
 * scripts/devstack/seed-data.mjs —— 演示用户全页面数据铺设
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

/** 演示账号（本机 .devstack 固定契约，勿用于任何线上实例） */
export const DEMO_USER = { email: 'usd@local.com', password: 'pw000000', role: 'user', balance: 888 }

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
function normalizeLog(log) {
  const fallback = {
    ok: (m) => console.log(m),
    warn: (m) => console.warn(m),
    dim: (m) => console.log(m),
    step: (m) => console.log(m),
  }
  if (!log || typeof log !== 'object') return fallback
  return {
    ok: typeof log.ok === 'function' ? log.ok.bind(log) : fallback.ok,
    warn: typeof log.warn === 'function' ? log.warn.bind(log) : fallback.warn,
    dim: typeof log.dim === 'function' ? log.dim.bind(log) : fallback.dim,
    step: typeof log.step === 'function' ? log.step.bind(log) : fallback.step,
  }
}

/** 统一请求：15s 超时；返回 { status, data }（data 为解析后的 JSON 或 null） */
async function api(baseUrl, path, { method = 'GET', token, body } = {}) {
  const res = await fetch(baseUrl + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
  })
  let data = null
  try {
    data = await res.json()
  } catch {
    /* 非 JSON 响应 */
  }
  return { status: res.status, data }
}

/** 后端多数接口包一层 { data: ... }，个别直接返回 */
function unwrap(res) {
  return res.data?.data ?? res.data
}

function okStatus(res) {
  return res.status >= 200 && res.status < 300
}

function errMsg(res) {
  return res.data?.message || res.data?.error || 'HTTP ' + res.status
}

function listOf(res) {
  const body = unwrap(res)
  if (Array.isArray(body)) return body
  return body?.items || body?.list || []
}

/**
 * 给演示用户铺满各页面数据。
 * @param {{ baseUrl: string, adminToken: string, log?: { ok: Function, warn: Function, dim: Function, step: Function } }} opts
 * @returns {Promise<{ created: number, failed: Array<{ step: string, message: string }> }>}
 */
export async function seedDemoData({ baseUrl, adminToken, log }) {
  const L = normalizeLog(log)
  const base = String(baseUrl || '').replace(/\/+$/, '')
  const summary = { created: 0, failed: [] }

  /** 管理端请求：423（未签合规声明）时代签一次并重试 */
  let complianceAccepted = false
  async function adminApi(path, opts = {}) {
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
  async function step(name, fn) {
    try {
      return await fn()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      L.warn(name + ' 失败：' + message)
      summary.failed.push({ step: name, message })
      return undefined
    }
  }

  function fail(name, res) {
    const message = errMsg(res)
    L.warn(name + ' 失败：' + message)
    summary.failed.push({ step: name, message })
  }

  // ---------- 1. 确保演示用户存在 ----------
  let userId = null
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
      userId = unwrap(res)?.id ?? null
      summary.created += 1
      L.ok('已创建演示用户：' + DEMO_USER.email)
      return
    }
    const code = res.data?.reason || res.data?.code
    if (res.status === 409 || code === 'EMAIL_EXISTS' || /already exists/i.test(String(res.data?.message || ''))) {
      const found = await adminApi('/api/v1/admin/users?page=1&page_size=50&search=' + encodeURIComponent(DEMO_USER.email))
      userId = listOf(found).find((u) => u.email === DEMO_USER.email)?.id ?? null
      if (userId == null) throw new Error('用户已存在但按邮箱查不到 id')
      L.dim('演示用户已存在，跳过：' + DEMO_USER.email)
      return
    }
    throw new Error(errMsg(res))
  })

  // ---------- 2. 登录演示用户 ----------
  let userToken = null
  await step('登录演示用户', async () => {
    const res = await api(base, '/api/v1/auth/login', {
      method: 'POST',
      body: { email: DEMO_USER.email, password: DEMO_USER.password },
    })
    const token = unwrap(res)?.access_token
    if (!okStatus(res) || !token) throw new Error(errMsg(res))
    userToken = token
    L.dim('演示用户登录成功')
  })

  const userApi = (path, opts = {}) => api(base, path, { ...opts, token: userToken })

  // ---------- 3. 余额对齐（订阅 / 账单相关页面有余额与变动记录） ----------
  await step('对齐演示余额', async () => {
    if (userId == null) throw new Error('缺少用户 id')
    const detail = await adminApi('/api/v1/admin/users/' + userId)
    if (!okStatus(detail)) return fail('读取用户详情', detail)
    const balance = Number(unwrap(detail)?.balance ?? 0)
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
  let settings = null
  await step('功能开关', async () => {
    const res = await adminApi('/api/v1/admin/settings')
    if (!okStatus(res)) return fail('读取系统设置', res)
    settings = unwrap(res) || {}
    const patch = {}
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
    if (settings.channel_monitor_mode && settings.channel_monitor_mode !== 'v1') {
      patch.channel_monitor_mode = 'v1'
    }
    if (!settings.model_plaza_description) {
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
  let stdGroupId = null
  let subGroupId = null
  await step('创建演示分组', async () => {
    const all = await adminApi('/api/v1/admin/groups/all?include_inactive=true')
    if (!okStatus(all)) return fail('读取分组列表', all)
    const groups = listOf(all)
    const wanted = [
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
      const id = unwrap(res)?.id ?? null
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
    if (okStatus(mine) && listOf(mine).some((s) => s.group_id === subGroupId && s.status === 'active')) {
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
    const have = new Map(listOf(existing).map((k) => [k.name, k]))
    const wanted = [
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
        const id = unwrap(res)?.id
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
    if (okStatus(list) && listOf(list).some((c) => c.name === CHANNEL_NAME)) {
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
    if (okStatus(cfg) && unwrap(cfg)?.enabled === false) {
      const on = await adminApi('/api/v1/admin/payment/config', { method: 'PUT', body: { enabled: true } })
      if (!okStatus(on)) fail('打开支付开关', on)
    }
    const plans = await adminApi('/api/v1/admin/payment/plans')
    if (okStatus(plans) && listOf(plans).some((p) => p.name === PLAN_NAME)) {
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
    let codes = listOf(list)
    const unused = (type, value, groupId) =>
      codes.filter((c) => c.type === type && !c.used_by && (c.status === 'unused' || c.status === 'active') &&
        (value === undefined || c.value === value) && (groupId === undefined || c.group_id === groupId))

    const wanted = [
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
      const generated = unwrap(res)
      if (Array.isArray(generated)) codes = codes.concat(generated)
      summary.created += missing
      L.ok('已生成兑换码 ' + item.type + ' x' + missing)
    }

    // 用户兑换记录：按历史里已有的类型判断，缺哪类兑哪类（幂等）
    if (!userToken) return
    const history = await userApi('/api/v1/redeem/history?page=1&page_size=100')
    if (!okStatus(history)) return fail('读取兑换记录', history)
    const redeemedTypes = new Set(listOf(history).map((h) => h.type))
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
    const titles = new Set(listOf(list).map((a) => a.title))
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
      const info = unwrap(overview) || {}
      const patch = {}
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
    const detail = unwrap(aff) || {}
    if (Array.isArray(detail.invitees) && detail.invitees.length > 0) {
      L.dim('已有邀请记录，跳过注册被邀请人')
      return
    }
    const pub = await api(base, '/api/v1/settings/public')
    const pubSettings = unwrap(pub) || {}
    if (pubSettings.registration_enabled === false) {
      L.warn('注册已关闭，跳过被邀请人注册（推广页邀请记录为空）')
      return
    }
    if (pubSettings.turnstile_enabled || pubSettings.tencent_captcha_enabled || pubSettings.aliyun_captcha_enabled || pubSettings.email_verify_enabled) {
      L.warn('注册需要验证码 / 邮箱校验，跳过被邀请人注册（推广页邀请记录为空）')
      return
    }
    const body = { email: INVITEE.email, password: INVITEE.password, aff_code: detail.aff_code || 'USDDEMO' }
    if (pubSettings.invitation_code_enabled) {
      const inv = await adminApi('/api/v1/admin/redeem-codes/generate', {
        method: 'POST',
        body: { count: 1, type: 'invitation', value: 0 },
      })
      const code = okStatus(inv) ? unwrap(inv)?.[0]?.code : null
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
    const hit = listOf(list).find((m) => m.name === MONITOR_NAME)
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
    const id = unwrap(res)?.id
    if (id != null) {
      const run = await adminApi('/api/v1/admin/channel-monitors/' + id + '/run', { method: 'POST' })
      if (!okStatus(run)) L.warn('监控立即探活失败（稍后由调度器重试）：' + errMsg(run))
    }
  })

  // ---------- 14. 充值页（/topup：第三方卡密商城入口来自 custom_menu_items） ----------
  await step('铺设充值入口', async () => {
    const res = await adminApi('/api/v1/admin/settings')
    if (!okStatus(res)) return fail('读取系统设置', res)
    const current = unwrap(res) || {}
    const items = Array.isArray(current.custom_menu_items) ? current.custom_menu_items : []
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
    if (unwrap(profile)?.username) {
      L.dim('用户名已设置，跳过')
      return
    }
    const up = await userApi('/api/v1/user', { method: 'PUT', body: { username: 'USD 演示用户' } })
    if (!okStatus(up)) return fail('设置用户名', up)
    summary.created += 1
    L.ok('已设置演示用户名')
  })

  L.step('演示数据铺设完成：新增 ' + summary.created + ' 项，失败 ' + summary.failed.length + ' 项')
  return summary
}

export default seedDemoData
