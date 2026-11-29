import { inject, provide, type InjectionKey } from 'vue'

/**
 * 用户端外壳（.st-root）标记
 * ------------------------------------------------------------------
 * 用户端页面被包在 UserShell / ConsoleShell 里，管理端页面走 AppLayout。
 * 共享组件（BaseDialog 等）需要知道「我现在是在用户端外壳里吗」来决定用哪套外观。
 *
 * 早期实现是运行时 `document.querySelector('.st-root')` 探测，问题有三：
 * 1. 管理端页面一旦被误套进用户端外壳（双壳），探测结果就是错的，且很难发现；
 * 2. Teleport 到 body 的组件（弹窗/下拉/Toast）无法靠 DOM 祖先判断归属；
 * 3. 单元测试 / SSR 环境下 document 可能不存在。
 *
 * 改成组件树上的 provide/inject：谁渲染外壳谁 provide，与 DOM 结构解耦，
 * Teleport 出去也照样能拿到（inject 走组件树，不走 DOM）。
 */
const USER_SHELL_KEY: InjectionKey<boolean> = Symbol('userShellActive')

/** 由外壳组件调用：声明「我的子树属于用户端外壳」。 */
export function provideUserShell(active = true): void {
  provide(USER_SHELL_KEY, active)
}

/** 共享组件调用：当前是否位于用户端外壳内。管理端 / 裸页面返回 false。 */
export function useUserShell(): boolean {
  return inject(USER_SHELL_KEY, false) === true
}
