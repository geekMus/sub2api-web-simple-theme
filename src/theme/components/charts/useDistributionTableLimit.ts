import { shallowRef, watch } from 'vue'

export function useDistributionTableLimit(
  visibleRows: () => number | undefined,
  items: () => readonly unknown[],
) {
  const distributionBody = shallowRef<HTMLTableSectionElement | null>(null)

  watch([distributionBody, visibleRows, items], ([body, limit], _, onCleanup) => {
    if (!body || !limit) return
    const table = body.closest('table')
    // 内层才是滚动容器，外层负责盖住表头那一段滚动条
    const scroller = table?.parentElement as HTMLElement | null
    const wrap = scroller?.parentElement as HTMLElement | null
    if (!table || !scroller || !wrap) return
    const capped = body.rows.length > limit
    const visible = Array.from(body.rows).slice(0, limit)
    const sync = () => {
      const headHeight = table.tHead?.getBoundingClientRect().height ?? 0
      if (capped) {
        // 容器高度 = 表头 + 可见行 + 行间距（border-spacing）+ 横向滚动条预留
        const rowsHeight = visible.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0)
        const spacing = parseFloat(getComputedStyle(table).borderSpacing.split(' ')[1] ?? '0') || 0
        scroller.style.maxHeight =
          Math.ceil(headHeight + rowsHeight + spacing * (visible.length + 1) + 8) + 'px'
      } else {
        scroller.style.removeProperty('max-height')
      }
      wrap.style.setProperty('--distribution-head-h', Math.ceil(headHeight) + 'px')
      wrap.style.setProperty(
        '--distribution-scrollbar',
        Math.max(0, scroller.offsetWidth - scroller.clientWidth) + 'px',
      )
    }

    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(scroller)
    observer.observe(table)
    if (capped) visible.forEach(row => observer.observe(row))
    onCleanup(() => {
      observer.disconnect()
      scroller.style.removeProperty('max-height')
      wrap.style.removeProperty('--distribution-head-h')
      wrap.style.removeProperty('--distribution-scrollbar')
    })
  }, { flush: 'post' })

  return distributionBody
}
