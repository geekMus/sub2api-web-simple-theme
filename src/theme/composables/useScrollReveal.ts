/**
 * useScrollReveal —— 滚动进入动效的降级兜底
 * -------------------------------------------------------------
 * 首页的进入动效优先走原生 CSS scroll-driven animations（animation-timeline: view()）。
 * 浏览器不支持时，这里用 IntersectionObserver 给 .home-reveal 加 .is-in，
 * CSS 里对应的 @supports not (...) 分支负责淡入。
 */
import { onBeforeUnmount, onMounted, type Ref } from 'vue'

export function useScrollReveal(root: Ref<HTMLElement | null>) {
  let observer: IntersectionObserver | null = null

  onMounted(() => {
    const el = root.value
    if (!el) return
    const supported = typeof CSS !== 'undefined' && CSS.supports('animation-timeline', 'view()')
    if (supported) return
    const targets = Array.from(el.querySelectorAll<HTMLElement>('.home-reveal'))
    if (typeof IntersectionObserver === 'undefined') {
      targets.forEach((node) => node.classList.add('is-in'))
      return
    }
    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          entry.target.classList.add('is-in')
          observer?.unobserve(entry.target)
        })
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.12 },
    )
    targets.forEach((node) => observer?.observe(node))
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    observer = null
  })
}
