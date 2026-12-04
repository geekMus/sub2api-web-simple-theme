/**
 * 相对时间格式化（主题层共享）
 * -------------------------------------------------------------
 * 密钥卡片与用量页都要把「距离重置还有多久」显示成 1d 2h / 3h 4m / 5m。
 * 之前两处各写一份，文案 key 不同但算法相同；这里统一，避免改一处漏一处。
 */

/** 已过期时返回调用方给的立即状态文案（例如「即将重置」） */
export function formatRemainingTime(
  resetAt: string | null | undefined,
  now: Date,
  immediateText: string,
): string {
  if (!resetAt) return ''
  const diff = new Date(resetAt).getTime() - now.getTime()
  if (diff <= 0) return immediateText
  const days = Math.floor(diff / 86400000)
  const hours = Math.floor((diff % 86400000) / 3600000)
  const mins = Math.floor((diff % 3600000) / 60000)
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${mins}m`
  return `${mins}m`
}
