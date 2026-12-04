/**
 * 客服联系方式的结构化解析（严格模式）。
 *
 * 后台 `contact_info` 是**单行输入框**，参数用分号隔开写在一行里（顺序无关）：
 *   qq: 1130040804; qq_name: 官方 QQ 群; qq_qr: https://.../qq.png; qq_url: https://qm.qq.com/...
 *
 * 也支持：
 *   - 分隔符 `;`、`；`、`|`、`｜`，参数内 `:`、`：`、`=` 任意；
 *   - 直接粘贴 JSON 对象：{"qq":"1130040804","qq_qr":"https://...","qq_url":"https://..."}；
 *   - 保留换行分隔（以后输入框允许多行时不用改）。
 *
 * **严格校验**：只要出现未识别的 key、纯文本片段、非法 JSON、非法 URL 或空值，
 * 整份配置视为不合法，前端完全不展示（不再回退展示原始文本）。
 *
 * 渲染端严格按已配置字段展示（只给号就只显示号，给了二维码才显示二维码）。
 */
import { sanitizeUrl } from '@/utils/url'

export type ContactChannelKind = 'qq' | 'wechat'

export interface ContactChannel {
  kind: ContactChannelKind
  /** 展示名称；为空时由渲染端按语言给默认名 */
  name: string
  /** QQ 号 / 微信号 */
  id?: string
  /** 二维码图片地址（已 sanitize） */
  qr?: string
  /** 加入 / 打开链接（已 sanitize） */
  url?: string
}

export interface ParsedContactInfo {
  channels: ContactChannel[]
  /** 兼容旧字段；严格模式下恒为空字符串 */
  text: string
}

interface ChannelDraft {
  name?: string
  id?: string
  qr?: string
  url?: string
}

const KEY_VALUE_RE = /^\s*([A-Za-z][A-Za-z0-9_-]*)\s*[:：=]\s*(.+?)\s*$/
const TOKEN_SPLIT_RE = /[;；|｜\n\r]+/
const KNOWN_JSON_KEYS = new Set([
  'qq', 'qq_name', 'qq_qr', 'qq_url',
  'wechat', 'wechat_id', 'wechat_name', 'wechat_qr', 'wechat_url',
])

const INVALID: ParsedContactInfo = { channels: [], text: '' }

function normalizeUrl(raw: string, allowRelative: boolean): string {
  return sanitizeUrl(raw, { allowRelative, allowDataUrl: allowRelative })
}

export function parseContactInfo(raw: string | null | undefined): ParsedContactInfo {
  const source = String(raw ?? '').trim()
  if (!source) return { channels: [], text: '' }

  const qq: ChannelDraft = {}
  const wechat: ChannelDraft = {}

  function applyEntry(rawKey: string, value: string): boolean {
    const key = rawKey.trim().toLowerCase()
    const trimmedValue = value.trim()
    if (!trimmedValue) return false
    switch (key) {
      case 'qq':
        qq.id = trimmedValue
        return true
      case 'qq_name':
        qq.name = trimmedValue
        return true
      case 'qq_qr': {
        const url = normalizeUrl(trimmedValue, true)
        if (!url) return false
        qq.qr = url
        return true
      }
      case 'qq_url': {
        const url = normalizeUrl(trimmedValue, false)
        if (!url) return false
        qq.url = url
        return true
      }
      case 'wechat':
      case 'wechat_id':
        wechat.id = trimmedValue
        return true
      case 'wechat_name':
        wechat.name = trimmedValue
        return true
      case 'wechat_qr': {
        const url = normalizeUrl(trimmedValue, true)
        if (!url) return false
        wechat.qr = url
        return true
      }
      case 'wechat_url': {
        const url = normalizeUrl(trimmedValue, false)
        if (!url) return false
        wechat.url = url
        return true
      }
      default:
        return false
    }
  }

  function finish(): ParsedContactInfo {
    const channels: ContactChannel[] = []
    if (qq.id || qq.qr || qq.url) {
      channels.push({ kind: 'qq', name: (qq.name || '').trim(), id: qq.id, qr: qq.qr, url: qq.url })
    }
    if (wechat.id || wechat.qr || wechat.url) {
      channels.push({ kind: 'wechat', name: (wechat.name || '').trim(), id: wechat.id, qr: wechat.qr, url: wechat.url })
    }
    return { channels, text: '' }
  }

  // 1) JSON 形式：必须是合法对象，key / value 全部合法，否则整份配置作废
  if (source.startsWith('{')) {
    let parsed: unknown
    try {
      parsed = JSON.parse(source)
    } catch {
      return INVALID
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return INVALID
    for (const [rawKey, rawValue] of Object.entries(parsed as Record<string, unknown>)) {
      const key = rawKey.trim().toLowerCase()
      if (!KNOWN_JSON_KEYS.has(key)) return INVALID
      if (rawValue === null || rawValue === undefined) return INVALID
      if (typeof rawValue !== 'string' && typeof rawValue !== 'number') return INVALID
      if (!applyEntry(key, String(rawValue))) return INVALID
    }
    return finish()
  }

  // 2) 单行 key: value; key: value 形式（也兼容换行/竖线分隔）
  for (const token of source.split(TOKEN_SPLIT_RE)) {
    const trimmed = token.trim()
    if (!trimmed) continue
    const matched = KEY_VALUE_RE.exec(trimmed)
    if (!matched) return INVALID
    if (!applyEntry(matched[1], matched[2])) return INVALID
  }

  return finish()
}

/** 默认展示名（后端没填 name 时使用） */
export function channelDisplayName(channel: ContactChannel, isZh: boolean): string {
  if (channel.name) return channel.name
  if (channel.kind === 'qq') return isZh ? '官方 QQ 群' : 'QQ group'
  return isZh ? '微信' : 'WeChat'
}

/**
 * 纯文本场景的摘要：严格模式下没有可展示文本，保留函数只是为了让旧调用方继续编译。
 */
export function formatContactSummary(parsed: ParsedContactInfo, isZh: boolean): string {
  if (!parsed.channels.length) return parsed.text
  const separator = isZh ? '、' : ', '
  return parsed.channels
    .map((channel) => {
      const name = channelDisplayName(channel, isZh)
      if (channel.id) return `${name} ${channel.id}`
      if (channel.qr) return `${name}（${isZh ? '二维码' : 'QR code'}）`
      return name
    })
    .join(separator)
}
