import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, isAbsolute, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const webRoot = fileURLToPath(new URL('./dist/', import.meta.url))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

async function serveFrontend(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }

  let path
  try {
    path = resolve(webRoot, '.' + decodeURIComponent(pathname))
  } catch {
    res.writeHead(400).end()
    return
  }
  const relativePath = relative(webRoot, path)
  if (isAbsolute(relativePath) || relativePath === '..' || relativePath.startsWith('../') || relativePath.startsWith('..\\')) {
    res.writeHead(403).end()
    return
  }

  const extension = extname(path)
  try {
    const body = await readFile(extension ? path : resolve(webRoot, 'index.html'))
    res.writeHead(200, {
      'Content-Type': types[extension || '.html'] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(req.method === 'HEAD' ? undefined : body)
  } catch (error) {
    res.writeHead(error.code === 'ENOENT' || error.code === 'EISDIR' ? 404 : 500).end()
  }
}


const user = {
  id: 1, username: '预览用户', email: 'user@preview.local', role: 'user',
  balance: 28.5, concurrency: 5, status: 'active', run_mode: 'standard',
  balance_notify_extra_emails: [],
}

const startedAt = Date.now()
const minute = 60_000
const previousProbes = {
  openai: Array(7).fill('operational'),
  anthropic: ['operational', 'operational', 'degraded', 'operational', 'operational', 'operational', 'operational'],
  gemini: ['operational', 'operational', 'degraded', 'operational', 'operational', 'degraded', 'degraded'],
  deepseek: ['operational', 'operational', 'degraded', 'failed', 'operational', 'degraded', 'failed'],
}
const channelMonitors = [
  { name: 'OpenAI', provider: 'openai', primary_model: 'gpt-5.1', primary_status: 'operational', latency: 420, availability: 99.9 },
  { name: 'Claude', provider: 'anthropic', primary_model: 'claude-sonnet-4-5', primary_status: 'operational', latency: 690, availability: 99.8 },
  { name: 'Gemini', provider: 'gemini', primary_model: 'gemini-2.5-pro', primary_status: 'degraded', latency: 3200, availability: 97.6 },
  { name: 'DeepSeek', provider: 'deepseek', primary_model: 'deepseek-v3.2', primary_status: 'failed', latency: null, availability: 95.2 },
  { name: 'OpenAI · 备用', provider: 'openai', primary_model: 'gpt-5-mini', primary_status: 'operational', latency: 530, availability: 99.7 },
  { name: 'Claude · 高速', provider: 'anthropic', primary_model: 'claude-haiku-4-5', primary_status: 'operational', latency: 370, availability: 99.6 },
  { name: 'Gemini · Flash', provider: 'gemini', primary_model: 'gemini-2.5-flash', primary_status: 'operational', latency: 310, availability: 99.4 },
  { name: 'DeepSeek · 推理', provider: 'deepseek', primary_model: 'deepseek-reasoner', primary_status: 'degraded', latency: 2800, availability: 98.2 },
].map(({ latency, availability, ...channel }, index) => ({
  ...channel, id: index + 1, group_name: '预览分组', primary_latency_ms: latency,
  primary_ping_latency_ms: index === 0 ? null : latency, availability_7d: availability, extra_models: [],
  timeline: [
    ...Array.from({ length: 52 }, (_, i) => i % 17 === 8 ? 'degraded' : 'operational'),
    ...previousProbes[channel.provider],
    channel.primary_status,
  ].map((status, i, probes) => ({
    status,
    latency_ms: i === probes.length - 1 ? latency : null,
    ping_latency_ms: i === probes.length - 1 && index !== 0 ? latency : null,
    checked_at: new Date(startedAt - (probes.length - 1 - i) * minute).toISOString(),
  })),
}))
const day = 24 * 60 * minute
const redeemHistory = [
  { type: 'balance', value: 12.5 },
  { type: 'concurrency', value: 2 },
  { type: 'subscription', value: 7, validity_days: 7, group_id: 1, group: { id: 1, name: '开发测试' } },
  { type: 'admin_balance', value: -2 },
  { type: 'admin_concurrency', value: 1 },
].map((entry, index) => {
  const timestamp = new Date(startedAt - (index + 1) * day).toISOString()
  return {
    ...entry, id: index + 1, code: `PREVIEW-HISTORY-0${index + 1}`,
    status: 'used', created_at: timestamp, used_at: timestamp,
  }
})
const affiliate = {
  user_id: user.id, aff_code: 'BEICHEN88', aff_count: 3, aff_quota: 8.4,
  aff_frozen_quota: 2, aff_history_quota: 12.8, effective_rebate_rate_percent: 10,
  invitees: [
    { username: '晨星', total_rebate: 6.4 },
    { username: '远航', total_rebate: 4.8 },
    { username: '流光', total_rebate: 1.6 },
  ].map((invitee, index) => ({
    ...invitee, user_id: index + 2, email: `preview-${index + 1}@example.test`,
    created_at: new Date(startedAt - (index + 2) * day).toISOString(),
  })),
}
const keyProfiles = [
  { name: '开发预览', limits: [0.01, 0.03, 0.08] },
  { name: '测试预览', quota: 10, expiresInDays: 14, limits: [0.02, 0.06, 0.15] },
  { name: '客服助手', quota: 50, limits: [0, 0.04, 0.12] },
  { name: '文档摘要', quota: 20, limits: [0.03] },
  { name: '数据分析', quota: 30, expiresInDays: 30 },
  { name: '自动化巡检', quota: 5, expiresInDays: 7 },
  { name: '旧版客户端', status: 'inactive' },
  { name: '限时体验', status: 'expired', quota: 2, expiresInDays: -1 },
].map(({ name, status = 'active', quota = 0, expiresInDays, limits = [] }, index) => ({
  id: index + 1, user_id: user.id, name, key: `sk-preview-example-0${index + 1}`,
  status, quota, group_id: null, created_at: new Date(startedAt - (7 + index) * day).toISOString(),
  expires_at: expiresInDays ? new Date(startedAt + expiresInDays * day).toISOString() : null,
  rate_limit_5h: limits[0] ?? 0,
  rate_limit_1d: limits[1] ?? 0,
  rate_limit_7d: limits[2] ?? 0,
}))
const usageGroups = [
  { id: 1, name: '开发测试', platform: 'openai' },
  { id: 2, name: '在线服务', platform: 'openai' },
  { id: 3, name: '批量任务', platform: 'openai' },
]
const availableChannels = [
  {
    name: 'OpenAI 通用服务',
    description: '对话、代码生成和结构化输出',
    platforms: [channelSection('openai', usageGroups, [
      ['gpt-5.1', 1.25, 10], ['gpt-5-mini', 0.25, 2],
    ])],
  },
  {
    name: '长文与多模态',
    description: '长文分析、图片理解和内容生成',
    platforms: [
      channelSection('anthropic', [{ id: 4, name: '长文处理' }], [
        ['claude-sonnet-4-5', 3, 15], ['claude-haiku-4-5', 1, 5],
      ]),
      channelSection('gemini', [{ id: 5, name: '多模态体验' }], [
        ['gemini-2.5-pro', 1.25, 10], ['gemini-2.5-flash', 0.3, 2.5],
      ]),
    ],
  },
  {
    name: 'DeepSeek 推理',
    description: '推理、摘要和批量文本处理',
    platforms: [channelSection('deepseek', [{ id: 6, name: '推理体验' }], [
      ['deepseek-v3.2', 0.28, 0.42], ['deepseek-reasoner', 0.55, 2.19],
    ])],
  },
]

function channelSection(platform, groups, models) {
  return {
    platform,
    groups: groups.map(group => ({
      ...group, platform, subscription_type: 'standard', rate_multiplier: 1,
      peak_rate_enabled: false, peak_start: '', peak_end: '', peak_rate_multiplier: 0,
      is_exclusive: false,
    })),
    supported_models: models.map(([name, input, output]) => ({
      name, platform,
      pricing: {
        billing_mode: 'token', input_price: input / 1_000_000, output_price: output / 1_000_000,
        cache_write_price: null, cache_read_price: null, image_input_price: null,
        image_output_price: null, per_request_price: null, intervals: [],
      },
    })),
  }
}

const plazaUnitModels = [
  ['gpt-image-1', 'image', 0.05],
  ['gpt-5-mini-per-request', 'per_request', 0.02],
  ['sora-2', 'video', 0.15],
].map(([name, billingMode, price]) => ({
  name,
  platform: 'openai',
  pricing: {
    billing_mode: billingMode, per_request_price: price, input_price: null, output_price: null,
    cache_write_price: null, cache_read_price: null, image_input_price: null, image_output_price: null, intervals: [],
  },
  official_pricing: null,
}))

const modelPlaza = {
  description: '',
  groups: availableChannels.flatMap(channel => channel.platforms.flatMap(section =>
    section.groups.map(group => ({
      ...group,
      description: channel.description,
      rate_multiplier: group.id === 2 ? 1.2 : 1,
      image_rate_independent: false,
      image_rate_multiplier: 1,
      video_rate_independent: false,
      video_rate_multiplier: 1,
      long_context_pricing_enabled: true,
      models: [
        ...section.supported_models.map(model => ({ ...model, official_pricing: null })),
        ...(group.id === 1 ? plazaUnitModels : []),
      ],
    })),
  )),
}

const usage = [
  { model: 'deepseek-v3.2', input: 1248, output: 392, cacheRead: 3500, cost: 0.0014, duration: 861, minutesAgo: 1 },
  { model: 'gpt-5.1', input: 2456, output: 681, cacheRead: 15600, cost: 0.0243, duration: 1124, minutesAgo: 2 },
  { model: 'claude-sonnet-4-5', input: 1802, output: 549, cacheWrite: 2900, cost: 0.0136, duration: 985, minutesAgo: 4 },
  { model: 'gemini-2.5-pro', input: 4864, output: 971, cacheRead: 6200, cost: 0.0162, duration: 1532, minutesAgo: 11 },
  { model: 'deepseek-v3.2', input: 962, output: 205, cost: 0.0009, duration: 643, minutesAgo: 25 },
  { model: 'gpt-5.1', input: 3612, output: 913, cost: 0.0298, duration: 1234, minutesAgo: 48 },
  { model: 'claude-sonnet-4-5', input: 1257, output: 345, cacheRead: 16000, cost: 0.0096, duration: 791, minutesAgo: 1440 },
  { model: 'gemini-2.5-pro', input: 6570, output: 836, cacheRead: 14700, cost: 0.016, duration: 1418, minutesAgo: 1537 },
  { model: 'gpt-5.1', input: 6100, output: 1340, cacheRead: 28360, cacheWrite: 2200, cost: 0.026, duration: 1120, minutesAgo: 2880 },
  { model: 'deepseek-v3.2', input: 4500, output: 960, cacheRead: 22600, cacheWrite: 1700, cost: 0.0072, duration: 850, minutesAgo: 4320 },
  { model: 'gemini-2.5-pro', input: 7200, output: 980, cacheRead: 20100, cost: 0.018, duration: 1370, minutesAgo: 5760 },
  { model: 'claude-sonnet-4-5', input: 5900, output: 1880, cacheRead: 19200, cacheWrite: 3100, cost: 0.027, duration: 1260, minutesAgo: 7200 },
  { model: 'gpt-5.1', input: 5100, output: 920, cacheRead: 25500, cacheWrite: 2350, cost: 0.0164, duration: 1230, minutesAgo: 8640 },
].map(({ model, input, output, cacheRead = 0, cacheWrite = 0, cost, duration, minutesAgo }, index) => ({
  id: index + 1, user_id: user.id, api_key_id: keyProfiles[index % keyProfiles.length].id,
  api_key: { name: keyProfiles[index % keyProfiles.length].name },
  group: usageGroups[index % usageGroups.length], group_id: usageGroups[index % usageGroups.length].id,
  request_id: `preview-${index + 1}`, model, input_tokens: input, output_tokens: output,
  cache_read_tokens: cacheRead, cache_creation_tokens: cacheWrite,
  total_cost: cost, actual_cost: Number((cost * 0.8).toFixed(4)),
  duration_ms: duration, stream: true, created_at: new Date(startedAt - minutesAgo * minute).toISOString(),
}))

const previewDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' })
const recordDate = (record) => previewDate.format(Date.parse(record.created_at))
function summarize(records) {
  const sum = (field) => records.reduce((total, record) => total + record[field], 0)
  const input = sum('input_tokens')
  const output = sum('output_tokens')
  const creation = sum('cache_creation_tokens')
  const read = sum('cache_read_tokens')
  return {
    requests: records.length,
    input_tokens: input,
    output_tokens: output,
    cache_creation_tokens: creation,
    cache_read_tokens: read,
    total_tokens: input + output + creation + read,
    cost: Number(sum('total_cost').toFixed(4)),
    actual_cost: Number(sum('actual_cost').toFixed(4)),
  }
}

const averageDuration = (records) => records.length
  ? Math.round(records.reduce((total, record) => total + record.duration_ms, 0) / records.length)
  : 0

const rateWindowDurations = { '5h': 5 * 60 * minute, '1d': day, '7d': 7 * day }
const keys = keyProfiles.map(key => {
  const records = usage.filter(record => record.api_key_id === key.id)
  const lastUsedAt = records[0]?.created_at ?? null
  const rateUsage = {}
  for (const [window, duration] of Object.entries(rateWindowDurations)) {
    const recent = records.filter(record => Date.parse(record.created_at) > startedAt - duration)
    const windowStart = recent.at(-1)?.created_at ?? null
    rateUsage[`usage_${window}`] = summarize(recent).actual_cost
    rateUsage[`window_${window}_start`] = windowStart
    rateUsage[`reset_${window}_at`] = windowStart ? new Date(Date.parse(windowStart) + duration).toISOString() : null
  }
  return {
    ...key, ...rateUsage, quota_used: summarize(records).actual_cost,
    last_used_at: lastUsedAt, last_used_ip: lastUsedAt ? `198.51.100.${20 + key.id}` : null,
  }
})

function statsWithPrefix(prefix, records) {
  return Object.fromEntries(Object.entries(summarize(records)).map(([field, value]) => [
    `${prefix}_${field === 'total_tokens' ? 'tokens' : field}`, value,
  ]))
}

function dashboardStats() {
  const now = Date.now()
  const today = usage.filter((record) => recordDate(record) === previewDate.format(now))
  const recent = usage.filter((record) => Date.parse(record.created_at) >= now - 5 * minute)
  const lastFiveMinutes = summarize(recent)
  return {
    total_api_keys: keys.length, active_api_keys: keys.filter(key => key.status === 'active').length,
    ...statsWithPrefix('total', usage),
    ...statsWithPrefix('today', today),
    average_duration_ms: averageDuration(usage),
    rpm: Math.round(lastFiveMinutes.requests / 5),
    tpm: Math.round(lastFiveMinutes.total_tokens / 5),
  }
}

function usageFor(params) {
  const start = params.get('start_date')
  const end = params.get('end_date')
  const model = params.get('model')
  const keyId = params.get('api_key_id')
  const groupId = params.get('group_id')
  return usage.filter((record) => {
    const date = recordDate(record)
    return (!start || date >= start) && (!end || date <= end)
      && (!model || record.model === model)
      && (!keyId || record.api_key_id === Number(keyId))
      && (!groupId || record.group_id === Number(groupId))
  })
}

function summarizeBy(records, key, label) {
  return [...new Set(records.map(key))].map((value) => ({
    [label]: value, ...summarize(records.filter((record) => key(record) === value)),
  }))
}

function keyUsageStats() {
  const today = previewDate.format(Date.now())
  return Object.fromEntries(keys.map((key) => {
    const records = usage.filter((record) => record.api_key_id === key.id)
    return [key.id, {
      api_key_id: key.id,
      total_actual_cost: summarize(records).actual_cost,
      today_actual_cost: summarize(records.filter((record) => recordDate(record) === today)).actual_cost,
    }]
  }))
}

function paginate(records, params) {
  const page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1)
  const pageSize = Math.max(1, Number.parseInt(params.get('page_size'), 10) || 20)
  const start = (page - 1) * pageSize
  return { items: records.slice(start, start + pageSize), total: records.length, page, page_size: pageSize, total_pages: Math.ceil(records.length / pageSize) }
}

const data = new Map([
  ['/setup/status', { needs_setup: false, step: 'complete' }],
  ['/api/v1/settings/public', { site_name: 'Sub2API', registration_enabled: true, model_plaza_enabled: true, channel_monitor_enabled: true, channel_monitor_mode: 'v1', custom_menu_items: [], custom_endpoints: [] }],
  ['/api/v1/auth/me', user],
  ['/api/v1/user/totp/status', { enabled: false, feature_enabled: false }],
  ['/api/v1/user/aff', affiliate],
  ['/api/v1/announcements', [{
    id: 1, title: '控制台使用指南', notify_mode: 'silent',
    content: '在快捷操作中打开「新手教程」，即可查看创建 API 密钥、查询调用费用和使用兑换码的说明。',
    created_at: new Date(startedAt).toISOString(), updated_at: new Date(startedAt).toISOString(), read_at: new Date(startedAt).toISOString(),
  }]],
  ['/api/v1/subscriptions/active', []],
  ['/api/v1/groups/available', availableChannels.flatMap(channel => channel.platforms.flatMap(section => section.groups))],
  ['/api/v1/groups/rates', {}],
  ['/api/v1/channels/available', availableChannels],
  ['/api/v1/model-plaza', modelPlaza],
  ['/api/v1/channel-monitors', { items: channelMonitors }],
])

createServer((req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'http://127.0.0.1')
  if (pathname === '/') {
    res.writeHead(302, { Location: '/api/preview/user' }).end()
    return
  }
  if (!pathname.startsWith('/api/') && !pathname.startsWith('/v1/') && pathname !== '/setup/status') {
    void serveFrontend(req, res, pathname)
    return
  }
  if (req.method === 'GET' && pathname === '/api/preview/user') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(`<!doctype html><meta charset="utf-8"><title>用户控制台预览</title><script>
      localStorage.setItem('auth_token', 'theme-preview-user')
      localStorage.setItem('auth_user', JSON.stringify(${JSON.stringify(user)}))
      location.replace('/dashboard')
    </script>`)
    return
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (req.method === 'POST' && pathname === '/api/v1/user/aff/transfer') {
    req.resume()
    const transferredQuota = affiliate.aff_quota
    if (transferredQuota <= 0) {
      res.writeHead(400)
      res.end(JSON.stringify({ code: 1, message: '没有可转入的返利额度' }))
      return
    }
    affiliate.aff_quota = 0
    user.balance = Number((user.balance + transferredQuota).toFixed(2))
    res.end(JSON.stringify({ code: 0, message: 'ok', data: { transferred_quota: transferredQuota, balance: user.balance } }))
    return
  }
  if (req.method === 'POST' && pathname === '/api/v1/usage/dashboard/api-keys-usage') {
    req.resume()
    res.end(JSON.stringify({ code: 0, message: 'ok', data: { stats: keyUsageStats() } }))
    return
  }

  let payload = data.get(pathname)
  const monitorMatch = pathname.match(/^\/api\/v1\/channel-monitors\/(\d+)\/status$/)
  if (monitorMatch) {
    const monitor = channelMonitors.find(item => item.id === Number(monitorMatch[1]))
    if (monitor) {
      payload = {
        id: monitor.id, name: monitor.name, provider: monitor.provider, group_name: monitor.group_name,
        models: [{
          model: monitor.primary_model, latest_status: monitor.primary_status,
          latest_latency_ms: monitor.primary_latency_ms, avg_latency_7d_ms: monitor.primary_latency_ms,
          availability_7d: monitor.availability_7d, availability_15d: monitor.availability_7d,
          availability_30d: monitor.availability_7d,
        }],
      }
    }
  }
  if (pathname === '/api/v1/usage/dashboard/stats') payload = dashboardStats()
  if (pathname === '/api/v1/usage') {
    const direction = searchParams.get('sort_order') === 'asc' ? 1 : -1
    const records = usageFor(searchParams).sort((a, b) => direction * a.created_at.localeCompare(b.created_at))
    payload = paginate(records, searchParams)
  }
  if (pathname === '/api/v1/usage/stats') {
    const records = usageFor(searchParams)
    const totals = statsWithPrefix('total', records)
    payload = { ...totals, total_cache_tokens: totals.total_cache_creation_tokens + totals.total_cache_read_tokens, average_duration_ms: averageDuration(records) }
  }
  if (pathname === '/api/v1/usage/dashboard/models') {
    payload = { models: summarizeBy(usageFor(searchParams), (record) => record.model, 'model') }
  }
  if (pathname === '/api/v1/usage/dashboard/snapshot-v2') {
    const records = usageFor(searchParams)
    const hour = searchParams.get('granularity') === 'hour'
    const bucket = (record) => hour
      ? new Date(Math.floor(Date.parse(record.created_at) / 3_600_000) * 3_600_000).toISOString()
      : recordDate(record)
    payload = { groups: [] }
    if (searchParams.get('include_group_stats') === 'true') {
      payload.groups = summarizeBy(records, (record) => record.group, 'group')
        .map(({ group, ...totals }) => ({ group_id: group.id, group_name: group.name, ...totals }))
    }
    if (searchParams.get('include_trend') !== 'false') {
      payload.trend = summarizeBy(records, bucket, 'date').reverse()
    }
    if (searchParams.get('include_model_stats') !== 'false') {
      payload.models = summarizeBy(records, (record) => record.model, 'model').sort((a, b) => b.total_tokens - a.total_tokens)
    }
  }
  if (pathname === '/api/v1/keys') payload = paginate(keys, searchParams)
  if (pathname === '/api/v1/redeem/history') payload = paginate(redeemHistory, searchParams)
  if (req.method !== 'GET' || payload === undefined) {
    res.writeHead(req.method === 'GET' ? 404 : 405)
    res.end(JSON.stringify({ code: 1, message: '本地样式预览未提供此接口' }))
    return
  }
  res.end(JSON.stringify({ code: 0, message: 'ok', data: payload }))
}).listen(Number(process.env.SUB2API_PREVIEW_PORT || 3100), '127.0.0.1', function () {
  const address = this.address()
  const url = 'http://127.0.0.1:' + address.port + '/'
  console.log('北辰 API 用户控制台预览：' + url)
  console.log('关闭此窗口或按 Ctrl+C 停止预览。')
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    const browser = spawn('explorer.exe', [url], { detached: true, stdio: 'ignore', windowsHide: true })
    browser.on('error', () => {})
    browser.unref()
  }
})
