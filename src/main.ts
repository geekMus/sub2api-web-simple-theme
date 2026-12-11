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
import { installChartFeedbackSync } from '@/theme/composables/useChartFeedbackSync'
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
  // 演示站（GitHub Pages live demo）：把 axios 传输层换成浏览器内存实现。
  // 用 import.meta.env 条件 + 动态 import，生产构建里这段不会执行，mock 单独成 chunk 不下载。
  //
  // 先发起下载、稍后再 await：mock 必须早于任何 API 请求安装，但不必串在
  // 语言包前面。这里让它和 locale chunk 同时下载，冷启动少一个串行往返。
  const demoReady = import.meta.env.VITE_DEMO === '1'
    ? import('@/upstream-ext/demo/bootstrap').then(({ installDemo }) => installDemo())
    : Promise.resolve()

  // 语言包下载也不依赖 DOM：先发起，等 mock 装好、首次导航开始时它多半已经回来了。
  const localeReady = initI18n()

  // 演示环境的公开配置由 installDemo() 注入，必须早于 initFromInjectedConfig()。
  // 上面已经和语言包并行下载，这里只等它落地。
  await demoReady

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

  // 注入了公开配置就立刻用真实站点名写标题；没注入则保留 index.html 里的中性标题，
  // 等运行时拉取成功后再由 App.vue 的 watcher 接上（避免先闪一个兜底品牌名）
  if (appStore.siteName) {
    document.title = `${appStore.siteName} - AI API Gateway`
  }
  updateFavicon(appStore.siteLogo)

  router.afterEach((to, from, failure) => {
    if (!failure && from.meta.requiresAdmin && !to.meta.requiresAdmin) syncStoredThemePreference()
  })
  // 路由 chunk 与语言包并行：app.use(router) 立刻发起首次导航（下载页面 chunk），
  // 与上面已经开始的 locale 下载同时进行，挂载前两者都必须就绪。
  app.use(router)
  app.use(i18n)

  // 等待路由器完成初始导航后再挂载，避免竞态条件导致的空白渲染
  await Promise.all([localeReady, router.isReady()])
  app.mount('#app')

  installChartFeedbackSync()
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
