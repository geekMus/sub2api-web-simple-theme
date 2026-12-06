/**
 * useHideOnScroll —— 导航栏的「下滑隐藏 / 上滑出现」
 * -------------------------------------------------------------
 * 统一实现，避免每个外壳各写一份 scroll 监听：
 *   - 向下滚动且已离开顶部 → 隐藏；
 *   - 向上滚动 → 立即出现；
 *   - 回到顶部 → 始终出现；
 *   - 键盘焦点进入导航时强制出现（无障碍：不能把焦点藏在屏幕外）。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'

export function useHideOnScroll(options: { threshold?: number; topGuard?: number } = {}) {
  const threshold = options.threshold ?? 6
  const topGuard = options.topGuard ?? 120
  const hidden = ref(false)
  let lastY = 0
  let frame = 0

  function update(): void {
    frame = 0
    const y = window.scrollY
    const delta = y - lastY
    lastY = y
    if (y <= topGuard) {
      hidden.value = false
      return
    }
    if (Math.abs(delta) < threshold) return
    hidden.value = delta > 0
  }

  function onScroll(): void {
    if (frame) return
    frame = requestAnimationFrame(update)
  }

  /** 焦点落进导航时把导航拉回来 */
  function reveal(): void {
    hidden.value = false
  }

  onMounted(() => {
    lastY = window.scrollY
    window.addEventListener('scroll', onScroll, { passive: true })
  })

  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    window.removeEventListener('scroll', onScroll)
  })

  return { hidden, reveal }
}
