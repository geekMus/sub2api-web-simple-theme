import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import i18n, { initI18n } from './i18n'
import { useAppStore } from '@/stores/app'
import { updateFavicon } from '@/utils/branding'
import { installAttribution } from '@/utils/attribution'
import { isIOSDevice } from '@/utils/device'
import { initializeTheme, syncStoredThemePreference } from '@/utils/theme-transition'
import { getInstanceByDom } from 'echarts/core'
import '@fontsource-variable/inter'
import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/jetbrains-mono'
import './style.css'
import '@/theme/styles/simple-theme.css'
import '@/theme/styles/simple-theme-compat.css'
// 滚动条：用户端唯一实现见 theme/styles/scrollbar.css（check:scrollbars 守卫）
import '@/theme/styles/scrollbar.css'
import '@/theme/styles/user-dialog.css'

function initIOSViewportZoomFix() {
  // iOS Safari 在输入框字号小于 16px 时聚焦会自动放大页面，且失焦后不会恢复。
  // 限制 maximum-scale 可阻止该行为；iOS 10+ 用户仍可双指手动缩放，不影响可访问性。
  // 仅在 iOS 设备上注入，避免影响 Android Chrome 的手动缩放能力。
  if (!isIOSDevice()) return

  const viewport = document.querySelector('meta[name="viewport"]')
  if (!viewport) return

  const content = viewport.getAttribute('content') || ''
  if (/maximum-scale/i.test(content)) return
  viewport.setAttribute('content', `${content}, maximum-scale=1.0`)
}

async function bootstrap() {
  // 隐形版权信息：window 只读归属对象 + 控制台启动 banner（源码仓库 / 许可证 / 上游署名）
  installAttribution()

  // Apply theme class globally before app mount to keep all routes consistent.
  initializeTheme()
  initIOSViewportZoomFix()

  const app = createApp(App)
  // 组件树内的未捕获异常：记录日志，不打断已渲染的页面。
  app.config.errorHandler = (error, _instance, info) => {
    console.error('[vue] 组件未捕获异常（' + info + '）', error)
  }
  const pinia = createPinia()
  app.use(pinia)

  // Initialize settings from injected config BEFORE mounting (prevents flash)
  // This must happen after pinia is installed but before router and i18n
  const appStore = useAppStore()
  appStore.initFromInjectedConfig()

  // Set document title immediately after config is loaded
  if (appStore.siteName && appStore.siteName !== 'Sub2API') {
    document.title = `${appStore.siteName} - AI API Gateway`
  }
  updateFavicon(appStore.siteLogo)

  await initI18n()

  router.afterEach((to, from, failure) => {
    if (!failure && from.meta.requiresAdmin && !to.meta.requiresAdmin) syncStoredThemePreference()
  })
  app.use(router)
  app.use(i18n)

  // 等待路由器完成初始导航后再挂载，避免竞态条件导致的空白渲染
  await router.isReady()
  app.mount('#app')

  // ECharts 的 tooltip 与扇区高亮必须同生同灭：
  // 直接对实例派发 hideTip + downplay，避免只藏了 DOM 浮层、反馈态还留着。
  const CHART_SELECTOR = '.distribution-echart, .chart-echart-line, .monitor-chart__echart'
  const syncedCharts = new WeakSet<object>()

  // vue-echarts 把实例挂在内部 .echarts-host 上，根节点上没有实例属性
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

  // 提示一旦隐藏，扇区/数据点高亮必须同步撤掉（ECharts 默认不会）。
  const syncChartFeedback = (): void => {
    document.querySelectorAll<HTMLElement>(CHART_SELECTOR).forEach((node) => {
      const chart = chartOf(node)
      if (!chart || syncedCharts.has(chart)) return
      syncedCharts.add(chart)
      chart.on('hideTip', () => { chart.dispatchAction({ type: 'downplay' }) })
      let pending = 0
      const observer = new MutationObserver(() => {
        if (pending) return
        pending = requestAnimationFrame(() => {
          pending = 0
          const tip = node.querySelector<HTMLElement>('.chart-echarts-tooltip')
          if (!tip) return
          // ECharts 隐藏 tooltip 时可能用 visibility/opacity 而不是 display:none
          const style = getComputedStyle(tip)
          if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
            chart.dispatchAction({ type: 'downplay' })
          }
        })
      })
      observer.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] })
    })
  }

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

/** 启动失败时的最小兜底页：避免 #app 空白导致白屏且用户拿不到任何信息。 */
function renderBootError(error: unknown): void {
  const root = document.getElementById('app')
  const message = error instanceof Error ? error.stack || error.message : String(error)
  console.error('[bootstrap] 应用初始化失败', error)
  if (!root) return
  const zh = (navigator.language || '').toLowerCase().startsWith('zh')
  const box = document.createElement('div')
  box.setAttribute('role', 'alert')
  box.style.cssText =
    'max-width:640px;margin:12vh auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;font:14px/1.7 system-ui,sans-serif;color:#111827;background:#fff'
  const title = document.createElement('h1')
  title.textContent = zh ? '页面加载失败' : 'Page failed to load'
  title.style.cssText = 'margin:0 0 8px;font-size:18px'
  const hint = document.createElement('p')
  hint.textContent = zh
    ? '请刷新页面重试；若持续失败，请把下面的错误信息反馈给管理员。'
    : 'Please refresh the page. If it keeps failing, report the error below to the administrator.'
  const detail = document.createElement('pre')
  detail.textContent = message
  detail.style.cssText =
    'margin:12px 0 0;padding:12px;overflow:auto;border-radius:8px;background:#f3f4f6;font-size:12px;white-space:pre-wrap;word-break:break-all'
  box.append(title, hint, detail)
  root.replaceChildren(box)
}

// 未处理的 Promise 拒绝只记录，不阻止浏览器默认行为，便于排查启动阶段问题。
window.addEventListener('unhandledrejection', (event) => {
  console.error('[bootstrap] 未处理的 Promise 拒绝', event.reason)
})

bootstrap().catch((error) => renderBootError(error))
