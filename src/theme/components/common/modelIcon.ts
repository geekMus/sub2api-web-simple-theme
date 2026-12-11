import { getProviderIcon, needsLightIconInDark, type ProviderIconData } from '@/theme/components/icons/providerIcons'

/**
 * 去掉 [xxx] 前缀与 provider/ 前缀（如 openai/gpt-4o、01-ai/yi-large），
 * 否则带命名空间的模型名会匹配不到图标。
 */
export function normalizeModelName(model: string): string {
  return model
    .trim()
    .toLowerCase()
    .replace(/^(?:\[[^\]]*]\s*)+/, '')
    .replace(/^[a-z0-9._-]+\//, '')
}

/** 根据规范化后的模型名解析对应的图标键。 */
export function resolveModelIconKey(model: string): string | null {
  const modelLower = normalizeModelName(model)

  if (
    modelLower.startsWith('gpt') || modelLower.startsWith('o1') ||
    modelLower.startsWith('o3') || modelLower.startsWith('o4') ||
    modelLower.includes('chatgpt') || modelLower.includes('dall-e') ||
    modelLower.includes('sora') || modelLower.includes('codex') ||
    modelLower.includes('whisper') || modelLower.includes('tts-1') ||
    modelLower.includes('text-embedding') || modelLower.includes('text-moderation') ||
    modelLower.includes('computer-use') ||
    modelLower.includes('babbage') || modelLower.includes('davinci') ||
    modelLower.includes('curie') || modelLower.includes('ada')
  ) return 'openai'

  if (modelLower.includes('claude')) return 'claude'

  if (
    modelLower.includes('gemini') || modelLower.includes('gemma') ||
    modelLower.includes('learnlm') || modelLower.includes('imagen-') ||
    modelLower.includes('veo-')
  ) return 'gemini'

  if (
    modelLower.includes('glm') || modelLower.includes('chatglm') ||
    modelLower.includes('cogview') || modelLower.includes('cogvideo')
  ) return 'zhipu'

  if (modelLower.includes('qwen') || modelLower.includes('qwq')) return 'qwen'
  if (modelLower.includes('deepseek')) return 'deepseek'

  if (
    modelLower.includes('mistral') || modelLower.includes('mixtral') ||
    modelLower.includes('codestral') || modelLower.includes('pixtral') ||
    modelLower.includes('voxtral') || modelLower.includes('magistral')
  ) return 'mistral'

  if (modelLower.includes('llama')) return 'meta'

  if (
    modelLower.includes('command') || modelLower.includes('c4ai-') ||
    modelLower.includes('cohere') ||
    modelLower.includes('embed-english') || modelLower.includes('embed-multilingual') ||
    modelLower.startsWith('embed-v')
  ) return 'cohere'

  if (modelLower.startsWith('yi-') || modelLower.startsWith('yi ')) return 'yi'
  if (modelLower.includes('grok')) return 'xai'
  if (modelLower.includes('moonshot') || modelLower.includes('kimi')) return 'moonshot'
  if (modelLower.includes('doubao')) return 'doubao'
  if (modelLower.includes('abab') || modelLower.includes('minimax')) return 'minimax'
  if (modelLower.includes('ernie') || modelLower.includes('wenxin')) return 'wenxin'
  if (modelLower.includes('spark')) return 'spark'
  if (modelLower.includes('hunyuan')) return 'hunyuan'
  if (modelLower.includes('@cf/')) return 'cloudflare'
  if (modelLower.includes('mj_') || modelLower.includes('midjourney')) return 'midjourney'
  if (modelLower.includes('perplexity') || modelLower.includes('pplx')) return 'perplexity'
  if (modelLower.includes('jina')) return 'jina'
  if (modelLower.includes('openrouter')) return 'openrouter'
  if (modelLower.includes('suno')) return 'suno'
  if (modelLower.includes('ollama')) return 'ollama'
  if (modelLower.includes('360')) return 'ai360'
  if (modelLower.includes('dify')) return 'dify'
  if (modelLower.includes('coze')) return 'coze'

  return null
}

export interface ResolvedModelIcon {
  key: string | null
  info: ProviderIconData | null
  /** 近黑品牌色（OpenAI、Grok、Kimi 等） */
  isDarkMono: boolean
}

/** 解析模型名对应的图标数据与明暗特征。 */
export function resolveModelIcon(model: string): ResolvedModelIcon {
  const key = resolveModelIconKey(model)
  const info = getProviderIcon(key)
  return {
    key,
    info,
    isDarkMono: needsLightIconInDark(info?.color),
  }
}
