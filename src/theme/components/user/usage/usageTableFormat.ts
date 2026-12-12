/**
 * usage 两张表（明细 / 错误）共用的格式化与列查询
 * -------------------------------------------------------------
 * 这两个函数在两张表里各有一份，逐字相同，这里收成一份。
 */

export function toDate(raw: string | null | undefined): Date | null {
  if (!raw) return null
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? null : date
}

export function fmtDate(raw: string | null | undefined): string {
  const date = toDate(raw)
  if (!date) return String(raw ?? '—').slice(5, 10)
  return date.toLocaleDateString(undefined, { month: '2-digit', day: '2-digit' })
}

export function fmtClock(raw: string | null | undefined): string {
  const date = toDate(raw)
  if (!date) return String(raw ?? '').slice(11, 16)
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

/** 该列当前是否在可见列里 */
export function tableIsShown(columns: readonly { key: string }[], key: string): boolean {
  return columns.some((col) => col.key === key)
}

/** 取列标题（窄屏卡片里作为字段名）；列被隐藏时回退到 key */
export function tableColLabel(columns: readonly { key: string; label: string }[], key: string): string {
  return columns.find((col) => col.key === key)?.label ?? key
}
