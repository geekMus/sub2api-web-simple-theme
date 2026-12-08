import { shallowRef, watch } from 'vue'

/**
 * useDistributionTableLimit —— 分布表格的表头/表体同步
 * -------------------------------------------------------------
 * 表头与表体是两张独立的 <table>（表头不纵向滚动，滚动条不会伸进表头）。
 * 两张表的列宽按内容自适应，只要内容一致就自然对齐；
 * 但横向滚动时表体动了、表头不动，就会错位，所以这里把表体的
 * scrollLeft 实时同步给表头。
 *
 * 用法：
 *   const distributionBody = useDistributionTableLimit()
 *   <tbody ref="distributionBody">
 */
export function useDistributionTableLimit() {
  const distributionBody = shallowRef<HTMLTableSectionElement | null>(null)

  watch(distributionBody, (body, _, onCleanup) => {
    if (!body) return
    const table = body.closest('table')
    // 内层是滚动容器，外层包住表头 + 表体
    const scroller = table?.parentElement as HTMLElement | null
    const wrap = scroller?.parentElement as HTMLElement | null
    if (!scroller || !wrap) return

    const head = wrap.querySelector<HTMLElement>('.distribution-table-head-inner')

    const sync = () => {
      if (!head) return
      head.scrollLeft = scroller.scrollLeft
    }

    sync()
    scroller.addEventListener('scroll', sync, { passive: true })
    const observer = new ResizeObserver(sync)
    observer.observe(scroller)
    if (head) observer.observe(head)

    onCleanup(() => {
      scroller.removeEventListener('scroll', sync)
      observer.disconnect()
    })
  }, { flush: 'post' })

  return distributionBody
}
