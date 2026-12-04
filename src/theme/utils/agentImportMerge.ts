/**
 * Agent 配置的「读-合并-写回」纯函数
 * ------------------------------------------------------------------
 * 浏览器直写（File System Access API）时，网页读到用户现有的配置文本，
 * 用这里的函数把本站条目合并进去，再写回同一文件。保留用户已有配置：
 *  - WorkBuddy：JSON 数组，按模型 id 去重（本站条目覆盖同 id 旧条目）
 *  - ZCode：JSON 对象，合并 providerRules / providerOrder / modelConfigRules
 *  - DSH：YAML 文本，在 providers 下插入或替换 beichen-api 块
 */
import type { AgentImportInput } from '@/utils/agentImport'
import { buildWorkBuddyEntries, buildZcodeConfig, buildDshProviderBlock } from './agentImportFiles'

function ensureObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function ensureArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

/** WorkBuddy：把条目合并进 models.json 数组，返回新的文件内容。 */
export function mergeWorkBuddyModels(existingText: string, input: AgentImportInput): string {
  const entries = buildWorkBuddyEntries(input)
  let existing: Record<string, unknown>[] = []
  if (existingText.trim()) {
    const parsed = JSON.parse(existingText) as unknown
    if (!Array.isArray(parsed)) throw new Error('models.json 不是数组，已停止写入')
    existing = parsed.map((item) => ensureObject(item))
  }
  const ids = new Set(entries.map((entry) => String(entry.id)))
  const kept = existing.filter((item) => !ids.has(String(item.id)))
  const all = [...kept, ...entries]
  return JSON.stringify(all, null, 2) + '\n'
}

/** ZCode：把供应商与模型规则合并进 provider_config.json，返回新的文件内容。 */
export function mergeZcodeConfig(existingText: string, input: AgentImportInput): string {
  const incoming = buildZcodeConfig(input) as {
    schemaVersion: number
    config: {
      providerConfigRules: { providerRules: Record<string, unknown>[] }
      providerOrder: string[]
      modelConfigRules: { providerModelRules: Record<string, unknown>[]; manualProviderModelRules: unknown[] }
    }
  }
  const root = existingText.trim() ? ensureObject(JSON.parse(existingText) as unknown) : {}
  const config = ensureObject(root.config)
  root.schemaVersion = typeof root.schemaVersion === 'number' ? root.schemaVersion : incoming.schemaVersion
  root.config = config

  const providerConfigRules = ensureObject(config.providerConfigRules)
  config.providerConfigRules = providerConfigRules
  const providerRules = ensureArray(providerConfigRules.providerRules).map((item) => ensureObject(item))
  providerConfigRules.providerRules = providerRules

  const modelConfigRules = ensureObject(config.modelConfigRules)
  config.modelConfigRules = modelConfigRules
  const providerModelRules = ensureArray(modelConfigRules.providerModelRules).map((item) => ensureObject(item))
  modelConfigRules.providerModelRules = providerModelRules
  if (!Array.isArray(modelConfigRules.manualProviderModelRules)) modelConfigRules.manualProviderModelRules = []

  const incomingRule = incoming.config.providerConfigRules.providerRules[0]
  const providerId = String(incomingRule.providerId)
  const existingIndex = providerRules.findIndex((item) => String(item.providerId) === providerId)
  if (existingIndex >= 0) providerRules[existingIndex] = incomingRule
  else providerRules.push(incomingRule)

  const providerOrder = ensureArray(config.providerOrder).filter((item): item is string => typeof item === 'string')
  if (!providerOrder.includes(providerId)) providerOrder.push(providerId)
  config.providerOrder = providerOrder

  const wantedModels = new Set(input.models)
  for (let i = providerModelRules.length - 1; i >= 0; i -= 1) {
    const rule = providerModelRules[i]
    if (String(rule.providerId) === providerId && !wantedModels.has(String(rule.modelId))) {
      providerModelRules.splice(i, 1)
    }
  }
  for (const rule of incoming.config.modelConfigRules.providerModelRules) {
    const index = providerModelRules.findIndex(
      (item) => String(item.providerId) === providerId && String(item.modelId) === String(rule.modelId),
    )
    if (index >= 0) providerModelRules[index] = rule
    else providerModelRules.push(rule)
  }

  return JSON.stringify(root, null, 2) + '\n'
}

/** DSH：在 cordis.patch.yml 的 providers 下插入或替换 beichen-api 块，返回新的文件内容。 */
export function mergeDshPatch(existingText: string, input: AgentImportInput): string {
  const block = buildDshProviderBlock(input).split('\n').filter((line) => line.length > 0)
  const lines = existingText.split(/\r?\n/)
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()

  const providerLine = lines.findIndex((line) => /^\s*providers:\s*$/.test(line))
  if (providerLine < 0) {
    if (lines.length > 0 && lines[lines.length - 1].trim() !== '') lines.push('')
    lines.push(
      '- id: llm-pi-ai',
      "  name: '@deepseek-ai/dsh-llm-pi-ai'",
      '  config:',
      '    providers:',
      ...block.map((line) => '      ' + line),
    )
    return lines.join('\n') + '\n'
  }

  const baseIndent = (lines[providerLine].match(/^\s*/) ?? [''])[0].length
  const childIndent = baseIndent + 2
  const childPad = ' '.repeat(childIndent)
  const indented = block.map((line) => childPad + line)

  let existing = -1
  for (let i = providerLine + 1; i < lines.length; i += 1) {
    if (lines[i].trim() === '') continue
    const indent = (lines[i].match(/^\s*/) ?? [''])[0].length
    if (indent <= baseIndent) break
    if (lines[i] === `${childPad}beichen-api:`) { existing = i; break }
  }

  if (existing >= 0) {
    let end = lines.length
    for (let i = existing + 1; i < lines.length; i += 1) {
      if (lines[i].trim() === '') continue
      const indent = (lines[i].match(/^\s*/) ?? [''])[0].length
      if (indent <= childIndent) { end = i; break }
    }
    lines.splice(existing, end - existing, ...indented)
  } else {
    lines.splice(providerLine + 1, 0, ...indented)
  }
  return lines.join('\n') + '\n'
}

/** 按目标合并；existingText 为空表示文件不存在。 */
export function mergeAgentConfig(target: string, existingText: string, input: AgentImportInput): string {
  switch (target) {
    case 'workbuddy':
      return mergeWorkBuddyModels(existingText, input)
    case 'zcode':
      return mergeZcodeConfig(existingText, input)
    case 'dsh':
      return mergeDshPatch(existingText, input)
    default:
      throw new Error(`不支持的目标：${target}`)
  }
}
