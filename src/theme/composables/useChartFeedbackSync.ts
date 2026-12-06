import { getInstanceByDom } from 'echarts/core'

/**
 * installChartFeedbackSync —— 图表 tooltip 与反馈态同生同灭
 * -------------------------------------------------------------
 * ECharts 的 tooltip 一旦隐藏（自己收起、滚动、点外部），扇区/数据点的高亮
 * 不会自动撤掉。这里统一在全局收口：
 *   1. 给每个新出现的图表实例挂 hideTip → downplay；
 *   2. 页面滚动、点在图表外部时，直接派发 hideTip + downplay。
 *
 * 之前这段逻辑写在 src/main.ts（装配层），现移到 theme 侧，main.ts 只负责调用。
 */
const CHART_SELECTOR = '.distribution-echart, .chart-echart-line, .monitor-chart__echart'
const syncedCharts = new WeakSet<object>()

/** vue-echarts 把实例挂在内部 .echarts-host 上，根节点上没有实例属性 */
const chartOf = (node: HTMLElement) =>
  getInstanceByDom(node) ?? getInstanceByDom(node.querySelector<HTMLElement>('.echarts-host') as HTMLElement)

const dismissChartTooltips = (): void => {
  document.querySelectorAll<HTMLElement>(CHART_SELECTOR).forEach((node) => {
    const chart = chartOf(node)
    if (!chart) return
    chart.dispatchAction({ type: 'hideTip' })
    chart.dispatchAction({ type: 'downplay' })
  })
}

const syncChartFeedback = (): void => {
  document.querySelectorAll<HTMLElement>(CHART_SELECTOR).forEach((node) => {
    const chart = chartOf(node)
    if (!chart || syncedCharts.has(chart)) return
    syncedCharts.add(chart)
    chart.on('hideTip', () => { chart.dispatchAction({ type: 'downplay' }) })
  })
}

export function installChartFeedbackSync(): void {
  syncChartFeedback()
  document.addEventListener('pointerdown', syncChartFeedback, { capture: true, passive: true })
  document.addEventListener('pointermove', syncChartFeedback, { capture: true, passive: true })
  window.addEventListener('scroll', () => { syncChartFeedback(); dismissChartTooltips() }, { capture: true, passive: true })
  // 点/按在图表之外：提示和反馈态一起收起
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Element | null
    if (target?.closest(CHART_SELECTOR)) return
    dismissChartTooltips()
  }, { passive: true })
}
