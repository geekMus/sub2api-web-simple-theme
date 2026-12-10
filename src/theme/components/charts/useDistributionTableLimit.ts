import { shallowRef, watch } from 'vue'

/**
 * useDistributionTableLimit —— 分布表格的表头/表体同步
 * -------------------------------------------------------------
 * 表头与表体是两张独立的 <table>：
 *   - 表头不滚动，因此纵向滚动条只出现在表体区域，不会盖到表头；
 *   - 表体是唯一的滚动容器（横竖都在这里）。
 *
 * 两张表都用 table-layout: auto，列宽由各自内容决定，而表头文字通常比
 * 数据短，算出来的列宽天然不同 —— 所以这里量出表体每列的实际宽度，
 * 逐列写到表头的单元格上，保证两边逐像素对齐；再把表体的 scrollLeft
 * 同步给表头，横向滚动时表头跟着走。
 *
 * 用法：
 *   const distributionBody = useDistributionTableLimit()
 *   <tbody ref="distributionBody">
 */
export function useDistributionTableLimit() {
  const distributionBody = shallowRef<HTMLTableSectionElement | null>(null)

  watch(distributionBody, (body, _, onCleanup) => {
    if (!body) return
    const bodyTable = body.closest('table') as HTMLTableElement | null
    const scroller = bodyTable?.parentElement as HTMLElement | null
    const wrap = scroller?.parentElement as HTMLElement | null
    if (!bodyTable || !scroller || !wrap) return

    const headInner = wrap.querySelector<HTMLElement>('.distribution-table-head-inner')
    const headTable = headInner?.querySelector('table') as HTMLTableElement | null

    /** 用表体每列的最大宽度作为权威列宽，写到表头对应单元格 */
    const syncColumnWidths = () => {
      if (!headTable || !headInner) return
      const rows = [...bodyTable.querySelectorAll('tbody tr')] as HTMLElement[]
      if (!rows.length) return
      const colCount = rows[0].children.length
      if (!colCount) return

      // 读阶段：先把要用的尺寸一次读完 —— 写样式之前布局是干净的，整批只强制一次重排
      const bodyWidth = bodyTable.getBoundingClientRect().width
      // 每列取所有行里的最大宽度，避免长内容被短行掩盖
      const widths = new Array(colCount).fill(0)
      for (const row of rows) {
        if (row.children.length !== colCount) continue
        for (let i = 0; i < colCount; i++) {
          const w = (row.children[i] as HTMLElement).getBoundingClientRect().width
          if (w > widths[i]) widths[i] = w
        }
      }

      const headCells = [...(headTable.querySelector('thead tr')?.children ?? [])] as HTMLElement[]
      if (headCells.length !== colCount) return

      // 写阶段：一次性写完，中间不再读布局（原来在清空宽度之后才读 bodyTable 宽度，会再强制一次整页重排）
      headTable.style.width = ''
      for (const cell of headCells) cell.style.width = ''
      // 表头表整体宽度跟表体一致，横向滚动范围才对得上
      headTable.style.width = Math.round(bodyWidth) + 'px'
      headCells.forEach((cell, index) => {
        const width = widths[index]
        if (width > 0) cell.style.width = Math.ceil(width) + 'px'
      })
      headInner.scrollLeft = scroller.scrollLeft
    }

    const syncScroll = () => {
      if (!headInner) return
      headInner.scrollLeft = scroller.scrollLeft
    }

    /**
     * 合帧 + 尾随：侧栏收起/展开有 360ms 宽度过渡，期间内容区每帧都在变宽，
     * 逐帧重列一遍纯属浪费（实测一次过渡里分布表要跑 650+ 次 getBoundingClientRect）。
     * 改成「等尺寸停下来 120ms 再测一次」：过渡中允许短暂陈旧，结束后必定是准的。
     * 与 src/theme/utils/chartAutoresize.ts 把图表重算推到过渡之后是同一个思路。
     */
    const SETTLE_DELAY = 120
    let timer = 0
    let frame = 0

    const scheduleSync = (delay: number) => {
      if (timer) clearTimeout(timer)
      timer = window.setTimeout(() => {
        timer = 0
        if (!frame) frame = requestAnimationFrame(() => { frame = 0; syncColumnWidths() })
      }, delay)
    }
    const onResize = () => scheduleSync(SETTLE_DELAY)

    // 首屏：下一帧就同步一次，别让表头先错位一帧
    scheduleSync(0)
    scroller.addEventListener('scroll', syncScroll, { passive: true })
    const observer = new ResizeObserver(onResize)
    observer.observe(scroller)
    observer.observe(bodyTable)

    onCleanup(() => {
      if (timer) clearTimeout(timer)
      if (frame) cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', syncScroll)
      observer.disconnect()
    })
  }, { flush: 'post' })

  return distributionBody
}
