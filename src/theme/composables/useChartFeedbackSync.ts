import { getInstanceByDom } from 'echarts/core'

/**
 * installChartFeedbackSync —— 图表 tooltip 与反馈态同生同灭
 * -------------------------------------------------------------
 * ECharts 的 tooltip 一旦隐藏（自己收起、滚动、点外部），扇区/数据点的高亮
 * 不会自动撤掉。这里统一在全局收口：
 *   1. 给每个新出现的图表实例挂 hideTip → downplay；
 *   2. 页面滚动、点在图表外部时，直接派发 hideTip + downplay。
 *
 * 性能约定：scroll / pointermove 都是高频事件，处理函数里要做
 * document.querySelectorAll，必须用 requestAnimationFrame 合帧，
 * 否则滚动时每帧跑多次全文档查询，会直接拖垮滚动帧率。
 *
 * 行为约定（改这里务必守住）：
 *   - pointermove **只**负责「发现新图表并挂监听」，绝不能收起 tooltip，
 *     否则鼠标悬停时提示会刚出现就被自己的移动事件关掉；
 *   - 只有滚动、以及点在图表之外，才收起 tooltip 与高亮态。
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
  let syncFrame = 0
  let dismissFrame = 0

  /** 合帧：只做「挂监听」，不动 tooltip */
  const scheduleSync = (): void => {
    if (syncFrame) return
    syncFrame = requestAnimationFrame(() => {
      syncFrame = 0
      // 没有图表就什么都不用做（首页、纯表单页都不该为这个监听买单）
      if (!document.querySelector(CHART_SELECTOR)) return
      syncChartFeedback()
    })
  }

  /** 合帧：收起 tooltip 与高亮（仅滚动 / 点图表外部时调用） */
  const scheduleDismiss = (): void => {
    if (dismissFrame) return
    dismissFrame = requestAnimationFrame(() => {
      dismissFrame = 0
      if (!document.querySelector(CHART_SELECTOR)) return
      syncChartFeedback()
      dismissChartTooltips()
    })
  }

  syncChartFeedback()
  document.addEventListener('pointerdown', scheduleSync, { capture: true, passive: true })
  document.addEventListener('pointermove', scheduleSync, { capture: true, passive: true })
  window.addEventListener('scroll', scheduleDismiss, { capture: true, passive: true })
  // 点/按在图表之外：提示和反馈态一起收起
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Element | null
    if (target?.closest(CHART_SELECTOR)) return
    dismissChartTooltips()
  }, { passive: true })
}
