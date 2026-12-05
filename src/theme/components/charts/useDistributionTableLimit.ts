import { shallowRef, watch } from 'vue'

export function useDistributionTableLimit(
  visibleRows: () => number | undefined,
  items: () => readonly unknown[],
) {
  const distributionBody = shallowRef<HTMLTableSectionElement | null>(null)

  watch([distributionBody, visibleRows, items], ([body, limit], _, onCleanup) => {
    if (!body || !limit) return
    const table = body.closest('table')
    const wrap = table?.parentElement as HTMLElement | null
    if (!table || !wrap) return
    const capped = body.rows.length > limit
    const visible = Array.from(body.rows).slice(0, limit)
    const sync = () => {
      if (!capped) {
        wrap.style.removeProperty('max-height')
        return
      }
      // 表头 sticky 在同一个滚动容器里：容器高度 = 表头 + 可见行
      const headHeight = table.tHead?.getBoundingClientRect().height ?? 0
      const rowsHeight = visible.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0)
      wrap.style.maxHeight = Math.ceil(headHeight + rowsHeight + 2) + 'px'
    }

    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(wrap)
    observer.observe(table)
    if (capped) visible.forEach(row => observer.observe(row))
    onCleanup(() => {
      observer.disconnect()
      wrap.style.removeProperty('max-height')
    })
  }, { flush: 'post' })

  return distributionBody
}
