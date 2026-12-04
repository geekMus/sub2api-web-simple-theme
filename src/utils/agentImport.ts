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
