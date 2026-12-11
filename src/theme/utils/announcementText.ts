/**
 * 公告纯文本摘要
 * ------------------------------------------------------------------
 * 铃铛列表摘要、仪表盘跑马灯只需要纯文本。这两处在首屏渲染，不能为了一段
 * 摘要把 marked + DOMPurify（约 70 kB 源码）拉进首屏依赖图。
 * 公告正文的富文本渲染仍走 announcementMarkdown.ts（marked + DOMPurify）。
 *
 * 这里只做「Markdown → 可读文本」的轻量剥离，纯字符串处理、不写 DOM，
 * 覆盖公告常用写法：代码块、行内代码、图片、链接、HTML 标签、标题/列表/引用、强调。
 */
export function announcementPlainText(content: string | null | undefined): string {
  if (!content) return ''
  return String(content)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`\n]*)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, '')
    .replace(/[*_~]{1,3}/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
