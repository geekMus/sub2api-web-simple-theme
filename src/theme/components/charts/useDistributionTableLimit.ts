import { shallowRef, watch } from 'vue'

export function useDistributionTableLimit(
  visibleRows: () => number | undefined,
  items: () => readonly unknown[],
) {
  const distributionBody = shallowRef<HTMLTableSectionElement | null>(null)

  watch([distributionBody, visibleRows, items], ([body, limit], _, onCleanup) => {
    if (!body || !limit) return
    const table = body.closest('table')
    if (!table) return
    const capped = body.rows.length > limit
    const visible = Array.from(body.rows).slice(0, limit)
    const sync = () => {
      if (capped) {
        const height = visible.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0)
        body.style.maxBlockSize = height + 'px'
      }
      table.style.setProperty('--distribution-scrollbar', (body.offsetWidth - body.clientWidth) + 'px')
    }

    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(body)
    if (capped) visible.forEach(row => observer.observe(row))
    onCleanup(() => {
      observer.disconnect()
      body.style.removeProperty('max-block-size')
      table.style.removeProperty('--distribution-scrollbar')
    })
  }, { flush: 'post' })

  return distributionBody
}
