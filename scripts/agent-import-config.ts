import { isMap, isSeq, parseDocument, type Document } from 'yaml'

export class AgentImportError extends Error {}

interface DshProviderInput {
  baseUrl: string
  models: string[]
  apiKey: string
  siteName?: string
}

/** 修改 YAML 节点，保留其他供应商、配置项、引号和注释。 */
export function buildDshSettings(original: string, providerId: string, input: DshProviderInput): string {
  const doc: Document = parseDocument(original)
  if (doc.errors.length) throw new AgentImportError('DeepSeek Harness 配置不是有效 YAML，已停止写入')
  if (doc.contents == null) doc.contents = doc.createNode({})
  if (!isMap(doc.contents)) throw new AgentImportError('DeepSeek Harness 配置根节点必须是对象，已停止写入')

  if (!doc.has('providers')) doc.set('providers', doc.createNode([]))
  const providers = doc.get('providers', true)
  if (!isSeq(providers) || providers.items.some(item => !isMap(item))) {
    throw new AgentImportError('DeepSeek Harness 的 providers 必须是对象列表，已停止写入')
  }
  const matches = providers.items.filter(item => isMap(item) && item.get('id') === providerId)
  if (matches.length > 1) throw new AgentImportError('DeepSeek Harness 中存在重复的供应商 ID，已停止写入')
  const fields = {
    id: providerId,
    name: input.siteName || 'Sub2API',
    baseURL: input.baseUrl,
    api_key: input.apiKey,
    api_mode: 'openai',
    models: input.models.map(model => ({ id: model, name: model })),
  }
  const existing = matches[0]
  if (isMap(existing)) {
    for (const [key, value] of Object.entries(fields)) existing.set(key, doc.createNode(value))
  } else {
    providers.add(doc.createNode(fields))
  }
  const text = doc.toString()
  if (parseDocument(text).errors.length) throw new AgentImportError('生成的 DeepSeek Harness 配置无效，已停止写入')
  return text
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function optionalMap(parent: Record<string, unknown>, key: string): Record<string, unknown> | undefined {
  const value = parent[key]
  if (value === undefined) return undefined
  if (!isRecord(value)) throw new AgentImportError(`ZCode 的 ${key} 必须是对象，已停止写入`)
  return value
}

function optionalObjectList(parent: Record<string, unknown>, key: string): void {
  const value = parent[key]
  if (value !== undefined && (!Array.isArray(value) || value.some(item => !isRecord(item)))) {
    throw new AgentImportError(`ZCode 的 ${key} 必须是对象列表，已停止写入`)
  }
}

/** 不把不认识的配置结构强制转换为空对象，以免覆盖客户端配置。 */
export function validateZCodeConfig(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) throw new AgentImportError('ZCode 配置根节点必须是对象，已停止写入')
  if (value.schemaVersion !== undefined && value.schemaVersion !== 1) {
    throw new AgentImportError('ZCode 配置版本不兼容，已停止写入')
  }
  const config = optionalMap(value, 'config')
  if (!config) return value
  const providers = optionalMap(config, 'providerConfigRules')
  if (providers) {
    optionalObjectList(providers, 'providerRules')
    for (const rule of (providers.providerRules ?? []) as Record<string, unknown>[]) {
      const provider = optionalMap(rule, 'config')
      if (provider) {
        optionalMap(provider, 'access')
        optionalMap(provider, 'api')
      }
    }
  }
  const models = optionalMap(config, 'modelConfigRules')
  if (models) {
    optionalObjectList(models, 'providerModelRules')
    optionalObjectList(models, 'manualProviderModelRules')
  }
  if (config.providerOrder !== undefined && (!Array.isArray(config.providerOrder) || config.providerOrder.some(item => typeof item !== 'string'))) {
    throw new AgentImportError('ZCode 的 providerOrder 必须是字符串列表，已停止写入')
  }
  return value
}
