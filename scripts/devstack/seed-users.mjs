/**
 * scripts/devstack/seed-users.mjs —— 首次启动后预置开发账号
 * ==========================================================
 *
 * 后端 AUTO_SETUP 只会建一个管理员（ADMIN_EMAIL / ADMIN_PASSWORD）。
 * 开发时还想要一个普通用户来验证用户端界面，所以初始化完成后：
 *
 *   1. 用管理员账号登录，拿 token；
 *   2. 通过 POST /api/v1/admin/users 建一个普通用户（role=user）；
 *   3. 给它一笔测试余额，方便直接调接口 / 买套餐。
 *
 * 只走公开的 REST 接口，不直接写数据库、不自己算 bcrypt 哈希——
 * 后端改密码策略或加字段时这里自动跟着走。
 *
 * 幂等：用户已存在（409 / EMAIL_EXISTS）就跳过，不报错。
 */

import { log } from './util.mjs'

/**
 * 预置的开发账号。**密码是固定值**，方便直接登录、不用记。
 *
 * 后端只要求密码 >= 8 位，这里故意用最简单好记的组合——
 * 这些账号只存在于本机 .devstack 的数据库里，不会出现在任何线上实例。
 * 需要换就设 .env 里的 STACK_*_PASSWORD，然后 pnpm devstack reset 重跑。
 */
export const SEED_USERS = {
  admin: {
    email: process.env.STACK_ADMIN_EMAIL || 'admin@local.test',
    password: process.env.STACK_ADMIN_PASSWORD || 'admin123456',
    role: 'admin',
  },
  user: {
    email: process.env.STACK_USER_EMAIL || 'user@local.test',
    password: process.env.STACK_USER_PASSWORD || '{{SECRET_qn8s1x3v}}',
    role: 'user',
    /** 普通用户的初始余额（USD），方便直接调接口 */
    balance: Number(process.env.STACK_USER_BALANCE || 100),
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

/** 管理员登录，返回 access_token */
async function adminLogin(baseUrl, admin) {
  const res = await api(baseUrl, '/api/v1/auth/login', {
    method: 'POST',
    body: { email: admin.email, password: admin.password },
  })
  if (res.status !== 200 || !res.data?.data?.access_token) {
    throw new Error(
      '管理员登录失败（HTTP ' + res.status + '）：' + (res.data?.message || '检查 ADMIN_EMAIL / ADMIN_PASSWORD'),
    )
  }
  return res.data.data.access_token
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
 * 确保预置的普通用户存在。
 * @returns {Promise<{ created: boolean, reason?: string }>}
 */
export async function seedDevUsers({ baseUrl = 'http://127.0.0.1:8080' } = {}) {
  const admin = SEED_USERS.admin
  const user = SEED_USERS.user

  let token
  try {
    token = await adminLogin(baseUrl, admin)
  } catch (err) {
    // 登录不上不该拦住启动：账号可能是老的（.devstack 是之前初始化的）
    log.warn('跳过预置普通用户：' + (err instanceof Error ? err.message : String(err)))
    return { created: false, reason: 'admin-login-failed' }
  }

  // 管理接口要求先确认合规声明，本地开发直接代签
  await acceptCompliance(baseUrl, token)

  const res = await api(baseUrl, '/api/v1/admin/users', {
    method: 'POST',
    token,
    body: {
      email: user.email,
      password: user.password,
      role: user.role,
      balance: user.balance,
      concurrency: 5,
    },
  })

  if (res.status === 200 || res.status === 201) {
    log.ok('已创建普通用户：' + user.email)
    return { created: true }
  }

  // 已存在：后端返回 409，或 400 + EMAIL_EXISTS
  const code = res.data?.reason || res.data?.code
  const msg = String(res.data?.message || '')
  if (res.status === 409 || code === 'EMAIL_EXISTS' || /already exists/i.test(msg)) {
    log.dim('普通用户已存在，跳过：' + user.email)
    return { created: false, reason: 'exists' }
  }

  log.warn('创建普通用户失败（HTTP ' + res.status + '）：' + (msg || '未知错误'))
  return { created: false, reason: 'failed' }
}

/** 打印预置账号（首次初始化后展示给开发者） */
export function printSeedAccounts() {
  const a = SEED_USERS.admin
  const u = SEED_USERS.user
  log.dim('  管理员：' + a.email + ' / ' + a.password)
  log.dim('  普通用户：' + u.email + ' / ' + u.password + '（余额 $' + u.balance + '）')
}
