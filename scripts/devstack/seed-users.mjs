/**
 * scripts/devstack/seed-users.mjs —— 首次初始化后预置开发账号
 * ==========================================================
 *
 * 后端 AUTO_SETUP 只建管理员（admin@local.com）。这里在首次初始化完成后补齐：
 *   1. 管理员登录拿 token（并代签本地合规声明，否则管理接口 423）；
 *   2. 建普通用户 user@local.com（余额 $100）；
 *   3. 建 USD 演示用户 usd@local.com 并铺满全部用户端页面数据（seed-data.mjs）。
 *
 * 只走公开 REST 接口，不直接写数据库。幂等：已存在就跳过，重复执行不堆重复数据。
 * Setup 模式（STACK_SETUP=1）不会走到这里——向导完成后 config.yaml 已存在，
 * firstRun 为 false，不自动创建任何账号。
 */

import { log } from './util.mjs'
import { DEFAULT_ADMIN } from './backend.mjs'
import { DEMO_USER, seedDemoData } from './seed-data.mjs'

/**
 * 预置账号契约：写死，不读环境变量。任何机器同一套，方便直接登录。
 * 只存在于本机 .devstack 的数据库里。换账号：改这里 + seed-data.mjs，
 * 然后 pnpm devstack reset && pnpm dev。
 */
export const SEED_USERS = {
  admin: { ...DEFAULT_ADMIN, role: 'admin' },
  user: {
    email: 'user@local.com',
    password: 'pw000000',
    role: 'user',
    balance: 100,
  },
  usd: DEMO_USER,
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

function unwrap(res) {
  return res.data?.data ?? res.data
}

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

/** 管理员首次登录须确认合规声明，本地开发直接代签（只影响本机数据库） */
async function acceptCompliance(baseUrl, token) {
  const res = await api(baseUrl, '/api/v1/admin/compliance/accept', {
    method: 'POST',
    token,
    body: {
      phrase: 'I have read, understood, and agree to the Sub2API Deployment and Operation Compliance Commitment',
      language: 'en',
    },
  })
  if (res.status !== 200 && res.status !== 204) {
    log.warn('代签合规声明失败（HTTP ' + res.status + '）：' + (res.data?.message || '未知错误'))
  }
}

/** 建用户；已存在（409 / EMAIL_EXISTS）跳过 */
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
    log.ok('已创建用户：' + account.email)
    return true
  }
  const code = res.data?.reason || res.data?.code
  const msg = String(res.data?.message || '')
  if (res.status === 409 || code === 'EMAIL_EXISTS' || /already exists/i.test(msg)) {
    log.dim('用户已存在，跳过：' + account.email)
    return false
  }
  log.warn('创建用户失败（' + account.email + '，HTTP ' + res.status + '）：' + (msg || '未知错误'))
  return false
}

/**
 * 确保三个预置账号都存在，并给 USD 演示用户铺好全页面数据。
 * 登录不上管理员时只 warn 不拦启动（.devstack 可能是旧账号初始化的）。
 */
export async function seedDevUsers({ baseUrl = 'http://127.0.0.1:8080' } = {}) {
  let token
  try {
    token = await login(baseUrl, SEED_USERS.admin)
  } catch (err) {
    log.warn('跳过预置账号：管理员' + (err instanceof Error ? err.message : String(err)))
    return { created: false, reason: 'admin-login-failed' }
  }

  await acceptCompliance(baseUrl, token)
  const userCreated = await ensureUser(baseUrl, token, SEED_USERS.user)

  let demo = { created: false }
  try {
    demo = await seedDemoData({ baseUrl, adminToken: token, log })
  } catch (error) {
    log.warn('铺设 USD 演示用户数据失败：' + (error instanceof Error ? error.message : String(error)))
  }

  // 账号表由启动入口在任务板收掉后统一打印（run.mjs），这里不重复
  return { created: userCreated || demo.created }
}

/** 打印预置账号（首次初始化后展示） */
export function printSeedAccounts() {
  const a = SEED_USERS.admin
  const u = SEED_USERS.user
  const d = SEED_USERS.usd
  log.step('开发账号（仅本机 .devstack）：')
  log.dim('  管理员    ' + a.email + ' / ' + a.password)
  log.dim('  普通用户  ' + u.email + ' / ' + u.password + '（余额 $' + u.balance + '）')
  log.dim('  USD 演示  ' + d.email + ' / ' + d.password + '（余额 $' + d.balance + '，全页面数据）')
}
