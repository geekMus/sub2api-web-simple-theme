import type { Plugin } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'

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
  configPath?: string
  launched: boolean
  message: string
}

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

function isLocalOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin)
    return ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname)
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
        reject(new Error('请求体过大'))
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
        reject(new Error('请求体不是有效 JSON'))
      }
    })
    req.on('error', reject)
  })
}

function sanitizeString(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string') throw new Error(`${field} 必须是字符串`)
  const trimmed = value.trim()
  if (!trimmed) throw new Error(`${field} 不能为空`)
  if (trimmed.length > maxLength) throw new Error(`${field} 过长`)
  return trimmed
}

function normalizeBaseUrl(value: string): string {
  const parsed = new URL(value)
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('API 地址只支持 http/https')
  }
  if (parsed.username || parsed.password) throw new Error('API 地址不能带账号密码')
  const base = value.trim().replace(/\/+$/, '')
  return /\/v1$/i.test(base) ? base : `${base}/v1`
}

function stripV1(baseUrl: string): string {
  return baseUrl.replace(/\/v1$/i, '')
}

function validateInput(raw: unknown): AgentImportInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('请求体必须是 JSON 对象')
  const input = raw as Record<string, unknown>
  const target = input.target
  if (typeof target !== 'string' || !AGENT_IMPORT_TARGETS.includes(target as AgentImportTarget)) {
    throw new Error('不支持的 Agent 目标')
  }
  const apiKey = sanitizeString(input.apiKey, 'API Key', 512)
  if (!/^[\x21-\x7E]+$/.test(apiKey)) throw new Error('API Key 含有非法字符')
  const baseUrl = normalizeBaseUrl(sanitizeString(input.baseUrl, 'API 地址', 500))
  const rawModels = Array.isArray(input.models)
    ? input.models
    : typeof input.model === 'string'
      ? [input.model]
      : []
  if (rawModels.length === 0) throw new Error('至少需要一个模型')
  if (rawModels.length > 200) throw new Error('模型数量过多')
  const models: string[] = []
  for (const rawModel of rawModels) {
    const model = sanitizeString(rawModel, '模型', 160)
    if (!/^[A-Za-z0-9][A-Za-z0-9._:/+@-]*$/.test(model)) throw new Error(`模型名称含有非法字符：${model}`)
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
  if (existsSync(file)) {
    try {
      copyFileSync(file, `${file}.beichen-bak`)
    } catch {
      // Backup is best effort; never block the import because of it.
    }
  }
  const tempFile = `${file}.${process.pid}.${Date.now()}.tmp`
  writeFileSync(tempFile, content, 'utf8')
  try {
    renameSync(tempFile, file)
  } catch {
    writeFileSync(file, content, 'utf8')
    try {
      rmSync(tempFile, { force: true })
    } catch {
      // Ignore cleanup failures.
    }
  }
}

function writeJsonFile(file: string, value: unknown): void {
  writeFileAtomic(file, `${JSON.stringify(value, null, 2)}\n`)
}

function findOnPath(exeName: string): string | null {
  try {
    const output = execFileSync('where.exe', [exeName], {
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
  const localPrograms = join(localAppDataDir(), 'Programs')
  return firstExisting([
    join(localPrograms, 'WorkBuddy', 'WorkBuddy.exe'),
    `D:\\Users\\${process.env.USERNAME || ''}\\AppData\\Local\\Programs\\WorkBuddy\\WorkBuddy.exe`,
    join(process.env.ProgramFiles || 'C:\\Program Files', 'WorkBuddy', 'WorkBuddy.exe'),
    join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'WorkBuddy', 'WorkBuddy.exe'),
  ]) || findExecutableUnderUserProfiles('WorkBuddy', 'WorkBuddy.exe')
}

function findExecutableUnderUserProfiles(folderName: string, exeName: string): string | null {
  for (const root of ['D:\\Users', 'C:\\Users']) {
    try {
      for (const entry of readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue
        const candidate = join(root, entry.name, 'AppData', 'Local', 'Programs', folderName, exeName)
        if (existsSync(candidate)) return candidate
      }
    } catch {
      // Ignore missing or inaccessible user roots.
    }
  }
  return null
}

function findZCodeExecutable(): string | null {
  const localPrograms = join(localAppDataDir(), 'Programs')
  return firstExisting([
    join(localPrograms, 'ZCode', 'ZCode.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'ZCode', 'ZCode.exe'),
    join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'ZCode', 'ZCode.exe'),
  ])
}

function findMagpieExecutable(): string | null {
  const localPrograms = join(localAppDataDir(), 'Programs')
  return firstExisting([
    join(localPrograms, 'magpie', 'magpie.exe'),
    join(localPrograms, 'Magpie', 'Magpie.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'magpie', 'magpie.exe'),
  ])
}

function findMagpieCli(): string | null {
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
  child.on('error', () => {
    // The config has already been written; launching is best effort.
  })
  child.unref()
}

function openProtocolLink(link: string): void {
  if (process.platform === 'win32') {
    const child = spawn('cmd.exe', ['/c', 'start', '', link], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    })
    child.on('error', () => {
      // Ignore launcher errors here; the caller reports the fallback state.
    })
    child.unref()
    return
  }
  const command = process.platform === 'darwin' ? 'open' : 'xdg-open'
  launchDetached(command, [link])
}

function runCommand(executable: string, args: string[], timeoutMs: number): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(executable, args, { windowsHide: true })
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
        // Ignore kill failures.
      }
      finish(-1, '\ncommand timed out')
    }, timeoutMs)
    child.stdout?.on('data', () => {
      // Drain stdout; CLI progress output is not needed.
    })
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
  params.set('name', `${input.siteName || '北辰 API'}${input.keyName ? ` · ${input.keyName}` : ''}`)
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
    throw new Error('未检测到 Magpie，请先安装 Magpie')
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

function modelIdSuffix(model: string): string {
  return model.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'model'
}

function importToWorkBuddy(input: AgentImportInput): AgentImportResult {
  const configDir = join(homedir(), '.workbuddy')
  const configPath = join(configDir, 'models.json')
  if (!existsSync(configDir)) throw new Error('未检测到 WorkBuddy（缺少 ~/.workbuddy 目录）')

  const parsed = readJsonFile(configPath, [])
  if (!Array.isArray(parsed)) throw new Error('WorkBuddy 的 models.json 不是数组，已停止写入')

  const keyBaseId = `beichen-${input.keyId ?? 'api'}`
  const baseUrl = normalizeBaseUrl(input.baseUrl)
  const kept = parsed.filter((item) => {
    if (!item || typeof item !== 'object') return true
    const id = String((item as Record<string, unknown>).id || '')
    return id !== keyBaseId && !id.startsWith(`${keyBaseId}-`)
  })
  const entries = input.models.map((model) => ({
    id: `${keyBaseId}-${modelIdSuffix(model)}`,
    name: `${input.siteName || '北辰 API'} · ${model}`,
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
    configPath,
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
  if (!existsSync(configDir)) throw new Error('未检测到 ZCode（缺少 ~/.zcode/v2 目录）')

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

  const desiredProviderId = `beichen-${input.keyId ?? 'api'}`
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
      providerName: `${input.siteName || '北辰 API'}${input.keyName ? ` · ${input.keyName}` : ''}`,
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
    configPath,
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
  const markerStart = '# >>> beichen-api (auto-generated)'
  const markerEnd = '# <<< beichen-api'
  let text = existsSync(configPath) ? readFileSync(configPath, 'utf8') : ''
  text = text.replace(new RegExp(`\\n?${markerStart.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}[\\s\\S]*?${markerEnd.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}\\n?`, 'g'), '\n')

  const baseUrl = normalizeBaseUrl(input.baseUrl)
  const providerId = 'beichen-api'
  const lines = text.split(/\r?\n/)
  const providersIndex = lines.findIndex((line) => /^providers:\s*$/.test(line))

  if (providersIndex >= 0) {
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
      `${itemIndent}  name: ${yamlQuote(input.siteName || '北辰 API')}`,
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
      markerStart,
      'providers:',
      `  - id: ${providerId}`,
      `    name: ${yamlQuote(input.siteName || '北辰 API')}`,
      `    baseURL: ${yamlQuote(baseUrl)}`,
      `    api_key: ${yamlQuote(input.apiKey)}`,
      '    api_mode: openai',
      '    models:',
      ...modelLines,
      markerEnd,
      '',
    ]
    text = `${text.replace(/\s*$/, '')}${text.trim() ? '\n' : ''}${block.join('\n')}`
  }
  writeFileAtomic(configPath, text)
}

function importToDsh(input: AgentImportInput): AgentImportResult {
  const dshHome = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
  const configPath = join(dshHome, 'settings.yaml')
  const dshOnPath = findOnPath('dsh.exe') || findOnPath('dsh.cmd')
  if (!existsSync(dshHome) && !dshOnPath) {
    throw new Error('未检测到 DeepSeek Harness（缺少 ~/.dsh/settings.yaml）')
  }
  mkdirSync(dshHome, { recursive: true })
  upsertDshSettings(configPath, input)

  const exe = firstExisting([
    join(localAppDataDir(), 'Programs', 'DeepSeek Harness', 'DeepSeek Harness.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'DeepSeek Harness', 'DeepSeek Harness.exe'),
  ])
  if (exe) launchDetached(exe)
  else if (dshOnPath) launchDetached('cmd.exe', ['/c', 'start', '', dshOnPath])
  return {
    ok: true,
    target: 'dsh',
    configPath,
    launched: Boolean(exe || dshOnPath),
    message: exe || dshOnPath
      ? `已写入 DeepSeek Harness 的 ${input.models.length} 个模型并启动 DeepSeek Harness`
      : `已写入 DeepSeek Harness 的 ${input.models.length} 个模型，请手动启动 DeepSeek Harness`,
  }
}

async function runImport(input: AgentImportInput): Promise<AgentImportResult> {
  if (input.codexUnavailable && input.target !== 'magpie') {
    throw new Error('Claude 专用分组只支持导入到 Magpie')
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
      throw new Error('不支持的 Agent 目标')
  }
}

function detectTargets() {
  const workBuddyDir = join(homedir(), '.workbuddy')
  const zcodeDir = join(homedir(), '.zcode', 'v2')
  const dshHome = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
  return {
    magpie: {
      available: Boolean(findMagpieExecutable() || findMagpieCli() || existsSync(join(homedir(), '.config', 'magpie'))),
      configPath: join(homedir(), '.config', 'magpie'),
    },
    workbuddy: {
      available: existsSync(workBuddyDir),
      configPath: join(workBuddyDir, 'models.json'),
    },
    dsh: {
      available: existsSync(dshHome) || Boolean(findOnPath('dsh.exe') || findOnPath('dsh.cmd')),
      configPath: join(dshHome, 'settings.yaml'),
    },
    zcode: {
      available: existsSync(zcodeDir),
      configPath: join(zcodeDir, 'provider_config.json'),
    },
  }
}

export function devAgentImport(): Plugin {
  return {
    name: 'dev-agent-import',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/agent-import', async (req, res) => {
        if (!isLoopbackAddress(req.socket.remoteAddress)) {
          sendJson(res, 403, { ok: false, message: 'Agent 导入接口只允许本机访问' })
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
        if (req.headers['x-dev-agent-import'] !== '1') {
          sendJson(res, 403, { ok: false, message: '缺少本地导入校验头' })
          return
        }
        const origin = typeof req.headers.origin === 'string' ? req.headers.origin : ''
        if (origin && !isLocalOrigin(origin)) {
          sendJson(res, 403, { ok: false, message: '不允许的请求来源' })
          return
        }

        try {
          const input = validateInput(await readJsonBody(req))
          const result = await runImport(input)
          sendJson(res, 200, result)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          sendJson(res, 400, { ok: false, message })
        }
      })
    },
  }
}
