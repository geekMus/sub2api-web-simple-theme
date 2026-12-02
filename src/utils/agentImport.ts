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
  launched?: boolean
  status: 'saved' | 'handoff'
  message?: string
}

export interface AgentTargetAvailability {
  available: boolean
}

export interface AgentImportTargets {
  magpie: AgentTargetAvailability
  workbuddy: AgentTargetAvailability
  dsh: AgentTargetAvailability
  zcode: AgentTargetAvailability
}

export async function fetchAvailableModels(apiKey: string, signal: AbortSignal): Promise<string[]> {
  const response = await fetch('/v1/models', {
    cache: 'no-store',
    redirect: 'error',
    signal,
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

export function canUseLocalAgentImport(): boolean {
  if (!import.meta.env.DEV || import.meta.env.VITE_LOCAL_AGENT_IMPORT !== '1') return false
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

export async function fetchAgentImportTargets(signal: AbortSignal): Promise<AgentImportTargets | null> {
  try {
    const response = await fetch('/__dev/agent-import', {
      cache: 'no-store',
      redirect: 'error',
      signal,
      headers: { Accept: 'application/json', 'X-Dev-Agent-Import': '1' },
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
    redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      'X-Dev-Agent-Import': '1',
    },
    body: JSON.stringify(input),
  })
  const data = await readJsonResponse(response)
  if (!response.ok || !data || !('ok' in data) || !data.ok) {
    const message = data && 'message' in data && data.message ? data.message : `Agent 导入服务不可用（HTTP ${response.status}）`
    throw new Error(message)
  }
  return data
}
