import type { Plugin } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  constants,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { delimiter, dirname, join } from 'node:path'
import { homedir } from 'node:os'
import { createHash, randomUUID } from 'node:crypto'
import { AgentImportError, buildDshSettings, validateZCodeConfig } from './agent-import-config'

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
  status: 'saved' | 'handoff'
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
    if (model !== rawModel || !/^[A-Za-z0-9][A-Za-z0-9._:/+@-]*$/.test(model)) {
      throw new AgentImportError('模型名称含有非法字符')
    }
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

function writeFileAtomic(file: string, content: string, options: { backup?: boolean } = {}): void {
  mkdirSync(dirname(file), { recursive: true })
  const tempFile = file + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(tempFile, content, { mode: 0o600, flag: 'wx' })
    const backupFile = file + '.sub2api-bak'
    if (options.backup !== false && existsSync(file) && !existsSync(backupFile)) {
      copyFileSync(file, backupFile, constants.COPYFILE_EXCL)
    }
    renameSync(tempFile, file)
  } finally {
    rmSync(tempFile, { force: true })
  }
}

function writeJsonFile(file: string, value: unknown): void {
  writeFileAtomic(file, `${JSON.stringify(value, null, 2)}\n`)
}

function findOnPath(exeName: string): string | null {
  const pathValue = process.env.PATH || process.env.Path || ''
  const directories = pathValue
    .split(delimiter)
    .map((entry) => entry.trim().replace(/^"(.*)"$/, '$1'))
    .filter(Boolean)
  const hasExtension = /\.[a-z0-9]+$/i.test(exeName)
  const extensions = process.platform === 'win32'
    ? (process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)
    : ['']
  const names = hasExtension ? [exeName] : [exeName, ...extensions.map((extension) => `${exeName}${extension.toLowerCase()}`)]
  for (const directory of directories) {
    for (const name of names) {
      const candidate = join(directory, name)
      try {
        if (existsSync(candidate)) return candidate
      } catch {
        // Ignore invalid or inaccessible PATH entries.
      }
    }
  }
  return null
}

function firstExisting(candidates: string[]): string | null {
  return candidates.find((candidate) => candidate && existsSync(candidate)) || null
}

function localAppDataDir(): string {
  return process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local')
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

function findWorkBuddyExecutable(): string | null {
  if (process.platform !== 'win32') return null
  const localPrograms = join(localAppDataDir(), 'Programs')
  return firstExisting([
    join(localPrograms, 'WorkBuddy', 'WorkBuddy.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'WorkBuddy', 'WorkBuddy.exe'),
    join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'WorkBuddy', 'WorkBuddy.exe'),
  ]) || findExecutableUnderUserProfiles('WorkBuddy', 'WorkBuddy.exe')
}

function findZCodeExecutable(): string | null {
  if (process.platform !== 'win32') return null
  const localPrograms = join(localAppDataDir(), 'Programs')
  return firstExisting([
    join(localPrograms, 'ZCode', 'ZCode.exe'),
    join(process.env.ProgramFiles || 'C:\\Program Files', 'ZCode', 'ZCode.exe'),
    join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'ZCode', 'ZCode.exe'),
  ]) || findExecutableUnderUserProfiles('ZCode', 'ZCode.exe')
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

async function launchDetached(executable: string, args: string[] = []): Promise<boolean> {
  return new Promise(resolve => {
    const child = spawn(executable, args, { detached: true, stdio: 'ignore', windowsHide: false })
    child.once('error', () => resolve(false))
    child.once('spawn', () => { child.unref(); resolve(true) })
  })
}

async function openProtocolLink(link: string): Promise<void> {
  const executable = process.platform === 'win32' ? 'rundll32.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open'
  const args = process.platform === 'win32' ? ['url.dll,FileProtocolHandler', link] : [link]
  const result = await runCommand(executable, args, 10000)
  if (result.code !== 0) throw new AgentImportError('无法打开 Agent 导入窗口，请确认已安装客户端并注册导入协议')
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

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let cursor = 0
  const runners = Array.from({ length: Math.min(Math.max(1, limit), items.length) }, async () => {
    while (true) {
      const index = cursor
      cursor += 1
      if (index >= items.length) return
      results[index] = await worker(items[index])
    }
  })
  await Promise.all(runners)
  return results
}

function magpieProviderId(input: AgentImportInput): string {
  return `beichen-${input.keyId ?? 'api'}`
}

function buildMagpieImportLink(input: AgentImportInput): string {
  const base = normalizeBaseUrl(input.baseUrl)
  const root = stripV1(base)
  const platform = (input.platform || '').toLowerCase()
  const params = new URLSearchParams()
  params.set('id', magpieProviderId(input))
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

/** Magpie 的导入链接只带模型列表；能力需在导入成功后通过 CLI 逐模型写入。 */
async function applyMagpieModelSpecs(cli: string, providerId: string, models: string[]): Promise<number> {
  const outcomes = await mapWithConcurrency(models, 4, async (model) => {
    const caps = deriveModelCapabilities(model)
    if (!hasDerivedCapabilities(caps)) return false
    const args = ['model', 'spec', `${providerId}/${model}`]
    if (caps.vision !== undefined) args.push('--vision', caps.vision ? 'on' : 'off')
    if (caps.reasoning === true && caps.efforts?.length) {
      args.push('--reasoning', caps.efforts.join(','))
    } else if (caps.reasoning === false) {
      args.push('--reasoning', 'off')
    }
    const result = await runCommand(cli, args, 8000)
    return result.code === 0
  })
  return outcomes.filter(Boolean).length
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
      const applied = await applyMagpieModelSpecs(cli, magpieProviderId(input), input.models)
      const launched = app ? await launchDetached(app) : false
      return {
        ok: true,
        target: 'magpie',
        launched,
        status: 'saved',
        message: applied > 0
          ? `已写入 Magpie 供应商配置并补全 ${applied} 个模型的能力`
          : '已写入 Magpie 供应商配置',
      }
    }
  }

  await openProtocolLink(link)
  return {
    ok: true,
    target: 'magpie',
    launched: true,
    status: 'handoff',
    message: '已打开 Magpie 的导入确认窗口',
  }
}

function legacyWorkBuddyModelId(keyBaseId: string, model: string): string {
  const readable = model.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').slice(0, 45)
  const hash = createHash('sha256').update(model).digest('hex').slice(0, 12)
  return `${keyBaseId}-${readable}-${hash}`
}

type ReasoningEffort = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'

interface ModelCapabilities {
  vision?: boolean
  reasoning?: boolean
  onlyReasoning?: boolean
  efforts?: ReasoningEffort[]
  defaultEffort?: ReasoningEffort
  canDisableThinking?: boolean
}

function normalizeCapabilityModelId(model: string): string {
  return model
    .trim()
    .toLowerCase()
    .replace(/^(?:\[[^\]]*]\s*)+/, '')
    .replace(/^[a-z0-9._-]+\//, '')
    .replace(/:free$/, '')
}

function versionPair(match: RegExpMatchArray | null): [number, number] {
  if (!match) return [0, 0]
  return [Number.parseInt(match[1] || '0', 10), Number.parseInt(match[2] || '0', 10)]
}

/**
 * 按模型族保守推导能力。无法确认的字段保持 undefined，避免把不支持的能力写进 Agent 配置。
 * 这里只描述模型本身，不依赖账户、分组或价格数据。
 */
function deriveModelCapabilities(model: string): ModelCapabilities {
  const id = normalizeCapabilityModelId(model)
  if (!id) return {}

  if (/^(gpt-|chatgpt-|o[1-9]|codex)/.test(id)) {
    const caps: ModelCapabilities = {}
    const vision = /^gpt-4o/.test(id)
      || /^gpt-4\.1/.test(id)
      || /^gpt-4\.5/.test(id)
      || /^gpt-5/.test(id)
      || /^gpt-6/.test(id)
      || /^gpt-4-turbo/.test(id)
      || /^gpt-4-vision/.test(id)
      || /^o3(?!-mini)/.test(id)
      || /^o4/.test(id)
    if (vision) caps.vision = true
    else if (/^gpt-3\.5|^gpt-4(?:$|-0)/.test(id)) caps.vision = false

    if (/^o[1-9]/.test(id)) {
      caps.reasoning = true
      caps.onlyReasoning = true
      caps.efforts = ['low', 'medium', 'high']
      caps.defaultEffort = 'medium'
      caps.canDisableThinking = false
    } else if (/^gpt-5|^gpt-6/.test(id) && !/-chat(?:-|$)/.test(id)) {
      caps.reasoning = true
      caps.efforts = ['minimal', 'low', 'medium', 'high']
      caps.defaultEffort = 'medium'
      caps.canDisableThinking = true
    } else if (/^gpt-4/.test(id)) {
      caps.reasoning = false
    }
    return caps
  }

  if (id.startsWith('claude')) {
    const named = id.match(/claude-(?:opus|sonnet|haiku)-(\d+)(?:[.-](\d+))?/)
    const generic = id.match(/claude-(\d+)(?:[.-](\d+))?/)
    const [major, minor] = versionPair(named || generic)
    const caps: ModelCapabilities = {}
    if (major > 0) caps.vision = major >= 3
    if (major >= 4 || (major === 3 && minor >= 7)) {
      caps.reasoning = true
      caps.efforts = ['low', 'medium', 'high']
      caps.defaultEffort = 'medium'
      caps.canDisableThinking = true
    } else if (major > 0) {
      caps.reasoning = false
    }
    return caps
  }

  if (id.includes('gemini')) {
    const caps: ModelCapabilities = {}
    const [major, minor] = versionPair(id.match(/gemini-(\d+)(?:[.-](\d+))?/))
    if (/embedding|imagen/.test(id)) {
      caps.vision = false
      caps.reasoning = false
      return caps
    }
    if (major >= 2 || (major === 1 && minor >= 5) || /vision/.test(id)) caps.vision = true
    const thinking = /thinking/.test(id) || major >= 3 || (major === 2 && minor >= 5)
    if (thinking && !/-image(?:-|$)/.test(id)) {
      caps.reasoning = true
      caps.efforts = ['minimal', 'low', 'medium', 'high']
      caps.defaultEffort = 'medium'
      caps.canDisableThinking = true
    } else if (major > 0) {
      caps.reasoning = false
    }
    return caps
  }

  if (id.startsWith('grok')) {
    const caps: ModelCapabilities = {}
    if (/^grok-(?:2-vision|3|4|5)/.test(id) || /^grok-\d+(?:\.\d+)?-vision/.test(id)) caps.vision = true
    if (/^grok-(?:3|4|5)/.test(id)) {
      caps.reasoning = true
      caps.efforts = ['low', 'high']
      caps.defaultEffort = 'high'
      caps.canDisableThinking = true
    }
    return caps
  }

  if (id.includes('deepseek')) {
    const caps: ModelCapabilities = {}
    if (/deepseek-(?:vl|ocr|vision)/.test(id)) caps.vision = true
    if (/deepseek-(?:r1|reasoner)|deepseek-v3\.[12]|deepseek-v[4-9]/.test(id)) {
      caps.reasoning = true
      caps.efforts = ['low', 'medium', 'high']
      caps.defaultEffort = 'medium'
      caps.canDisableThinking = true
    } else if (/deepseek-v[1-3](?:\.\d+)?-/.test(id) || /deepseek-chat/.test(id)) {
      caps.reasoning = false
    }
    return caps
  }

  if (/(?:^|[-_/])glm/.test(id) || id.startsWith('zhipu')) {
    const caps: ModelCapabilities = {}
    if (/glm-[\d.]+v(?:$|-)|glm-.*vision|glm-4v|glm-4\.5v/.test(id)) caps.vision = true
    if (/glm-(?:4\.5|4\.6|5|6)/.test(id)) {
      caps.reasoning = true
      caps.efforts = ['low', 'high', 'max']
      caps.defaultEffort = 'high'
      caps.canDisableThinking = true
    }
    return caps
  }

  if (id.includes('kimi') || id.includes('moonshot')) {
    const caps: ModelCapabilities = {}
    if (/kimi-(?:k2\.5|k3)|kimi-.*vl|moonshot.*vision/.test(id)) caps.vision = true
    if (/kimi-(?:k2\.5|k3)|kimi-k2-thinking/.test(id)) {
      caps.reasoning = true
      caps.efforts = ['low', 'high', 'max']
      caps.defaultEffort = 'high'
      caps.canDisableThinking = true
    } else if (/kimi-k2/.test(id)) {
      caps.reasoning = false
    }
    return caps
  }

  if (id.includes('minimax')) {
    const caps: ModelCapabilities = {}
    if (/minimax-vl/.test(id)) caps.vision = true
    if (/minimax-m[2-9]/.test(id)) {
      caps.reasoning = true
      caps.efforts = ['low', 'medium', 'high']
      caps.defaultEffort = 'medium'
      caps.canDisableThinking = true
    }
    return caps
  }

  if (id.includes('qwen') || id.startsWith('qwq')) {
    const caps: ModelCapabilities = {}
    if (/qwen.*(?:vl|omni)|qwen3\.5/.test(id)) caps.vision = true
    if (/^qwq|qwen3/.test(id)) {
      caps.reasoning = true
      caps.efforts = ['low', 'medium', 'high']
      caps.defaultEffort = 'medium'
      caps.canDisableThinking = true
    }
    return caps
  }

  if (id.includes('mistral') || id.includes('pixtral') || id.includes('magistral')) {
    const caps: ModelCapabilities = {}
    if (/pixtral|mistral-(?:small|medium|large)-3/.test(id)) caps.vision = true
    if (/magistral|mistral-small-3\.[12]/.test(id)) {
      caps.reasoning = true
      caps.efforts = ['low', 'medium', 'high']
      caps.defaultEffort = 'medium'
      caps.canDisableThinking = true
    }
    return caps
  }

  if (id.includes('llama')) {
    const caps: ModelCapabilities = {}
    if (/llama-4|llama-3\.2.*vision/.test(id)) caps.vision = true
    return caps
  }

  return {}
}

function hasDerivedCapabilities(caps: ModelCapabilities): boolean {
  return caps.vision !== undefined || caps.reasoning !== undefined
}

function buildWorkBuddyEntry(
  input: AgentImportInput,
  model: string,
  baseUrl: string,
): Record<string, unknown> {
  const caps = deriveModelCapabilities(model)
  const entry: Record<string, unknown> = {
    id: model,
    name: model,
    vendor: 'Custom',
    url: baseUrl,
    apiKey: input.apiKey,
    supportsToolCall: true,
    useCustomProtocol: false,
  }
  if (caps.vision !== undefined) entry.supportsImages = caps.vision
  if (caps.reasoning !== undefined) {
    entry.supportsReasoning = caps.reasoning
    if (caps.onlyReasoning) entry.onlyReasoning = true
    if (caps.reasoning) {
      const reasoning: Record<string, unknown> = {}
      if (caps.efforts?.length) reasoning.supportedEfforts = caps.efforts
      if (caps.defaultEffort) reasoning.defaultEffort = caps.defaultEffort
      if (caps.canDisableThinking !== undefined) reasoning.canDisableThinking = caps.canDisableThinking
      if (Object.keys(reasoning).length > 0) entry.reasoning = reasoning
    }
  }
  return entry
}

async function importToWorkBuddy(input: AgentImportInput): Promise<AgentImportResult> {
  const configDir = join(homedir(), '.workbuddy')
  const configPath = join(configDir, 'models.json')
  if (!existsSync(configDir)) throw new AgentImportError('未检测到 WorkBuddy（缺少 ~/.workbuddy 目录）')

  const parsed = readJsonFile(configPath, [])
  if (!Array.isArray(parsed)) throw new AgentImportError('WorkBuddy 的 models.json 不是数组，已停止写入')

  const keyBaseId = magpieProviderId(input)
  const baseUrl = normalizeBaseUrl(input.baseUrl)
  const selected = new Set(input.models)
  const kept = parsed.filter((item) => {
    const { id, name, vendor, url, apiKey } = ensureObject(item)
    if (typeof id !== 'string') return true
    const sameEndpoint = vendor === 'Custom' && url === baseUrl

    // 旧版同时写入「站点 · 模型」与带哈希的 ID，据此识别要迁移的记录。
    const sameLegacySource = sameEndpoint && (input.keyId !== undefined || apiKey === input.apiKey)
    if (sameLegacySource && id.startsWith(`${keyBaseId}-`) && typeof name === 'string') {
      const separator = name.lastIndexOf(' · ')
      if (separator >= 0) {
        const originalModel = name.slice(separator + 3)
        if (selected.has(originalModel) && id === legacyWorkBuddyModelId(keyBaseId, originalModel)) return false
      }
    }

    if (!selected.has(id)) return true
    if (!sameEndpoint || apiKey !== input.apiKey) {
      throw new AgentImportError(`WorkBuddy 中已有其他配置使用模型 ID「${id}」，请先在 WorkBuddy 中处理同名模型后再导入`)
    }
    return false
  })
  const entries = input.models.map((model) => buildWorkBuddyEntry(input, model, baseUrl))
  kept.push(...entries)

  writeJsonFile(configPath, kept)
  const exe = findWorkBuddyExecutable()
  const launched = exe ? await launchDetached(exe) : false
  const capabilityCount = input.models.filter((model) => hasDerivedCapabilities(deriveModelCapabilities(model))).length
  return {
    ok: true,
    target: 'workbuddy',
    configPath,
    launched,
    status: 'saved',
    message: launched
      ? `已写入 WorkBuddy 的 ${entries.length} 个模型并补全 ${capabilityCount} 个模型的能力，并发起 WorkBuddy 启动`
      : `已写入 WorkBuddy 的 ${entries.length} 个模型并补全 ${capabilityCount} 个模型的能力，请手动启动或重启 WorkBuddy`,
  }
}

function ensureObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function ensureArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

/** ZCode 的能力字段挂在模型规则的 config.properties / config.optionSpecs 下，需保留已有配置。 */
function applyZCodeCapabilities(record: Record<string, unknown>, caps: ModelCapabilities): void {
  const config = ensureObject(record.config)
  record.config = config

  if (caps.vision !== undefined) {
    const properties = ensureObject(config.properties)
    const inputFormat = ensureObject(properties.inputFormat)
    const outputFormat = ensureObject(properties.outputFormat)
    properties.inputFormat = {
      ...inputFormat,
      supportsText: inputFormat.supportsText ?? true,
      supportsImage: caps.vision,
    }
    properties.outputFormat = {
      ...outputFormat,
      supportsText: outputFormat.supportsText ?? true,
    }
    if (properties.supportsToolCall === undefined) properties.supportsToolCall = true
    config.properties = properties
  }

  if (caps.reasoning === true && caps.efforts?.length) {
    const optionSpecs = ensureObject(config.optionSpecs)
    const reasoningLevel = ensureObject(optionSpecs.reasoningLevel)
    // ZCode 的推理档位以 disabled/low/medium/high/max 为主；minimal 归一为 low，避免写入无法识别的档位。
    const efforts = caps.efforts.filter((effort) => effort !== 'minimal')
    const levels = efforts.length > 0 ? efforts : ['low']
    reasoningLevel.values = caps.canDisableThinking === false
      ? levels
      : ['disabled', ...levels]
    optionSpecs.reasoningLevel = reasoningLevel
    config.optionSpecs = optionSpecs
  } else if (caps.reasoning === false) {
    const optionSpecs = ensureObject(config.optionSpecs)
    const reasoningLevel = ensureObject(optionSpecs.reasoningLevel)
    reasoningLevel.values = ['disabled']
    optionSpecs.reasoningLevel = reasoningLevel
    config.optionSpecs = optionSpecs
  }
}

async function importToZCode(input: AgentImportInput): Promise<AgentImportResult> {
  const configDir = join(homedir(), '.zcode', 'v2')
  const configPath = join(configDir, 'provider_config.json')
  if (!existsSync(configDir)) throw new AgentImportError('未检测到 ZCode（缺少 ~/.zcode/v2 目录）')

  const raw = readJsonFile(configPath, { schemaVersion: 1, config: {} })
  const root = validateZCodeConfig(raw)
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

  const desiredProviderId = magpieProviderId(input)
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
    let rule = providerModelRules.find((item) => {
      const record = ensureObject(item)
      return record.modelId === model && record.providerId === providerId
    })
    if (!rule) {
      rule = {
        modelId: model,
        config: { enabled: true },
        providerId,
      }
      providerModelRules.push(rule)
    }
    const record = ensureObject(rule)
    const config = ensureObject(record.config)
    record.config = config
    config.enabled = config.enabled ?? true
    applyZCodeCapabilities(record, deriveModelCapabilities(model))
  }

  writeJsonFile(configPath, root)
  const exe = findZCodeExecutable()
  const launched = exe ? await launchDetached(exe) : false
  const capabilityCount = input.models.filter((model) => hasDerivedCapabilities(deriveModelCapabilities(model))).length
  return {
    ok: true,
    target: 'zcode',
    configPath,
    launched,
    status: 'saved',
    message: launched
      ? `已写入 ZCode 的 ${input.models.length} 个模型并补全 ${capabilityCount} 个模型的能力，并发起 ZCode 启动`
      : `已写入 ZCode 的 ${input.models.length} 个模型并补全 ${capabilityCount} 个模型的能力，请手动启动或重启 ZCode`,
  }
}

/** 写入 DeepSeek Harness 的供应商路由名。 */
const DSH_PROVIDER_ID = 'beichen-api'
/** 新版 pi-ai 供应商引用的凭据名。 */
const DSH_CREDENTIAL_REF = 'BEICHEN_API_KEY'

interface DshDetection {
  home: string
  cordis: boolean
  profile: string | null
  configPath: string
  version?: string
  executable: string | null
  cli: string | null
}

interface YamlLineSpan {
  start: number
  end: number
}

function readTextIfExists(file: string): string {
  try {
    return existsSync(file) ? readFileSync(file, 'utf8').replace(/^\uFEFF/, '') : ''
  } catch {
    return ''
  }
}

function readDshVersion(installDir: string): string | undefined {
  const version = readTextIfExists(join(installDir, 'version')).trim()
  return version || undefined
}

function isModernDshVersion(version: string | undefined): boolean {
  const major = Number.parseInt((version || '').split('.')[0] || '', 10)
  return Number.isFinite(major) && major >= 44
}

function fixedDriveRoots(): string[] {
  if (process.platform !== 'win32') return []
  const roots: string[] = []
  for (let code = 65; code <= 90; code += 1) {
    const root = `${String.fromCharCode(code)}:\\`
    try {
      if (existsSync(root)) roots.push(root)
    } catch {
      // Ignore drives that cannot be probed.
    }
  }
  return roots
}

function dshExecutableFromCli(cliPath: string): string | null {
  // <install>\resources\runtime\cli\bin\dsh.cmd -> <install>\DeepSeek Harness.exe
  const installDir = dirname(dirname(dirname(dirname(dirname(cliPath)))))
  const executable = join(installDir, 'DeepSeek Harness.exe')
  return existsSync(executable) ? executable : null
}

function childDirectories(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
  } catch {
    return []
  }
}

/** 收集一个安装根目录及其带版本号子目录中的主程序，兼容 44.7.0 这类按版本分层的安装布局。 */
function addDshTree(candidates: string[], base: string): void {
  candidates.push(join(base, 'DeepSeek Harness.exe'))
  for (const child of childDirectories(base)) {
    if (!/^(?:\d|app(?:lication)?s?[-_. ]?\d|v\d)/i.test(child)) continue
    candidates.push(join(base, child, 'DeepSeek Harness.exe'))
  }
}

function dshVersionScore(executable: string): number[] {
  const version = readDshVersion(dirname(executable))
  if (!version) return [0, 0, 0]
  return version.split(/[.+-]/).slice(0, 3).map((part) => Number.parseInt(part, 10) || 0)
}

function compareDshVersions(left: string, right: string): number {
  const leftScore = dshVersionScore(left)
  const rightScore = dshVersionScore(right)
  for (let index = 0; index < 3; index += 1) {
    const delta = (leftScore[index] || 0) - (rightScore[index] || 0)
    if (delta !== 0) return delta
  }
  return right.length - left.length
}

/** 多个版本共存时优先使用显式 DSH_INSTALL_DIR，否则选版本号最高的安装。 */
function pickDshExecutable(candidates: string[]): string | null {
  const existing = [...new Set(candidates.filter((candidate) => candidate && existsSync(candidate)))]
  if (existing.length === 0) return null
  const explicitDir = process.env.DSH_INSTALL_DIR?.trim()
  if (explicitDir) {
    const explicit = join(explicitDir, 'DeepSeek Harness.exe')
    if (existing.includes(explicit)) return explicit
  }
  return existing.sort(compareDshVersions)[existing.length - 1]
}

/** 在多个盘符与常见安装位置查找 DeepSeek Harness 主程序，避免绑定单一安装路径。 */
function findDshExecutable(): string | null {
  const localPrograms = join(localAppDataDir(), 'Programs')
  const commonCandidates: string[] = []
  const installDirHint = process.env.DSH_INSTALL_DIR?.trim()
  if (installDirHint) addDshTree(commonCandidates, installDirHint)
  addDshTree(commonCandidates, join(localPrograms, 'DeepSeek Harness'))
  addDshTree(commonCandidates, join(localPrograms, 'DeepSeekHarness'))
  addDshTree(commonCandidates, join(process.env.ProgramFiles || 'C:\\Program Files', 'DeepSeek Harness'))
  addDshTree(commonCandidates, join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'DeepSeek Harness'))
  const common = pickDshExecutable(commonCandidates)
  if (common) return common

  if (process.platform === 'win32') {
    const driveCandidates: string[] = []
    for (const root of fixedDriveRoots()) {
      addDshTree(driveCandidates, join(root, 'DeepSeekHarness'))
      addDshTree(driveCandidates, join(root, 'DeepSeek Harness'))
      addDshTree(driveCandidates, join(root, 'Program Files', 'DeepSeek Harness'))
      addDshTree(driveCandidates, join(root, 'Program Files (x86)', 'DeepSeek Harness'))
      addDshTree(driveCandidates, join(root, 'Apps', 'DeepSeek Harness'))
      addDshTree(driveCandidates, join(root, 'Apps', 'DeepSeekHarness'))
      addDshTree(driveCandidates, join(root, 'Programs', 'DeepSeek Harness'))
      addDshTree(driveCandidates, join(root, 'Programs', 'DeepSeekHarness'))
    }
    const direct = pickDshExecutable(driveCandidates)
    if (direct) return direct
  }

  const underProfiles = findExecutableUnderUserProfiles('DeepSeek Harness', 'DeepSeek Harness.exe')
    || findExecutableUnderUserProfiles('DeepSeekHarness', 'DeepSeek Harness.exe')
  if (underProfiles) return underProfiles

  const onPath = findOnPath('DeepSeek Harness.exe')
    || findOnPath('DeepSeekHarness.exe')
    || findOnPath('dsh.exe')
  if (onPath) return onPath

  const cliOnPath = findOnPath('dsh.cmd')
  return cliOnPath ? dshExecutableFromCli(cliOnPath) : null
}

function pickDshProfile(home: string): string | null {
  const profilesDir = join(home, 'profiles')
  if (!existsSync(profilesDir)) return null
  try {
    const names = readdirSync(profilesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
    if (names.includes('desktop')) return 'desktop'
    if (names.length === 1) return names[0]
    if (names.includes('web')) return 'web'
    return names.sort()[0] || null
  } catch {
    return null
  }
}

/** 识别 DeepSeek Harness 的配置代际：Cordis（44+ profile）或旧版 settings.yaml。 */
export function detectDsh(): DshDetection {
  const home = process.env.DSH_HOME?.trim() || join(homedir(), '.dsh')
  const executable = findDshExecutable()
  const version = executable ? readDshVersion(dirname(executable)) : undefined
  const cliCandidates = [
    executable ? join(dirname(executable), 'resources', 'runtime', 'cli', 'bin', 'dsh.cmd') : '',
    findOnPath('dsh.cmd') || '',
  ]
  const cli = firstExisting(cliCandidates)
  const cordis = existsSync(join(home, 'profiles'))
    || existsSync(join(home, 'settings.yaml.imported'))
    || isModernDshVersion(version)
  const profile = cordis ? pickDshProfile(home) : null
  const configPath = cordis
    ? (profile ? join(home, 'profiles', profile, 'cordis.patch.yml') : join(home, 'profiles'))
    : join(home, 'settings.yaml')
  return { home, cordis, profile, configPath, version, executable, cli }
}

function isDshRunning(): boolean {
  try {
    const output = execFileSync('tasklist.exe', ['/FI', 'IMAGENAME eq DeepSeek Harness.exe', '/NH'], {
      encoding: 'utf8',
      timeout: 2500,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    return /DeepSeek Harness\.exe/i.test(output)
  } catch {
    return false
  }
}

async function launchDsh(dsh: DshDetection): Promise<boolean> {
  if (dsh.profile === 'desktop' && dsh.executable) {
    return launchDetached(dsh.executable)
  }
  if (dsh.cli) {
    return launchDetached('cmd.exe', ['/c', 'start', '', dsh.cli, '--profile', dsh.profile || 'web'])
  }
  if (dsh.executable) {
    return launchDetached(dsh.executable)
  }
  return false
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function leadingIndent(line: string): number {
  return (line.match(/^ */) || [''])[0].length
}

function isBlankOrComment(line: string): boolean {
  const trimmed = line.trim()
  return trimmed === '' || trimmed.startsWith('#')
}

function normalizeEmptyMapping(lines: string[], span: YamlLineSpan, key: string): void {
  const pattern = new RegExp(`^(\\s*)${escapeRegExp(key)}:\\s*\\{\\s*\\}\\s*(?:#.*)?$`)
  const match = lines[span.start]?.match(pattern)
  if (match) lines[span.start] = `${match[1]}${key}:`
}

/** 在父级区块内按键名查找子区块，遇到同级或更高层级键时结束。 */
function findYamlChildBlock(lines: string[], parent: YamlLineSpan, key: string): YamlLineSpan | null {
  let parentIndent = -1
  for (let index = parent.start; index < parent.end; index += 1) {
    if (isBlankOrComment(lines[index])) continue
    parentIndent = leadingIndent(lines[index])
    break
  }
  if (parentIndent < 0) return null

  const pattern = new RegExp(`^\\s*${escapeRegExp(key)}:\\s*(?:\\{\\s*\\})?\\s*(?:#.*)?$`)
  let start = -1
  for (let index = parent.start + 1; index < parent.end; index += 1) {
    if (isBlankOrComment(lines[index])) continue
    if (leadingIndent(lines[index]) <= parentIndent) break
    if (pattern.test(lines[index])) {
      start = index
      break
    }
  }
  if (start < 0) return null

  const keyIndent = leadingIndent(lines[start])
  let end = parent.end
  for (let index = start + 1; index < parent.end; index += 1) {
    if (isBlankOrComment(lines[index])) continue
    if (leadingIndent(lines[index]) <= keyIndent) {
      end = index
      break
    }
  }
  return { start, end }
}

function findDshPatchEntry(lines: string[]): YamlLineSpan | null {
  const pattern = /^-\s+id:\s*['"]?llm-pi-ai['"]?\s*(?:#.*)?$/
  const start = lines.findIndex((line) => pattern.test(line))
  if (start < 0) return null
  let end = lines.length
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^-\s/.test(lines[index])) {
      end = index
      break
    }
  }
  return { start, end }
}

function buildDshProviderLines(indent: number, input: AgentImportInput): string[] {
  const pad = ' '.repeat(indent)
  const child = ' '.repeat(indent + 2)
  const item = ' '.repeat(indent + 4)
  const itemChild = ' '.repeat(indent + 6)
  return [
    `${pad}${DSH_PROVIDER_ID}:`,
    `${child}displayName: ${yamlQuote(input.siteName || 'Sub2API')}`,
    `${child}api: openai-completions`,
    `${child}baseURL: ${yamlQuote(normalizeBaseUrl(input.baseUrl))}`,
    `${child}apiKeyEnv: ${DSH_CREDENTIAL_REF}`,
    `${child}models:`,
    ...input.models.flatMap((model) => {
      const caps = deriveModelCapabilities(model)
      const lines = [
        `${item}- id: ${yamlQuote(model)}`,
        `${itemChild}name: ${yamlQuote(model)}`,
      ]
      if (caps.vision === true) lines.push(`${itemChild}input: [text, image]`)
      if (caps.reasoning === true && caps.efforts?.length) {
        lines.push(`${itemChild}reasoningEfforts:`)
        if (caps.canDisableThinking !== false) lines.push(`${itemChild}  "off":`)
        for (const effort of caps.efforts) {
          lines.push(`${itemChild}  ${effort}: ${effort}`)
        }
      } else if (caps.reasoning === false) {
        lines.push(`${itemChild}reasoningEfforts: false`)
      }
      return lines
    }),
  ]
}

/** 合并 44+ 的 cordis.patch.yml：只改 providers.beichen-api，保留其他插件与其他供应商。 */
export function upsertDshCordisPatch(configPath: string, input: AgentImportInput): void {
  const lines = readTextIfExists(configPath).split(/\r?\n/)
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()

  const entry = findDshPatchEntry(lines)
  if (!entry) {
    if (lines.length > 0 && lines[lines.length - 1].trim() !== '') lines.push('')
    lines.push(
      '- id: llm-pi-ai',
      "  name: '@deepseek-ai/dsh-llm-pi-ai'",
      '  config:',
      '    providers:',
      ...buildDshProviderLines(6, input),
    )
  } else {
    const configBlock = findYamlChildBlock(lines, entry, 'config')
    if (!configBlock) {
      lines.splice(entry.start + 1, 0, '  config:', '    providers:', ...buildDshProviderLines(6, input))
    } else {
      normalizeEmptyMapping(lines, configBlock, 'config')
      const providersBlock = findYamlChildBlock(lines, configBlock, 'providers')
      if (!providersBlock) {
        lines.splice(configBlock.start + 1, 0, '    providers:', ...buildDshProviderLines(6, input))
      } else {
        normalizeEmptyMapping(lines, providersBlock, 'providers')
        const routeBlock = findYamlChildBlock(lines, providersBlock, DSH_PROVIDER_ID)
        const routeIndent = leadingIndent(lines[providersBlock.start]) + 2
        const routeLines = buildDshProviderLines(routeIndent, input)
        if (routeBlock) {
          lines.splice(routeBlock.start, routeBlock.end - routeBlock.start, ...routeLines)
        } else {
          lines.splice(providersBlock.end, 0, ...routeLines)
        }
      }
    }
  }
  writeFileAtomic(configPath, `${lines.join('\n')}\n`)
}

/** 合并 44+ 的 .credentials.yaml（version 1）：只更新 refs.<ref>，保留其他引用与 records。 */
export function upsertDshCredential(configPath: string, ref: string, secret: string): void {
  let lines = readTextIfExists(configPath).split(/\r?\n/)
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()

  let versionIndex = lines.findIndex((line) => /^version:\s*\S+/.test(line))
  if (versionIndex >= 0) {
    const raw = (lines[versionIndex].match(/^version:\s*(.*)$/) || [])[1]?.trim().replace(/^['"]|['"]$/g, '')
    if (raw !== '1') throw new AgentImportError('DeepSeek Harness 凭据文件版本不受支持')
  } else if (lines.some((line) => /^refs:\s*(?:\{\s*\})?\s*(?:#.*)?$/.test(line))) {
    lines = ['version: 1', ...lines]
    versionIndex = 0
  } else if (lines.some((line) => !isBlankOrComment(line))) {
    // Pre-release flat layout: DSH migrates it by nesting every entry under refs.
    lines = ['version: 1', 'refs:', ...lines.map((line) => (line.length === 0 ? line : `  ${line}`))]
    versionIndex = 0
  } else {
    lines = ['version: 1', 'refs:']
    versionIndex = 0
  }

  const refsIndex = lines.findIndex((line) => /^refs:\s*(?:\{\s*\})?\s*(?:#.*)?$/.test(line))
  if (refsIndex < 0) {
    lines.splice(versionIndex + 1, 0, 'refs:')
  } else if (/^refs:\s*\{\s*\}\s*(?:#.*)?$/.test(lines[refsIndex])) {
    lines[refsIndex] = 'refs:'
  }
  const refsStart = lines.findIndex((line) => /^refs:\s*(?:\{\s*\})?\s*(?:#.*)?$/.test(line))

  let refsEnd = lines.length
  for (let index = refsStart + 1; index < lines.length; index += 1) {
    if (!isBlankOrComment(lines[index]) && leadingIndent(lines[index]) === 0) {
      refsEnd = index
      break
    }
  }

  const entryPattern = new RegExp(`^\\s+['"]?${escapeRegExp(ref)}['"]?\\s*:`)
  const entryIndex = lines.findIndex((line, index) => index > refsStart && index < refsEnd && entryPattern.test(line))
  const entryLine = `  ${ref}: ${yamlQuote(secret)}`
  if (entryIndex >= 0) {
    lines[entryIndex] = entryLine
    while (entryIndex + 1 < lines.length) {
      const next = lines[entryIndex + 1]
      if (isBlankOrComment(next)) break
      if (leadingIndent(next) <= 2) break
      lines.splice(entryIndex + 1, 1)
    }
  } else {
    lines.splice(refsEnd, 0, entryLine)
  }

  writeFileAtomic(configPath, `${lines.join('\n')}\n`, { backup: false })
}

function yamlQuote(value: string): string {
  return JSON.stringify(value)
}

function upsertDshSettings(configPath: string, input: AgentImportInput): void {
  const original = readTextIfExists(configPath)
  const text = buildDshSettings(original, DSH_PROVIDER_ID, { ...input, baseUrl: normalizeBaseUrl(input.baseUrl) })
  writeFileAtomic(configPath, text)
}

async function importToDsh(input: AgentImportInput): Promise<AgentImportResult> {
  const dsh = detectDsh()
  const installed = Boolean(dsh.executable || dsh.cli || existsSync(dsh.home))
  if (!installed) throw new AgentImportError('未检测到 DeepSeek Harness（未找到 ~/.dsh 或安装目录）')
  if (!existsSync(dsh.home)) throw new AgentImportError(`未找到 DeepSeek Harness 配置目录：${dsh.home}`)

  let configPath: string
  if (dsh.cordis) {
    if (!dsh.profile) {
      throw new AgentImportError('检测到新版 DeepSeek Harness，但 profile 尚未初始化；请先启动一次 DeepSeek Harness 后重试')
    }
    configPath = join(dsh.home, 'profiles', dsh.profile, 'cordis.patch.yml')
    upsertDshCordisPatch(configPath, input)
    upsertDshCredential(join(dsh.home, '.credentials.yaml'), DSH_CREDENTIAL_REF, input.apiKey)
  } else {
    configPath = join(dsh.home, 'settings.yaml')
    upsertDshSettings(configPath, input)
  }

  const running = isDshRunning()
  const launched = running ? false : await launchDsh(dsh)
  const versionLabel = dsh.version ? ` ${dsh.version}` : ''
  const capabilityCount = dsh.cordis
    ? input.models.filter((model) => hasDerivedCapabilities(deriveModelCapabilities(model))).length
    : 0
  const capabilityLabel = dsh.cordis ? `并补全 ${capabilityCount} 个模型的能力` : ''
  return {
    ok: true,
    target: 'dsh',
    configPath,
    launched,
    status: 'saved',
    message: running
      ? `已写入 DeepSeek Harness${versionLabel} 的 ${input.models.length} 个模型${capabilityLabel}，请重启 DeepSeek Harness 生效`
      : launched
        ? `已写入 DeepSeek Harness${versionLabel} 的 ${input.models.length} 个模型${capabilityLabel}并启动 DeepSeek Harness`
        : `已写入 DeepSeek Harness${versionLabel} 的 ${input.models.length} 个模型${capabilityLabel}，请手动启动 DeepSeek Harness`,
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
  const dsh = detectDsh()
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
      available: Boolean(dsh.executable || dsh.cli || existsSync(dsh.home)),
      configPath: dsh.configPath,
      version: dsh.version,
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
