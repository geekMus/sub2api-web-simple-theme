/**
 * 快捷导入的 Magpie 链接生成器。
 * Magpie 通过 `magpie://import` 协议唤起，客户端自己完成写入。
 */
import type { AgentImportInput } from '@/utils/agentImport'

const SITE_FALLBACK = 'Sub2API'

export function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '')
}

function stripV1(value: string): string {
  return value.replace(/\/v1$/i, '')
}

function providerId(input: AgentImportInput): string {
  return `beichen-${input.keyId ?? 'api'}`
}

/** 导入配置名使用站点名，并去掉空格及平台不接受的特殊字符。 */
function providerName(input: AgentImportInput): string {
  const name = (input.siteName?.trim() || SITE_FALLBACK).replace(/[^\p{L}\p{N}_-]+/gu, '')
  return name || SITE_FALLBACK
}

/** Magpie 导入链接：与本地中间件使用同一套参数，客户端自己完成写入。 */
export function buildMagpieLink(input: AgentImportInput): string {
  const base = normalizeBaseUrl(input.baseUrl)
  const root = stripV1(base)
  const platform = (input.platform || '').toLowerCase()
  const params = new URLSearchParams()
  params.set('id', providerId(input))
  params.set('name', providerName(input))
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
