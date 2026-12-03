/**
 * 客服联系方式的结构化解析。
 *
 * 后台 `contact_info` 是**单行输入框**，所以参数用分号隔开写在一行里（顺序无关）：
 *   qq: 1130040804; qq_name: 官方 QQ 群; qq_qr: https://.../qq.png; qq_url: https://qm.qq.com/...
 *
 * 也支持：
 *   - 分隔符 `;`、`；`、`|`、`｜`，参数内 `:`、`：`、`=` 任意；
 *   - 直接粘贴 JSON 对象：{"qq":"1130040804","qq_qr":"https://...","qq_url":"https://..."}；
 *   - 保留换行分隔（以后输入框允许多行时不用改）；
 *   - 未识别的 token 按纯文本保留，兼容旧的自由文本配置。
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
  /** 未识别的 token，原样保留的纯文本 */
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

function normalizeUrl(raw: string, allowRelative: boolean): string {
  return sanitizeUrl(raw, { allowRelative, allowDataUrl: allowRelative })
}

export function parseContactInfo(raw: string | null | undefined): ParsedContactInfo {
  const qq: ChannelDraft = {}
  const wechat: ChannelDraft = {}
  const textEntries: string[] = []

  function applyEntry(rawKey: string, value: string): boolean {
    const key = rawKey.trim().toLowerCase()
    const trimmedValue = value.trim()
    switch (key) {
      case 'qq':
        qq.id = trimmedValue
        return true
      case 'qq_name':
        qq.name = trimmedValue
        return true
      case 'qq_qr':
        qq.qr = normalizeUrl(trimmedValue, true)
        return true
      case 'qq_url':
        qq.url = normalizeUrl(trimmedValue, false)
        return true
      case 'wechat':
      case 'wechat_id':
        wechat.id = trimmedValue
        return true
      case 'wechat_name':
        wechat.name = trimmedValue
        return true
      case 'wechat_qr':
        wechat.qr = normalizeUrl(trimmedValue, true)
        return true
      case 'wechat_url':
        wechat.url = normalizeUrl(trimmedValue, false)
        return true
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
    return { channels, text: textEntries.filter(Boolean).join(' ') }
  }

  const source = String(raw ?? '').trim()
  if (!source) return { channels: [], text: '' }

  // 1) JSON 形式（单行粘贴也合法）
  if (source.startsWith('{')) {
    try {
      const parsed = JSON.parse(source) as Record<string, unknown>
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [rawKey, rawValue] of Object.entries(parsed)) {
          const key = rawKey.trim().toLowerCase()
          if (KNOWN_JSON_KEYS.has(key) && rawValue !== null && rawValue !== undefined) {
            applyEntry(key, String(rawValue))
          }
        }
        return finish()
      }
    } catch {
      // 非法 JSON：退回到分隔符解析
    }
  }

  // 2) 单行 key: value; key: value 形式（也兼容换行/竖线分隔）
  for (const token of source.split(TOKEN_SPLIT_RE)) {
    const trimmed = token.trim()
    if (!trimmed) continue
    const matched = KEY_VALUE_RE.exec(trimmed)
    if (!matched) {
      textEntries.push(trimmed)
      continue
    }
    if (!applyEntry(matched[1], matched[2])) {
      // 未知 key 不猜测含义，保留为纯文本，避免配置内容被静默丢掉
      textEntries.push(trimmed)
    }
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
 * 纯文本场景（注册关闭提示、兑换页脚注）用的摘要：
 * 有号给号，只有二维码/链接时给对应提示；没有结构化渠道时回退原始文本。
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
