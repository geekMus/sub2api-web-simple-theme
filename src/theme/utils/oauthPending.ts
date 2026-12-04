/**
 * OAuth 登录挂起标记
 * -------------------------------------------------------------
 * 回调页会从 URL fragment 里读取 access_token 直接登录。若不校验「这次登录是不是
 * 本标签页刚刚发起的」，攻击者可以构造一个带自己 token 的回调链接，让受害者静默
 * 登录成攻击者账号（登录 CSRF / 会话固定）。
 *
 * 发起 OAuth 时在 sessionStorage 记一条带 TTL 的挂起标记，回调页只有在标记存在时
 * 才接受 fragment token；成功/失败后清除。标记天然按标签页隔离，刷新/多标签互不影响。
 */

const STORAGE_KEY = 'oauth_pending_login'
const TTL_MS = 15 * 60 * 1000

interface PendingOAuthLogin {
  provider: string
  at: number
}

export function markOAuthPending(provider: string): void {
  try {
    const value: PendingOAuthLogin = { provider, at: Date.now() }
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value))
  } catch {
    /* sessionStorage 不可用（隐私模式）时宁可让回调页走失败分支，也不放行 */
  }
}

export function readOAuthPending(): PendingOAuthLogin | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PendingOAuthLogin>
    if (typeof parsed.provider !== 'string' || typeof parsed.at !== 'number') return null
    if (Date.now() - parsed.at > TTL_MS) return null
    return { provider: parsed.provider, at: parsed.at }
  } catch {
    return null
  }
}

/**
 * 校验并消费挂起标记。回调页拿到 URL token 后调用；provider 不匹配同样拒绝。
 * 单次使用：无论成功失败都清除，避免标记被复用。
 */
export function consumeOAuthPending(expectedProvider?: string): PendingOAuthLogin | null {
  const pending = readOAuthPending()
  clearOAuthPending()
  if (!pending) return null
  if (expectedProvider && pending.provider !== expectedProvider) return null
  return pending
}

export function clearOAuthPending(): void {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}
