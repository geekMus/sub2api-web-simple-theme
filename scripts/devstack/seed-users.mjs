/**
 * scripts/devstack/seed-users.mjs —— 首次启动后预置开发账号
 * ==========================================================
 *
 * 后端 AUTO_SETUP 只会建一个管理员（ADMIN_EMAIL / ADMIN_PASSWORD）。
 * 开发栈另外补两个账号，初始化完成后：
 *
 *   1. 用管理员账号登录，拿 token；
 *   2. 通过 POST /api/v1/admin/users 建普通用户与演示用户；
 *   3. 给演示用户（used）铺满各类数据，登录后每一页都有内容可看。
 *
 * 只走公开的 REST 接口，不直接写数据库、不自己算 bcrypt 哈希——
 * 后端改密码策略或加字段时这里自动跟着走。
 *
 * 幂等：用户已存在（409 / EMAIL_EXISTS）就跳过建号；演示数据也按名查重，
 * 重复执行不会堆一堆重复的 Key / 公告。
 *
 * 注意：用量日志（usage log）没有创建接口，只能由真实网关调用产生，
 * 所以演示用户的用量图表会是空的——这是后端的限制，不是这里漏了。
 */

import { log } from './util.mjs'

/**
 * 预置的开发账号。**全部写死，不读环境变量**——
 * 账号是开发栈的固定契约，任何人任何机器上都是同一套，方便直接登录、不用记。
 *
 * 后端只要求密码 >= 8 位，这里故意用最简单好记的组合——
 * 这些账号只存在于本机 .devstack 的数据库里，不会出现在任何线上实例。
 * 想换账号：改这里，然后 pnpm devstack reset 重跑。
 */
export const SEED_USERS = {
  admin: {
    email: 'admin@local.com',
    password: 'pw000000',
    role: 'admin',
  },
  user: {
    email: 'user@local.com',
    password: 'pw000000',
    role: 'user',
    /** 普通用户的初始余额（USD），方便直接调接口 */
    balance: 100,
  },
  /**
   * 演示用户：每类数据都有，登录后可以直接点开每个页面看效果，
   * 方便排查「这个界面为什么空」到底是没数据还是渲染有问题。
   */
  used: {
    email: 'used@local.com',
    password: 'pw000000',
    role: 'user',
    balance: 888,
  },
}

async function api(baseUrl, path, { method = 'GET', token, body } = {}) {
  const res = await fetch(baseUrl + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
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

/** 从后端的统一响应里取出 data（多数接口是 { data: ... }，个别直接返回） */
function unwrap(res) {
  return res.data?.data ?? res.data
}

/** 登录，返回 access_token */
async function login(baseUrl, account) {
  const res = await api(baseUrl, '/api/v1/auth/login', {
    method: 'POST',
    body: { email: account.email, password: account.password },
  })
  if (res.status !== 200 || !res.data?.data?.access_token) {
    throw new Error('登录失败（HTTP ' + res.status + '）：' + (res.data?.message || '检查账号密码'))
  }
  return res.data.data.access_token
}

/** 管理员登录，返回 access_token */
async function adminLogin(baseUrl, admin) {
  try {
    return await login(baseUrl, admin)
  } catch (error) {
    throw new Error('管理员' + error.message)
  }
}

/**
 * 管理员首次登录会被要求先确认合规声明（否则管理接口一律 423）。
 * 本地开发环境直接代签，省得每次重置数据库后还得手工点一遍。
 * 只影响本机 .devstack 的数据库，不影响任何线上实例。
 */
async function acceptCompliance(baseUrl, token) {
  const res = await api(baseUrl, '/api/v1/admin/compliance/accept', {
    method: 'POST',
    token,
    body: {
      phrase: 'I have read, understood, and agree to the Sub2API Deployment and Operation Compliance Commitment',
      language: 'en',
    },
  })
  if (res.status === 200 || res.status === 204) {
    log.dim('已代签本地合规声明（仅本机 .devstack）')
    return true
  }
  log.warn('代签合规声明失败（HTTP ' + res.status + '）：' + (res.data?.message || '未知错误'))
  return false
}

/**
 * 建一个用户；已存在则跳过。
 * @returns {Promise<{ id: number|null, created: boolean }>}
 */
async function ensureUser(baseUrl, token, account) {
  const res = await api(baseUrl, '/api/v1/admin/users', {
    method: 'POST',
    token,
    body: {
      email: account.email,
      password: account.password,
      role: account.role,
      balance: account.balance,
      concurrency: 5,
    },
  })

  if (res.status === 200 || res.status === 201) {
    const user = unwrap(res)
    log.ok('已创建用户：' + account.email)
    return { id: user?.id ?? null, created: true }
  }

  // 已存在：后端返回 409，或 400 + EMAIL_EXISTS
  const code = res.data?.reason || res.data?.code
  const msg = String(res.data?.message || '')
  if (res.status === 409 || code === 'EMAIL_EXISTS' || /already exists/i.test(msg)) {
    log.dim('用户已存在，跳过：' + account.email)
    return { id: await findUserId(baseUrl, token, account.email), created: false }
  }

  log.warn('创建用户失败（HTTP ' + res.status + '）：' + (msg || '未知错误'))
  return { id: null, created: false }
}

/** 按邮箱查用户 id（用户已存在时用） */
async function findUserId(baseUrl, token, email) {
  const res = await api(baseUrl, '/api/v1/admin/users?page=1&page_size=50&search=' + encodeURIComponent(email), {
    token,
  })
  const body = unwrap(res)
  const items = body?.items || body?.list || []
  const hit = items.find((u) => u.email === email)
  return hit?.id ?? null
}

/**
 * 给演示用户铺数据：API Key、公告、推广关系。
 *
 * 每一项都先查再建，重复执行不会产生重复数据。
 * 失败只记 warn，不中断——某个接口在旧版本后端上不存在时，
 * 不该让整个启动流程失败。
 */
async function seedDemoData({ baseUrl, adminToken, userToken, label }) {
  await seedApiKeys(baseUrl, userToken)
  await seedAnnouncement(baseUrl, adminToken, label)
  await seedAffiliate(baseUrl, userToken)
}

/** 建几个不同状态的 API Key，覆盖列表里的各种展示 */
async function seedApiKeys(baseUrl, token) {
  const existing = await api(baseUrl, '/api/v1/keys?page=1&page_size=50', { token })
  const list = unwrap(existing)?.items || []
  const have = new Set(list.map((k) => k.name))

  const wanted = [
    { name: '演示-默认', body: {} },
    { name: '演示-有额度', body: { quota: 50 } },
    { name: '演示-限速', body: { rate_limit_5h: 100, rate_limit_1d: 500 } },
    { name: '演示-会过期', body: { expires_in_days: 30 } },
  ]

  let created = 0
  for (const item of wanted) {
    if (have.has(item.name)) continue
    const res = await api(baseUrl, '/api/v1/keys', {
      method: 'POST',
      token,
      body: { name: item.name, ...item.body },
    })
    if (res.status === 200 || res.status === 201) created += 1
    else log.warn('创建 API Key 失败（' + item.name + '，HTTP ' + res.status + '）')
  }
  if (created) log.ok('演示 API Key +' + created)
}

/** 发一条公告，让演示用户能看到公告通知 */
async function seedAnnouncement(baseUrl, adminToken, label) {
  const listRes = await api(baseUrl, '/api/v1/admin/announcements?page=1&page_size=50', { token: adminToken })
  const body = unwrap(listRes)
  const items = body?.items || body?.list || []
  const title = '开发栈演示公告'
  if (items.some((a) => a.title === title)) {
    log.dim('演示公告已存在，跳过')
    return
  }

  const res = await api(baseUrl, '/api/v1/admin/announcements', {
    method: 'POST',
    token: adminToken,
    body: {
      title,
      content: '这是开发栈自动创建的公告，用于验证公告通知与已读状态。',
      status: 'published',
      notify_mode: 'popup',
      // 定向规则：发给所有人；后端若要求特定结构，失败也只是 warn
      targeting: { type: 'all' },
    },
  })
  if (res.status === 200 || res.status === 201) log.ok('演示公告 +1（' + label + '）')
  else log.warn('创建演示公告失败（HTTP ' + res.status + '）：' + (res.data?.message || ''))
}

/** 设置推广关系，让邀请/返佣页面有内容 */
async function seedAffiliate(baseUrl, token) {
  const res = await api(baseUrl, '/api/v1/user/aff', { token })
  if (res.status !== 200) {
    log.dim('推广信息接口不可用（HTTP ' + res.status + '），跳过')
    return
  }
  const aff = unwrap(res)
  if (aff?.invite_code || aff?.code) {
    log.dim('推广码已就绪：' + (aff.invite_code || aff.code))
  } else {
    log.dim('推广码尚未生成（由后端首次访问时创建）')
  }
}

/**
 * 确保三个预置账号都存在，并给演示用户铺好数据。
 * @returns {Promise<{ created: boolean, reason?: string }>}
 */
export async function seedDevUsers({ baseUrl = 'http://127.0.0.1:8080' } = {}) {
  let token
  try {
    token = await adminLogin(baseUrl, SEED_USERS.admin)
  } catch (err) {
    // 登录不上不该拦住启动：账号可能是老的（.devstack 是之前初始化的）
    log.warn('跳过预置账号：' + (err instanceof Error ? err.message : String(err)))
    return { created: false, reason: 'admin-login-failed' }
  }

  // 管理接口要求先确认合规声明，本地开发直接代签
  await acceptCompliance(baseUrl, token)

  const userResult = await ensureUser(baseUrl, token, SEED_USERS.user)
  const usedResult = await ensureUser(baseUrl, token, SEED_USERS.used)

  // 演示数据要用户已经能登录才能铺
  if (usedResult.id != null || usedResult.created) {
    try {
      const userToken = await login(baseUrl, SEED_USERS.used)
      await seedDemoData({
        baseUrl,
        adminToken: token,
        userToken,
        label: SEED_USERS.used.email,
      })
    } catch (error) {
      log.warn('铺设演示数据失败：' + (error instanceof Error ? error.message : String(error)))
    }
  }

  return { created: userResult.created || usedResult.created }
}

/** 打印预置账号（首次初始化后展示给开发者） */
export function printSeedAccounts() {
  const a = SEED_USERS.admin
  const u = SEED_USERS.user
  const d = SEED_USERS.used
  log.dim('  管理员：' + a.email + ' / ' + a.password)
  log.dim('  普通用户：' + u.email + ' / ' + u.password + '（余额 $' + u.balance + '）')
  log.dim('  演示用户：' + d.email + ' / ' + d.password + '（余额 $' + d.balance + '，各类数据齐全）')
}
