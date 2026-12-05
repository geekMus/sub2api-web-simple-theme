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
      // 表头 sticky 在同一个滚动容器里：容器高度 = 表头 + 可见行 + 行间距（border-spacing）
      const headHeight = table.tHead?.getBoundingClientRect().height ?? 0
      const rowsHeight = visible.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0)
      const spacing = parseFloat(getComputedStyle(table).borderSpacing.split(' ')[1] ?? '0') || 0
      // 预留横向滚动条的高度，避免最后一行被滚动条压住
      wrap.style.maxHeight = Math.ceil(headHeight + rowsHeight + spacing * (visible.length + 1) + 8) + 'px'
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
