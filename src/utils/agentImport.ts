import type { GroupPlatform } from '@/types'

export type AgentImportTarget = 'magpie' | 'workbuddy' | 'dsh' | 'zcode'

export interface AgentImportInput {
  target: AgentImportTarget
  apiKey: string
  baseUrl: string
  models: string[]
  platform?: GroupPlatform | null
  siteName?: string
  keyId?: number
  keyName?: string
  codexUnavailable?: boolean
}

export interface AgentImportResult {
  ok: boolean
  target: AgentImportTarget
  configPath?: string
  launched?: boolean
  message?: string
}

export interface AgentTargetAvailability {
  available: boolean
  configPath?: string
}

export interface AgentImportTargets {
  magpie: AgentTargetAvailability
  workbuddy: AgentTargetAvailability
  dsh: AgentTargetAvailability
  zcode: AgentTargetAvailability
}

const DEFAULT_MODEL_BY_PLATFORM: Partial<Record<GroupPlatform, string>> = {
  openai: 'gpt-6.2-sol',
  anthropic: 'claude-opus-5-5',
  gemini: 'gemini-4-carbon',
  antigravity: 'gemini-4-carbon',
  grok: 'grok-4.5',
  deepseek: 'deepseek-v4-flash',
  zhipu: 'glm-5.3-flash',
  kimi: 'kimi-k2',
  minimax: 'MiniMax-M3',
  composite: 'gpt-6.2-sol',
}

/** 按分组平台推荐一个默认模型；用户可在导入弹窗中修改。 */
export function resolveAgentImportModel(
  platform?: GroupPlatform | null,
  preferred?: string | null,
): string {
  const preferredModel = typeof preferred === 'string' ? preferred.trim() : ''
  if (preferredModel) return preferredModel
  return (platform && DEFAULT_MODEL_BY_PLATFORM[platform]) || 'gpt-6.2-sol'
}

/**
 * 读取当前 API Key 实际可用的模型列表。
 * 本地开发页通过 Vite 的 /v1 代理请求线上 /v1/models，不会产生跨域。
 */
export async function fetchAvailableModels(apiKey: string): Promise<string[]> {
  const response = await fetch('/v1/models', {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
  })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }
  const data = (await response.json()) as unknown
  const record = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  const items = Array.isArray(record.data) ? record.data : Array.isArray(data) ? data : []
  const models = items
    .map((item) => {
      if (typeof item === 'string') return item
      if (item && typeof item === 'object') {
        const model = (item as Record<string, unknown>).id
        return typeof model === 'string' ? model : ''
      }
      return ''
    })
    .filter((model): model is string => Boolean(model.trim()))
  return Array.from(new Set(models))
}

export function normalizeAgentBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  return /\/v1$/i.test(trimmed) ? trimmed : `${trimmed}/v1`
}

/** 只有本地 Vite 开发服务器才暴露 agent 配置接口。 */
export function canUseLocalAgentImport(): boolean {
  if (!import.meta.env.DEV) return false
  const host = window.location.hostname.toLowerCase()
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]'
}

async function readJsonResponse(response: Response): Promise<AgentImportResult | { message?: string } | null> {
  try {
    return (await response.json()) as AgentImportResult | { message?: string }
  } catch {
    return null
  }
}

export async function fetchAgentImportTargets(): Promise<AgentImportTargets | null> {
  try {
    const response = await fetch('/__dev/agent-import', {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return null
    const data = (await response.json()) as { ok?: boolean; targets?: AgentImportTargets }
    return data.ok && data.targets ? data.targets : null
  } catch {
    return null
  }
}

export async function importAgentConfig(input: AgentImportInput): Promise<AgentImportResult> {
  const response = await fetch('/__dev/agent-import', {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-Dev-Agent-Import': '1',
    },
    body: JSON.stringify({
      ...input,
      baseUrl: normalizeAgentBaseUrl(input.baseUrl),
    }),
  })
  const data = await readJsonResponse(response)
  if (!response.ok || !data || !('ok' in data) || !data.ok) {
    const message = data && 'message' in data && data.message ? data.message : `Agent 导入服务不可用（HTTP ${response.status}）`
    throw new Error(message)
  }
  return data
}
