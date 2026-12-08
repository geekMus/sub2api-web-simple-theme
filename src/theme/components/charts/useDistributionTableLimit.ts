import { shallowRef, watch } from 'vue'

/**
 * useDistributionTableLimit —— 分布表格的表头/表体同步
 * -------------------------------------------------------------
 * 表头与表体是两张独立的 <table>（表头不纵向滚动，滚动条不会伸进表头）。
 *
 * 两张表都是 table-layout: auto，列宽由各自内容决定 —— 但表头文字通常比
 * 数据短（"模型" vs "gpt-4o-..."），算出来的列宽天然不同，必须让表头
 * **采用表体的列宽**，否则横向滚动时列与表头完全对不上。
 *
 * 这里做两件事：
 *   1. 量出表体每列的实际宽度，写到表头对应 <th> 上（含 <col> 时写 col）；
 *   2. 把表体的 scrollLeft 同步给表头容器。
 *
 * 用法：
 *   const distributionBody = useDistributionTableLimit()
 *   <tbody ref="distributionBody">
 */
export function useDistributionTableLimit() {
  const distributionBody = shallowRef<HTMLTableSectionElement | null>(null)

  watch(distributionBody, (body, _, onCleanup) => {
    if (!body) return
    const bodyTable = body.closest('table')
    // 内层是滚动容器，外层包住表头 + 表体
    const scroller = bodyTable?.parentElement as HTMLElement | null
    const wrap = scroller?.parentElement as HTMLElement | null
    if (!bodyTable || !scroller || !wrap) return

    const headInner = wrap.querySelector<HTMLElement>('.distribution-table-head-inner')
    const headTable = headInner?.querySelector('table') as HTMLTableElement | null

    /**
     * 用表体首行的单元格宽度作为权威列宽，逐列写到表头。
     * 表头 <th> 与表体 <td> 数量一致（都是同一份列定义），按下标一一对应。
     */
    const syncColumnWidths = () => {
      if (!headTable) return
      const firstRow = bodyTable.querySelector('tbody tr')
      if (!firstRow) return
      const bodyCells = [...firstRow.children] as HTMLElement[]
      const headCells = [...(headTable.querySelector('thead tr')?.children ?? [])] as HTMLElement[]
      if (!bodyCells.length || bodyCells.length !== headCells.length) return

      // 先清掉上一轮写死的宽度，否则内容变化后列宽不会重新分配
      for (const cell of headCells) cell.style.width = ''

      const widths = bodyCells.map((cell) => cell.getBoundingClientRect().width)
      headCells.forEach((cell, index) => {
        const width = widths[index]
        if (width > 0) cell.style.width = width + 'px'
      })
    }

    /** 表体横向滚动 → 表头跟着滚 */
    const syncScroll = () => {
      if (headInner) headInner.scrollLeft = scroller.scrollLeft
    }

    const syncAll = () => {
      syncColumnWidths()
      syncScroll()
    }

    syncAll()
    scroller.addEventListener('scroll', syncScroll, { passive: true })
    // 列宽会随数据/字号/容器宽度变化，用 ResizeObserver 持续校准
    const observer = new ResizeObserver(syncAll)
    observer.observe(scroller)
    observer.observe(bodyTable)
    if (headInner) observer.observe(headInner)

    onCleanup(() => {
      scroller.removeEventListener('scroll', syncScroll)
      observer.disconnect()
      if (headTable) {
        for (const cell of headTable.querySelectorAll('thead tr > *')) {
          (cell as HTMLElement).style.width = ''
        }
      }
    })
  }, { flush: 'post' })

  return distributionBody
}
