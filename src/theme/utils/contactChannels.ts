/**
 * 客服联系方式的结构化解析。
 *
 * 后端在公开设置 `contact_info` 中按行填写 `key: value`（顺序无关，支持 : ： = 三种分隔符）：
 *   qq: 1130040804            QQ 号 / QQ 群号
 *   qq_name: 官方 QQ 群       可选，展示名称
 *   qq_qr: https://.../qr.png 可选，群二维码图片（http(s) 或站内 / 路径）
 *   qq_url: https://qm.qq.com/... 可选，加群链接
 *   wechat: wechat_id         预留：微信号
 *   wechat_name: ...          预留：展示名称
 *   wechat_qr: https://...    预留：二维码
 *
 * 未识别的行按纯文本保留，兼容旧版「自由文本联系方式」配置；
 * 渲染端严格按已配置的字段展示（只给号就只显示号，给了二维码才显示二维码）。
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
  /** 未识别的行，原样保留的纯文本 */
  text: string
}

interface ChannelDraft {
  name?: string
  id?: string
  qr?: string
  url?: string
}

const KEY_VALUE_RE = /^\s*([A-Za-z][A-Za-z0-9_-]*)\s*[:：=]\s*(.+?)\s*$/

function normalizeUrl(raw: string, allowRelative: boolean): string {
  return sanitizeUrl(raw, { allowRelative, allowDataUrl: allowRelative })
}

export function parseContactInfo(raw: string | null | undefined): ParsedContactInfo {
  const qq: ChannelDraft = {}
  const wechat: ChannelDraft = {}
  const textLines: string[] = []

  for (const line of String(raw ?? '').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const matched = KEY_VALUE_RE.exec(trimmed)
    if (!matched) {
      textLines.push(trimmed)
      continue
    }
    const key = matched[1].toLowerCase()
    const value = matched[2].trim()
    switch (key) {
      case 'qq':
        qq.id = value
        break
      case 'qq_name':
        qq.name = value
        break
      case 'qq_qr':
        qq.qr = normalizeUrl(value, true)
        break
      case 'qq_url':
        qq.url = normalizeUrl(value, false)
        break
      case 'wechat':
      case 'wechat_id':
        wechat.id = value
        break
      case 'wechat_name':
        wechat.name = value
        break
      case 'wechat_qr':
        wechat.qr = normalizeUrl(value, true)
        break
      default:
        // 未知 key 不猜测含义，保留为纯文本，避免配置内容被静默丢掉
        textLines.push(trimmed)
        break
    }
  }

  const channels: ContactChannel[] = []
  if (qq.id || qq.qr || qq.url) {
    channels.push({ kind: 'qq', name: (qq.name || '').trim(), id: qq.id, qr: qq.qr, url: qq.url })
  }
  if (wechat.id || wechat.qr || wechat.url) {
    channels.push({ kind: 'wechat', name: (wechat.name || '').trim(), id: wechat.id, qr: wechat.qr, url: wechat.url })
  }

  return { channels, text: textLines.join('\n') }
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
