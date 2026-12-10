/**
 * installChartFeedbackSync —— 图表 tooltip 与反馈态同生同灭
 * -------------------------------------------------------------
 * ECharts 的 tooltip 一旦隐藏（自己收起、滚动、点外部），扇区/数据点的高亮
 * 不会自动撤掉。这里统一在全局收口：
 *   1. 给每个新出现的图表实例挂 hideTip → downplay；
 *   2. 页面滚动、点在图表外部时，直接派发 hideTip + downplay。
 *
 * echarts 必须按需加载：这个模块由 main.ts 在启动时安装（全局监听），静态 import
 * 会把整个图表运行时挂进入口依赖图 —— 实测登录页因此下载了 253KB（gzip）的 echarts，
 * 而它一个图表都没有。现在只有 DOM 里真的出现图表时才 import('echarts/core')。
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
type EChartsCore = typeof import('echarts/core')

const CHART_SELECTOR = '.distribution-echart, .chart-echart-line, .monitor-chart__echart'
const syncedCharts = new WeakSet<object>()

let echartsCore: EChartsCore | null = null
let echartsRequest: Promise<EChartsCore | null> | null = null

/** 只有真的用到图表时才去拉 echarts；拉失败就当没有图表，不影响页面 */
function loadEChartsCore(): Promise<EChartsCore | null> {
  if (echartsCore) return Promise.resolve(echartsCore)
  if (!echartsRequest) {
    echartsRequest = import('echarts/core')
      .then((mod) => {
        echartsCore = mod
        return mod
      })
      .catch(() => null)
  }
  return echartsRequest
}

/** vue-echarts 把实例挂在内部 .echarts-host 上，根节点上没有实例属性 */
function chartOf(core: EChartsCore, node: HTMLElement) {
  return core.getInstanceByDom(node) ?? core.getInstanceByDom(node.querySelector<HTMLElement>('.echarts-host') as HTMLElement)
}

async function dismissChartTooltips(): Promise<void> {
  const nodes = document.querySelectorAll<HTMLElement>(CHART_SELECTOR)
  if (!nodes.length) return
  const core = await loadEChartsCore()
  if (!core) return
  nodes.forEach((node) => {
    const chart = chartOf(core, node)
    if (!chart) return
    chart.dispatchAction({ type: 'hideTip' })
    chart.dispatchAction({ type: 'downplay' })
  })
}

async function syncChartFeedback(): Promise<void> {
  const nodes = document.querySelectorAll<HTMLElement>(CHART_SELECTOR)
  if (!nodes.length) return
  const core = await loadEChartsCore()
  if (!core) return
  nodes.forEach((node) => {
    const chart = chartOf(core, node)
    if (!chart || syncedCharts.has(chart)) return
    syncedCharts.add(chart)
    chart.on('hideTip', () => { chart.dispatchAction({ type: 'downplay' }) })
  })
}

/** 首屏就是图表页的路由：这些页上 echarts 无论如何都要用，值得开局就求值 */
const CHART_ROUTES = new Set(['/usage', '/dashboard', '/monitor'])

/**
 * 首屏就是图表页时，趁早把 echarts 的求值做掉。
 *
 * echarts 的模块求值是一次 100~150ms 的任务。它由图表组件静态 import，求值只能等
 * 路由 chunk 到达之后 —— 在限速网络下正好落在 TBT 窗口里（实测该任务阻塞 93.9ms、
 * 占冷加载总阻塞的三分之一）。首屏就是图表页时提前 import 一次，求值就与首屏加载
 * 重叠：同一份数据实测阻塞合计 264.9 → 189ms、该任务 93.9 → 35.9ms。
 * 非图表页（登录、密钥、个人资料…）不受影响，仍然完全不下这个包。
 */
function warmChartRuntimeOnChartRoute(): void {
  if (typeof location === 'undefined') return
  const path = location.pathname.replace(/\/+$/, '') || '/'
  if (!CHART_ROUTES.has(path)) return
  void loadEChartsCore()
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
      void syncChartFeedback()
    })
  }

  /** 合帧：收起 tooltip 与高亮（仅滚动 / 点图表外部时调用） */
  const scheduleDismiss = (): void => {
    if (dismissFrame) return
    dismissFrame = requestAnimationFrame(() => {
      dismissFrame = 0
      if (!document.querySelector(CHART_SELECTOR)) return
      void syncChartFeedback()
      void dismissChartTooltips()
    })
  }

  warmChartRuntimeOnChartRoute()
  void syncChartFeedback()
  document.addEventListener('pointerdown', scheduleSync, { capture: true, passive: true })
  document.addEventListener('pointermove', scheduleSync, { capture: true, passive: true })
  window.addEventListener('scroll', scheduleDismiss, { capture: true, passive: true })
  // 点/按在图表之外：提示和反馈态一起收起
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Element | null
    if (target?.closest(CHART_SELECTOR)) return
    void dismissChartTooltips()
  }, { passive: true })
}
