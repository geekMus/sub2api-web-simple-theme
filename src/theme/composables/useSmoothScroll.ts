/**
 * 平滑惯性滚动：接入 Lenis（https://github.com/darkroomengineering/lenis，MIT）。
 * 作用是把原生滚动变成「滚一下还会自己滑一段」的物理惯性：
 * 每一帧按 easing 向目标位置逼近，松手后仍继续减速，和触屏惯性一致。
 * 尊重 prefers-reduced-motion：开启时完全不接管滚动。
 */
import Lenis from 'lenis'
import { onBeforeUnmount, onMounted } from 'vue'

export function useSmoothScroll() {
  let lenis: Lenis | null = null
  let frame = 0

  onMounted(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    lenis = new Lenis({
      // duration + easing 决定「松手后的滑行」：越大越飘
      duration: 1.2,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1.6,
    })
    const loop = (time: number): void => {
      lenis?.raf(time)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
  })

  onBeforeUnmount(() => {
    cancelAnimationFrame(frame)
    lenis?.destroy()
    lenis = null
  })
}
