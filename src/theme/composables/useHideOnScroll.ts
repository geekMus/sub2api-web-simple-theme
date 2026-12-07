/**
 * useHideOnScroll —— headroom.js 状态机的 Vue 移植
 * -------------------------------------------------------------
 * 算法照搬 WickyNilliams/headroom.js（MIT）的 Headroom.update /
 * shouldPin / shouldUnpin 与 trackScroll 的 rAF 节流：
 *   - 向下滚且离开顶部、超过 down 容差 → unpinned（隐藏）
 *   - 向上滚超过 up 容差，或回到顶部 → pinned（固定显示）
 *   - 忽略越界回弹（iOS 橡皮筋）
 * 首页的「长在首屏」形态由组件按 notTop + scrollY 自行处理。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'

export function useHideOnScroll(options: { offset?: number; tolerance?: { up: number; down: number } } = {}) {
  const offset = options.offset ?? 0
  const tolerance = options.tolerance ?? { up: 0, down: 0 }
  const pinned = ref(true)
  const notTop = ref(false)
  const scrollY = ref(0)
  let lastY = 0
  let frame = 0
  let scheduled = false

  function update(): void {
    scheduled = false
    frame = 0
    const y = Math.round(window.scrollY)
    const height = window.innerHeight
    const scrollHeight = document.documentElement.scrollHeight
    const direction = y > lastY ? 'down' : 'up'
    const distance = Math.abs(y - lastY)
    const outOfBounds = y < 0 || y + height > scrollHeight
    const top = y <= offset
    const toleranceExceeded = distance > tolerance[direction]
    scrollY.value = y
    lastY = y
    if (outOfBounds) return
    notTop.value = !top
    if (direction === 'down' && !top && toleranceExceeded) pinned.value = false
    else if ((direction === 'up' && toleranceExceeded) || top) pinned.value = true
  }

  function onScroll(): void {
    if (scheduled) return
    scheduled = true
    frame = requestAnimationFrame(update)
  }

  /** 焦点落进导航时把导航拉回来（对应 headroom 的 pin） */
  function reveal(): void {
    pinned.value = true
  }

  onMounted(() => {
    lastY = Math.round(window.scrollY)
    window.addEventListener('scroll', onScroll, { passive: true })
    update()
  })

  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    window.removeEventListener('scroll', onScroll)
  })

  return { pinned, notTop, scrollY, reveal }
}
