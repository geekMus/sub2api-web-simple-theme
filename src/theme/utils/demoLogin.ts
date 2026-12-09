/**
 * 演示站登录预填
 * ------------------------------------------------------------------
 * 演示站（`bun run dev:demo` / GitHub Pages live demo）里，登录页默认把演示账号
 * 填好，访客只需点一下「登录」。
 *
 * 为什么用 window 全局而不是 import：
 * 演示数据在 ext 区（`src/upstream-ext/demo/**`），主题区（`src/theme/**`）按四区
 * 规则只能引用内核，不能反向依赖 ext。演示启动器在页面启动时把账号挂到
 * `window.__DEMO_CREDENTIALS__`，主题区只读取这个全局；生产构建里演示启动器
 * 不会执行，全局始终是 undefined，登录页行为与原来完全一致。
 */

/** 演示账号（由 `src/upstream-ext/demo/bootstrap.ts` 注入） */
export interface DemoLoginCredentials {
  email: string
  password: string
}

declare global {
  interface Window {
    __DEMO_CREDENTIALS__?: DemoLoginCredentials
  }
}

/**
 * 读取演示账号；不在演示环境（或数据不完整）时返回 null。
 * 只读不写：演示账号不会进入 localStorage，刷新后依然由启动器重新注入。
 */
export function readDemoLoginCredentials(): DemoLoginCredentials | null {
  if (typeof window === 'undefined') return null
  const credentials = window.__DEMO_CREDENTIALS__
  if (!credentials) return null
  const email = typeof credentials.email === 'string' ? credentials.email.trim() : ''
  const password = typeof credentials.password === 'string' ? credentials.password : ''
  if (!email || !password) return null
  return { email, password }
}
