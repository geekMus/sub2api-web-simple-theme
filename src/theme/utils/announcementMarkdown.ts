/**
 * 公告富文本渲染
 * ------------------------------------------------------------------
 * 后端公告正文按 Markdown 存储（链接、列表、代码块等）。
 * - renderAnnouncementHtml()：marked 解析 + DOMPurify 清洗，外链统一新窗口打开；
 * - announcementPlainText()：只需要纯文本的位置（铃铛列表摘要、仪表盘跑马灯）用这个。
 *
 * 项目里已经有 marked + dompurify（CustomPageView / 支付帮助文案在用），
 * 这里复用同一套依赖，不额外引入渲染组件库。
 */
import { marked } from 'marked'
import DOMPurify from 'dompurify'

const MARKDOWN_OPTIONS = { async: false as const, gfm: true, breaks: true }

// 与历史行为保持一致：公告弹窗是最早调用 marked 的组件，过去会给 marked
// 设置全局 breaks/gfm 选项，控制台里其它直接 marked.parse 的页面
//（自定义页面、法律文档）依赖这个换行口径。这里保留同样的全局设置，
// 公告自身仍通过 MARKDOWN_OPTIONS 显式传参，不依赖全局状态。
marked.setOptions({ breaks: true, gfm: true })

/** 外链统一 target=_blank，避免用户在控制台里被整页带走；# 锚点保持原样。 */
function openExternalLinksInNewTab(node: Node): void {
  const el = node as Element
  if (!el || el.tagName !== 'A') return
  const href = el.getAttribute('href') ?? ''
  if (!href || href.startsWith('#')) return
  el.setAttribute('target', '_blank')
  el.setAttribute('rel', 'noopener noreferrer')
}

export function renderAnnouncementHtml(content: string | null | undefined): string {
  if (!content) return ''
  try {
    const html = marked.parse(String(content), MARKDOWN_OPTIONS) as string
    DOMPurify.addHook('afterSanitizeAttributes', openExternalLinksInNewTab)
    try {
      return DOMPurify.sanitize(html, { ADD_ATTR: ['target', 'rel'] })
    } finally {
      DOMPurify.removeHook('afterSanitizeAttributes')
    }
  } catch {
    return ''
  }
}

export function announcementPlainText(content: string | null | undefined): string {
  const html = renderAnnouncementHtml(content)
  if (!html) return ''
  if (typeof document === 'undefined') {
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  }
  const el = document.createElement('div')
  el.innerHTML = html
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim()
}
