import type { Plugin } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  constants,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { createHash, randomUUID } from 'node:crypto'

const AGENT_IMPORT_TARGETS = ['magpie', 'workbuddy', 'dsh', 'zcode'] as const

export type AgentImportTarget = (typeof AGENT_IMPORT_TARGETS)[number]

interface AgentImportInput {
  target: AgentImportTarget
  apiKey: string
  baseUrl: string
  models: string[]
  platform?: string
  siteName?: string
  keyId?: number
  keyName?: string
  codexUnavailable?: boolean
}

interface AgentImportResult {
  ok: true
  target: AgentImportTarget
  launched: boolean
  message: string
}

class AgentImportError extends Error {}

const MAX_BODY_BYTES = 64 * 1024

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

function isLoopbackAddress(address: string | undefined): boolean {
  if (!address) return false
  const normalized = address.replace(/^::ffff:/i, '')
  return normalized === '127.0.0.1' || normalized === '::1'
}

function isLocalRequest(req: IncomingMessage): boolean {
  if (!isLoopbackAddress(req.socket.remoteAddress)) return false
  if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return false
  try {
    const host = req.headers.host
    if (!host) return false
    const protocol = 'encrypted' in req.socket && req.socket.encrypted ? 'https' : 'http'
    const requestUrl = new URL(protocol + '://' + host)
    if (!['localhost', '127.0.0.1', '[::1]'].includes(requestUrl.hostname)) return false
    const origin = req.headers.origin
    return req.method === 'POST' || origin ? origin === requestUrl.origin : true
  } catch {
    return false
  }
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new AgentImportError('请求体过大'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim()
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        reject(new AgentImportError('请求体不是有效 JSON'))
      }
    })
    req.on('error', reject)
  })
}

function sanitizeString(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string') throw new AgentImportError(`${field} 必须是字符串`)
  const trimmed = value.trim()
  if (!trimmed) throw new AgentImportError(`${field} 不能为空`)
  if (trimmed.length > maxLength) throw new AgentImportError(`${field} 过长`)
  return trimmed
}

function normalizeBaseUrl(value: string): string {
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new AgentImportError('API 地址格式无效')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new AgentImportError('API 地址只支持 http/https')
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new AgentImportError('API 地址不能带账号密码、查询参数或片段')
  }
  const base = parsed.href.replace(/\/+$/, '')
  return /\/v1$/i.test(base) ? base : `${base}/v1`
}

function stripV1(baseUrl: string): string {
  return baseUrl.replace(/\/v1$/i, '')
}

function validateInput(raw: unknown): AgentImportInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new AgentImportError('请求体必须是 JSON 对象')
  const input = raw as Record<string, unknown>
  const target = input.target
  if (typeof target !== 'string' || !AGENT_IMPORT_TARGETS.includes(target as AgentImportTarget)) {
    throw new AgentImportError('不支持的 Agent 目标')
  }
  const apiKey = sanitizeString(input.apiKey, 'API Key', 512)
  if (!/^[\x21-\x7E]+$/.test(apiKey)) throw new AgentImportError('API Key 含有非法字符')
  const baseUrl = normalizeBaseUrl(sanitizeString(input.baseUrl, 'API 地址', 500))
  const rawModels = Array.isArray(input.models)
    ? input.models
    : typeof input.model === 'string'
      ? [input.model]
      : []
  if (rawModels.length === 0) throw new AgentImportError('至少需要一个模型')
  if (rawModels.length > 200) throw new AgentImportError('模型数量过多')
  const models: string[] = []
  for (const rawModel of rawModels) {
    const model = sanitizeString(rawModel, '模型', 160)
    if (!/^[A-Za-z0-9][A-Za-z0-9._:/+@-]*$/.test(model)) throw new AgentImportError('模型名称含有非法字符')
    if (!models.includes(model)) models.push(model)
  }
  const platform = typeof input.platform === 'string' ? input.platform.trim().slice(0, 40) : ''
  const siteName = typeof input.siteName === 'string' ? input.siteName.trim().slice(0, 80) : ''
  const keyName = typeof input.keyName === 'string' ? input.keyName.trim().slice(0, 120) : ''
  const keyId = typeof input.keyId === 'number' && Number.isFinite(input.keyId) ? Math.trunc(input.keyId) : undefined
  const codexUnavailable = input.codexUnavailable === true
  return { target: target as AgentImportTarget, apiKey, baseUrl, models, platform, siteName, keyName, keyId, codexUnavailable }
}

function readJsonFile(file: string, fallback: unknown): unknown {
  if (!existsSync(file)) return fallback
  const raw = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
  if (!raw.trim()) return fallback
  return JSON.parse(raw)
}

function writeFileAtomic(file: string, content: string): void {
  mkdirSync(dirname(file), { recursive: true })
  const tempFile = file + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(tempFile, content, { mode: 0o600, flag: 'wx' })
    const backupFile = file + '.sub2api-bak'
    if (existsSync(file) && !existsSync(backupFile)) copyFileSync(file, backupFile, constants.COPYFILE_EXCL)
    renameSync(tempFile, file)
  } finally {
    rmSync(tempFile, { force: true })
  }
}

function writeJsonFile(file: string, value: unknown): void {
  writeFileAtomic(file, `${JSON.stringify(value, null, 2)}\n`)
}

function findOnPath(exeName: string): string | null {
  try {
    const finder = process.platform === 'win32' ? 'where.exe' : 'which'
    const output = execFileSync(finder, [exeName], {
      encoding: 'utf8',
      timeout: 2500,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    const first = output.split(/\r?\n/).map((line) => line.trim()).find(Boolean)
    return first || null
  } catch {
    return null
  }
}

function firstExisting(candidates: string[]): string | null {
  return candidates.find((candidate) => candidate && existsSync(candidate)) || null
}

function localAppDataDir(): string {
  return process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
}

function findWorkBuddyExecutable(): string | null {
  if (process.platform !== 'win32') return null
  return firstExisting([
    join(localAppDataDir(), 'Programs', 'WorkBuddy', 'WorkBuddy.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'WorkBuddy', 'WorkBuddy.exe'),
    join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'WorkBuddy', 'WorkBuddy.exe'),
  ])
}

function findZCodeExecutable(): string | null {
  if (process.platform !== 'win32') return null
  const localPrograms = join(localAppDataDir(), 'Programs')
  return firstExisting([
    join(localPrograms, 'ZCode', 'ZCode.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'ZCode', 'ZCode.exe'),
    join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'ZCode', 'ZCode.exe'),
  ])
}

function findMagpieExecutable(): string | null {
  if (process.platform !== 'win32') return null
  const localPrograms = join(localAppDataDir(), 'Programs')
  return firstExisting([
    join(localPrograms, 'magpie', 'magpie.exe'),
    join(localPrograms, 'Magpie', 'Magpie.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'magpie', 'magpie.exe'),
  ])
}

function findMagpieCli(): string | null {
  if (process.platform !== 'win32') return findOnPath('magpie')
  const localPrograms = join(localAppDataDir(), 'Programs')
  return firstExisting([
    join(localPrograms, 'magpie', 'magpie.com'),
    join(localPrograms, 'Magpie', 'magpie.com'),
  ])
}

function launchDetached(executable: string, args: string[] = []): void {
  const child = spawn(executable, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  })
  child.on('error', () => undefined)
  child.unref()
}

function openProtocolLink(link: string): void {
  if (process.platform === 'win32') {
    launchDetached('rundll32.exe', ['url.dll,FileProtocolHandler', link])
    return
  }
  launchDetached(process.platform === 'darwin' ? 'open' : 'xdg-open', [link])
}

function runCommand(executable: string, args: string[], timeoutMs: number): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(executable, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    let settled = false
    const finish = (code: number, extra = '') => {
      if (settled) return
      settled = true
      resolve({ code, stderr: `${stderr}${extra}` })
    }
    const timer = setTimeout(() => {
      try {
        child.kill()
      } catch {
        finish(-1, '\ncommand could not be stopped')
        return
      }
      finish(-1, '\ncommand timed out')
    }, timeoutMs)
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8')
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      finish(-1, `\n${String(error)}`)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      finish(code ?? -1)
    })
  })
}

function buildMagpieImportLink(input: AgentImportInput): string {
  const base = normalizeBaseUrl(input.baseUrl)
  const root = stripV1(base)
  const platform = (input.platform || '').toLowerCase()
  const params = new URLSearchParams()
  params.set('name', `${input.siteName || 'Sub2API'}${input.keyName ? ` · ${input.keyName}` : ''}`)
  params.set('homepage', root)

  if (input.codexUnavailable) {
    params.set('anthropic', root)
  } else if (platform === 'anthropic' || platform === 'claude') {
    params.set('anthropic', root)
  } else if (platform === 'gemini') {
    params.set('gemini', root)
  } else if (platform === 'antigravity') {
    params.set('anthropic', root)
    params.set('gemini', root)
  } else if (platform === 'openai') {
    params.set('chat', base)
    params.set('responses', base)
  } else if (platform === 'grok') {
    params.set('chat', base)
  } else if (platform === 'composite') {
    params.set('chat', base)
    params.set('responses', base)
    params.set('anthropic', root)
    params.set('gemini', root)
  } else {
    params.set('chat', base)
    params.set('anthropic', root)
  }

  params.set('key', input.apiKey)
  params.set('models', input.models.join(','))
  return `magpie://import?${params.toString()}`
}

async function importToMagpie(input: AgentImportInput): Promise<AgentImportResult> {
  const cli = findMagpieCli()
  const app = findMagpieExecutable()
  const configDir = join(homedir(), '.config', 'magpie')
  if (!cli && !app && !existsSync(configDir)) {
    throw new AgentImportError('未检测到 Magpie，请先安装 Magpie')
  }

  const link = buildMagpieImportLink(input)
  if (cli) {
    const result = await runCommand(cli, ['import', '-y', link], 10000)
    if (result.code === 0 && !/Access is denied/i.test(result.stderr)) {
      if (app) launchDetached(app)
      return {
        ok: true,
        target: 'magpie',
        launched: Boolean(app),
        message: '已写入 Magpie 供应商配置',
      }
    }
  }

  openProtocolLink(link)
  return {
    ok: true,
    target: 'magpie',
    launched: true,
    message: '已打开 Magpie 的导入确认窗口',
  }
}

function providerIdFor(input: AgentImportInput): string {
  const instance = createHash('sha256').update(input.baseUrl).digest('hex').slice(0, 12)
  return ['sub2api', instance, input.keyId ?? 'api'].join('-')
}

function modelIdSuffix(model: string): string {
  const readable = model.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').slice(0, 45)
  const hash = createHash('sha256').update(model).digest('hex').slice(0, 12)
  return readable + '-' + hash
}

function importToWorkBuddy(input: AgentImportInput): AgentImportResult {
  const configDir = join(homedir(), '.workbuddy')
  const configPath = join(configDir, 'models.json')
  if (!existsSync(configDir)) throw new AgentImportError('未检测到 WorkBuddy（缺少 ~/.workbuddy 目录）')

  const parsed = readJsonFile(configPath, [])
  if (!Array.isArray(parsed)) throw new AgentImportError('WorkBuddy 的 models.json 不是数组，已停止写入')

  const keyBaseId = providerIdFor(input)
  const baseUrl = normalizeBaseUrl(input.baseUrl)
  const kept = parsed.filter((item) => {
    if (!item || typeof item !== 'object') return true
    const id = String((item as Record<string, unknown>).id || '')
    return id !== keyBaseId && !id.startsWith(`${keyBaseId}-`)
  })
  const entries = input.models.map((model) => ({
    id: `${keyBaseId}-${modelIdSuffix(model)}`,
    name: `${input.siteName || 'Sub2API'} · ${model}`,
    vendor: 'Custom',
    url: baseUrl,
    apiKey: input.apiKey,
    supportsToolCall: true,
    supportsImages: true,
    supportsReasoning: true,
    useCustomProtocol: false,
  }))
  kept.push(...entries)

  writeJsonFile(configPath, kept)
  const exe = findWorkBuddyExecutable()
  if (exe) launchDetached(exe)
  return {
    ok: true,
    target: 'workbuddy',
    launched: Boolean(exe),
    message: exe
      ? `已写入 WorkBuddy 的 ${entries.length} 个模型并启动 WorkBuddy`
      : `已写入 WorkBuddy 的 ${entries.length} 个模型，但未找到 WorkBuddy.exe`,
  }
}

function ensureObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function ensureArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function importToZCode(input: AgentImportInput): AgentImportResult {
  const configDir = join(homedir(), '.zcode', 'v2')
  const configPath = join(configDir, 'provider_config.json')
  if (!existsSync(configDir)) throw new AgentImportError('未检测到 ZCode（缺少 ~/.zcode/v2 目录）')

  const raw = readJsonFile(configPath, null)
  const root = ensureObject(raw)
  const config = ensureObject(root.config)
  root.schemaVersion = root.schemaVersion ?? 1
  root.config = config

  const providerConfigRules = ensureObject(config.providerConfigRules)
  const providerRules = ensureArray(providerConfigRules.providerRules)
  config.providerConfigRules = providerConfigRules
  providerConfigRules.providerRules = providerRules

  const modelConfigRules = ensureObject(config.modelConfigRules)
  const providerModelRules = ensureArray(modelConfigRules.providerModelRules)
  const manualProviderModelRules = ensureArray(modelConfigRules.manualProviderModelRules)
  config.modelConfigRules = modelConfigRules
  modelConfigRules.providerModelRules = providerModelRules
  modelConfigRules.manualProviderModelRules = manualProviderModelRules

  const baseUrl = normalizeBaseUrl(input.baseUrl)
  const apiType = (input.platform || '').toLowerCase() === 'anthropic' || (input.platform || '').toLowerCase() === 'claude'
    ? 'anthropic-messages'
    : 'openai-chat-completions'

  const desiredProviderId = providerIdFor(input)
  const existing = providerRules.find(
    (item) => String(ensureObject(item).providerId || '') === desiredProviderId,
  ) as Record<string, unknown> | undefined

  let providerId: string
  let providerRule: Record<string, unknown>
  if (existing) {
    providerId = desiredProviderId
    providerRule = existing
  } else {
    providerId = desiredProviderId
    providerRule = {
      providerId,
      providerName: `${input.siteName || 'Sub2API'}${input.keyName ? ` · ${input.keyName}` : ''}`,
    }
    providerRules.push(providerRule)
  }

  const providerConfig = ensureObject(providerRule.config)
  providerRule.config = providerConfig
  providerConfig.group = providerConfig.group || 'standard-personal'
  providerConfig.access = {
    ...ensureObject(providerConfig.access),
    type: 'api-key',
    apiKey: input.apiKey,
  }
  providerConfig.api = {
    ...ensureObject(providerConfig.api),
    type: apiType,
    baseUrl,
  }

  providerConfig.personalModelIds = [...input.models]
  providerConfig.modelOrder = [...input.models]

  const providerOrder = ensureArray(config.providerOrder).filter((item): item is string => typeof item === 'string')
  if (!providerOrder.includes(providerId)) providerOrder.push(providerId)
  config.providerOrder = providerOrder

  const modelSet = new Set(input.models)
  for (let index = providerModelRules.length - 1; index >= 0; index -= 1) {
    const record = ensureObject(providerModelRules[index])
    if (record.providerId === providerId && !modelSet.has(String(record.modelId || ''))) {
      providerModelRules.splice(index, 1)
    }
  }
  for (const model of input.models) {
    const hasModelRule = providerModelRules.some((item) => {
      const record = ensureObject(item)
      return record.modelId === model && record.providerId === providerId
    })
    if (!hasModelRule) {
      providerModelRules.push({
        modelId: model,
        config: { enabled: true },
        providerId,
      })
    }
  }

  writeJsonFile(configPath, root)
  const exe = findZCodeExecutable()
  if (exe) launchDetached(exe)
  return {
    ok: true,
    target: 'zcode',
    launched: Boolean(exe),
    message: exe
      ? `已写入 ZCode 的 ${input.models.length} 个模型并启动 ZCode`
      : `已写入 ZCode 的 ${input.models.length} 个模型，但未找到 ZCode.exe`,
  }
}

function yamlQuote(value: string): string {
  return JSON.stringify(value)
}

function upsertDshSettings(configPath: string, input: AgentImportInput): void {
  const providerId = providerIdFor(input)
  const markerStart = `# >>> ${providerId} (auto-generated)`
  const markerEnd = `# <<< ${providerId}`
  const original = existsSync(configPath) ? readFileSync(configPath, 'utf8') : ''
  const lines = original.split(/\r?\n/)
  const markerStartIndex = lines.indexOf(markerStart)
  const markerEndIndex = lines.indexOf(markerEnd)
  if (markerStartIndex !== -1 || markerEndIndex !== -1) {
    if (markerStartIndex === -1 || markerEndIndex <= markerStartIndex) {
      throw new AgentImportError('DeepSeek Harness 的导入配置区块不完整')
    }
    lines.splice(markerStartIndex, markerEndIndex - markerStartIndex + 1)
  }

  const baseUrl = normalizeBaseUrl(input.baseUrl)
  let text: string
  const providersIndex = lines.findIndex((line) => /^providers\s*:/.test(line))

  if (providersIndex >= 0) {
    if (!/^providers\s*:\s*(?:\[\]\s*)?(?:#.*)?$/.test(lines[providersIndex])) {
      throw new AgentImportError('DeepSeek Harness 的 providers 格式不支持自动导入')
    }
    lines[providersIndex] = lines[providersIndex].replace(/(:\s*)\[\]\s*/, '$1')
    let insertAt = lines.length
    for (let index = providersIndex + 1; index < lines.length; index += 1) {
      if (/^[A-Za-z_][\w-]*:/.test(lines[index])) {
        insertAt = index
        break
      }
    }
    const firstItem = lines
      .slice(providersIndex + 1, insertAt)
      .find((line) => /^\s*-\s/.test(line))
    const itemIndent = firstItem ? (firstItem.match(/^\s*/) || ['  '])[0] : '  '
    const modelLines = input.models.flatMap((model) => [
      `${itemIndent}    - id: ${yamlQuote(model)}`,
      `${itemIndent}      name: ${yamlQuote(model)}`,
    ])
    const block = [
      markerStart,
      `${itemIndent}- id: ${providerId}`,
      `${itemIndent}  name: ${yamlQuote(input.siteName || 'Sub2API')}`,
      `${itemIndent}  baseURL: ${yamlQuote(baseUrl)}`,
      `${itemIndent}  api_key: ${yamlQuote(input.apiKey)}`,
      `${itemIndent}  api_mode: openai`,
      `${itemIndent}  models:`,
      ...modelLines,
      markerEnd,
    ]
    lines.splice(insertAt, 0, ...block)
    text = lines.join('\n')
  } else {
    const modelLines = input.models.flatMap((model) => [
      `      - id: ${yamlQuote(model)}`,
      `        name: ${yamlQuote(model)}`,
    ])
    const block = [
      '',
      'providers:',
      markerStart,
      `  - id: ${providerId}`,
      `    name: ${yamlQuote(input.siteName || 'Sub2API')}`,
      `    baseURL: ${yamlQuote(baseUrl)}`,
      `    api_key: ${yamlQuote(input.apiKey)}`,
      '    api_mode: openai',
      '    models:',
      ...modelLines,
      markerEnd,
      '',
    ]
    const remaining = lines.join('\n').trimEnd()
    text = remaining ? remaining + '\n' + block.join('\n') : block.join('\n')
  }
  writeFileAtomic(configPath, text)
}

function importToDsh(input: AgentImportInput): AgentImportResult {
  const dshHome = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
  const configPath = join(dshHome, 'settings.yaml')
  const dshOnPath = findOnPath(process.platform === 'win32' ? 'dsh.exe' : 'dsh')
  if (!existsSync(dshHome) && !dshOnPath) {
    throw new AgentImportError('未检测到 DeepSeek Harness（缺少 ~/.dsh/settings.yaml）')
  }
  mkdirSync(dshHome, { recursive: true })
  upsertDshSettings(configPath, input)

  const exe = firstExisting([
    join(localAppDataDir(), 'Programs', 'DeepSeek Harness', 'DeepSeek Harness.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'DeepSeek Harness', 'DeepSeek Harness.exe'),
  ])
  if (exe) launchDetached(exe)
  else if (dshOnPath) launchDetached(dshOnPath)
  return {
    ok: true,
    target: 'dsh',
    launched: Boolean(exe || dshOnPath),
    message: exe || dshOnPath
      ? `已写入 DeepSeek Harness 的 ${input.models.length} 个模型并启动 DeepSeek Harness`
      : `已写入 DeepSeek Harness 的 ${input.models.length} 个模型，请手动启动 DeepSeek Harness`,
  }
}

async function runImport(input: AgentImportInput): Promise<AgentImportResult> {
  if (input.codexUnavailable && input.target !== 'magpie') {
    throw new AgentImportError('Claude 专用分组只支持导入到 Magpie')
  }
  switch (input.target) {
    case 'magpie':
      return importToMagpie(input)
    case 'workbuddy':
      return importToWorkBuddy(input)
    case 'dsh':
      return importToDsh(input)
    case 'zcode':
      return importToZCode(input)
    default:
      throw new AgentImportError('不支持的 Agent 目标')
  }
}

function detectTargets() {
  const workBuddyDir = join(homedir(), '.workbuddy')
  const zcodeDir = join(homedir(), '.zcode', 'v2')
  const dshHome = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
  return {
    magpie: {
      available: Boolean(findMagpieExecutable() || findMagpieCli() || existsSync(join(homedir(), '.config', 'magpie'))),
    },
    workbuddy: {
      available: existsSync(workBuddyDir),
    },
    dsh: {
      available: existsSync(dshHome) || Boolean(findOnPath(process.platform === 'win32' ? 'dsh.exe' : 'dsh')),
    },
    zcode: {
      available: existsSync(zcodeDir),
    },
  }
}

export function devAgentImport(): Plugin {
  return {
    name: 'dev-agent-import',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/agent-import', async (req, res) => {
        if (!isLocalRequest(req) || req.headers['x-dev-agent-import'] !== '1') {
          sendJson(res, 403, { ok: false, message: 'Agent 导入接口只允许本机同源访问' })
          return
        }
        if (req.method === 'GET') {
          sendJson(res, 200, { ok: true, targets: detectTargets() })
          return
        }
        if (req.method !== 'POST') {
          sendJson(res, 405, { ok: false, message: 'Method Not Allowed' })
          return
        }

        try {
          const input = validateInput(await readJsonBody(req))
          const result = await runImport(input)
          sendJson(res, 200, result)
        } catch (error) {
          const message = error instanceof AgentImportError ? error.message : '无法读取或写入本机 Agent 配置'
          sendJson(res, 400, { ok: false, message })
        }
      })
    },
  }
}
