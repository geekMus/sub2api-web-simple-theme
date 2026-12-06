import { shallowRef, watch } from 'vue'

/**
 * useDistributionTableLimit —— 分布表格的滚动条遮罩
 * -------------------------------------------------------------
 * 表头高度、行数上限（--distribution-rows）都由 distribution-layout.css
 * 用 lh 单位推导，这里只量一个 CSS 拿不到的值：滚动条宽度，
 * 用来把表头那一段的滚动条盖住（滚动条只露在行卡片区域）。
 */
export function useDistributionTableLimit() {
  const distributionBody = shallowRef<HTMLTableSectionElement | null>(null)

  watch(distributionBody, (body, _, onCleanup) => {
    if (!body) return
    const table = body.closest('table')
    // 内层才是滚动容器，外层负责盖住表头那一段滚动条
    const scroller = table?.parentElement as HTMLElement | null
    const wrap = scroller?.parentElement as HTMLElement | null
    if (!scroller || !wrap) return
    const sync = () => {
      wrap.style.setProperty(
        '--distribution-scrollbar',
        Math.max(0, scroller.offsetWidth - scroller.clientWidth) + 'px',
      )
    }

    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(scroller)
    onCleanup(() => {
      observer.disconnect()
      wrap.style.removeProperty('--distribution-scrollbar')
    })
  }, { flush: 'post' })

  return distributionBody
}
