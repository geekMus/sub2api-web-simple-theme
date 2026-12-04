/**
 * Agent 导入的纯前端配置生成器
 * ------------------------------------------------------------------
 * 只做「生成 → 下载」，不触碰用户本机文件系统：Magpie 走
 * `magpie://import` 协议一键唤起；其余目标生成配置文件，由用户按页面
 * 提示放到客户端对应位置。
 *
 * 不推导模型能力（vision / reasoning 档位），只生成可直接使用的基础配置。
 */
import type { AgentImportInput, AgentImportTarget } from '@/utils/agentImport'

export interface AgentConfigArtifact {
  target: AgentImportTarget
  /** 下载文件名 */
  filename: string
  mime: string
  content: string
  /** 目标文件在客户端里的位置（展示给用户） */
  placement: string
}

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

function providerName(input: AgentImportInput): string {
  return `${input.siteName?.trim() || SITE_FALLBACK}${input.keyName ? ` · ${input.keyName}` : ''}`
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

/** WorkBuddy：models.json 里要追加的条目。需要合并进现有数组，不能整文件覆盖。 */
export function buildWorkBuddyEntries(input: AgentImportInput): Record<string, unknown>[] {
  const baseUrl = normalizeBaseUrl(input.baseUrl)
  return input.models.map((model) => ({
    id: model,
    name: model,
    vendor: 'Custom',
    url: baseUrl,
    apiKey: input.apiKey,
    supportsToolCall: true,
    useCustomProtocol: false,
  }))
}

function zcodeApiType(input: AgentImportInput): string {
  const platform = (input.platform || '').toLowerCase()
  return platform === 'anthropic' || platform === 'claude' ? 'anthropic-messages' : 'openai-chat-completions'
}

/** ZCode：完整的 provider_config.json（单供应商），可直接覆盖同名文件的结构。 */
export function buildZcodeConfig(input: AgentImportInput): Record<string, unknown> {
  const id = providerId(input)
  const baseUrl = normalizeBaseUrl(input.baseUrl)
  return {
    schemaVersion: 1,
    config: {
      providerConfigRules: {
        providerRules: [
          {
            providerId: id,
            providerName: providerName(input),
            config: {
              group: 'standard-personal',
              access: { type: 'api-key', apiKey: input.apiKey },
              api: { type: zcodeApiType(input), baseUrl },
              personalModelIds: [...input.models],
              modelOrder: [...input.models],
            },
          },
        ],
      },
      providerOrder: [id],
      modelConfigRules: {
        providerModelRules: input.models.map((model) => ({
          modelId: model,
          config: { enabled: true },
          providerId: id,
        })),
        manualProviderModelRules: [],
      },
    },
  }
}

function yamlQuote(value: string): string {
  return JSON.stringify(value)
}

/** DSH 44+：cordis.patch.yml 里的 providers 片段；密钥按引用写入 .credentials.yaml。 */
export function buildDshPatch(input: AgentImportInput): string {
  const id = 'beichen-api'
  const baseUrl = normalizeBaseUrl(input.baseUrl)
  const lines = [
    '# 合并到 ~/.dsh/profiles/<profile>/cordis.patch.yml 的 providers 下，保留已有配置',
    '- id: llm-pi-ai',
    "  name: '@deepseek-ai/dsh-llm-pi-ai'",
    '  config:',
    '    providers:',
    `      ${id}:`,
    `        displayName: ${yamlQuote(input.siteName?.trim() || SITE_FALLBACK)}`,
    '        api: openai-completions',
    `        baseURL: ${yamlQuote(baseUrl)}`,
    '        apiKeyEnv: DSH_BEICHEN_API_KEY',
    '        models:',
    ...input.models.flatMap((model) => [
      `          - id: ${yamlQuote(model)}`,
      `            name: ${yamlQuote(model)}`,
    ]),
    '',
    '# 同时在 ~/.dsh/profiles/<profile>/.credentials.yaml 的 refs 下补充：',
    '#   DSH_BEICHEN_API_KEY:',
    `#     value: ${yamlQuote(input.apiKey)}`,
  ]
  return lines.join('\n') + '\n'
}

/** DSH 相对块（0 缩进基准）：本地助手按文件实际缩进插入或替换。 */
export function buildDshProviderBlock(input: AgentImportInput): string {
  const id = 'beichen-api'
  const lines = [
    `${id}:`,
    `  displayName: ${yamlQuote(input.siteName?.trim() || SITE_FALLBACK)}`,
    '  api: openai-completions',
    `  baseURL: ${yamlQuote(normalizeBaseUrl(input.baseUrl))}`,
    '  apiKeyEnv: DSH_BEICHEN_API_KEY',
    '  models:',
    ...input.models.flatMap((model) => [
      `    - id: ${yamlQuote(model)}`,
      `      name: ${yamlQuote(model)}`,
    ]),
  ]
  return lines.join('\n')
}

export function buildAgentArtifact(input: AgentImportInput): AgentConfigArtifact | null {
  switch (input.target) {
    case 'workbuddy':
      return {
        target: 'workbuddy',
        filename: 'models.patch.json',
        mime: 'application/json',
        content: JSON.stringify(buildWorkBuddyEntries(input), null, 2) + '\n',
        placement: '~/.workbuddy/models.json',
      }
    case 'zcode':
      return {
        target: 'zcode',
        filename: 'provider_config.json',
        mime: 'application/json',
        content: JSON.stringify(buildZcodeConfig(input), null, 2) + '\n',
        placement: '~/.zcode/v2/provider_config.json',
      }
    case 'dsh':
      return {
        target: 'dsh',
        filename: 'cordis.patch.snippet.yml',
        mime: 'text/yaml',
        content: buildDshPatch(input),
        placement: '~/.dsh/profiles/<profile>/cordis.patch.yml',
      }
    default:
      return null
  }
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime + ';charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
