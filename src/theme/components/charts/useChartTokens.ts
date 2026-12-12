/**
 * useChartTokens —— 图表主题令牌
 * -------------------------------------------------------------
 * 三张分布图都要把 CSS 变量读成 ECharts 用的颜色，并且跟着亮/暗切换重算。
 * 原先每张图各挂一个 MutationObserver、各写一份 readToken，这里收成一份。
 *
 * 用法：
 *   const { chartTokens } = useChartTokens()
 *   <span :style="{ color: chartTokens.brand }" />
 */
import { computed, onMounted, onUnmounted, ref } from 'vue'

export interface ChartTokens {
  text: string
  grid: string
  border: string
  ink: string
  ink2: string
  ink3: string
  bg: string
  brand: string
  brandText: string
  ok: string
  warn: string
  danger: string
}

export function useChartTokens() {
  // 主题切换是给 <html> 加/去 .dark，令牌值随之变化，用 MutationObserver 触发重算
  const themeTick = ref(0)
  let observer: MutationObserver | null = null

  onMounted(() => {
    if (typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(() => { themeTick.value++ })
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    }
  })
  onUnmounted(() => {
    observer?.disconnect()
  })

  // 颜色全部来自 simple-theme.css 的设计令牌，fallback 与令牌取值保持一致
  const readToken = (name: string, fallback: string): string => {
    void themeTick.value
    if (typeof document === 'undefined') return fallback
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
  }

  const chartTokens = computed<ChartTokens>(() => ({
    text: readToken('--st-ink-2', '#55565c'),
    grid: readToken('--st-line', '#e6e6e8'),
    border: readToken('--st-line-2', '#d2d2d6'),
    ink: readToken('--st-ink', '#060607'),
    bg: readToken('--st-bg', '#ffffff'),
    brand: readToken('--st-chart-1', '#c9f24a'),
    brandText: readToken('--st-brand-text', '#5c7a00'),
    ok: readToken('--st-ok', '#16a34a'),
    warn: readToken('--st-warn', '#b45309'),
    danger: readToken('--st-danger', '#dc2626'),
    ink2: readToken('--st-ink-2', '#55565c'),
    ink3: readToken('--st-ink-3', '#8a8b92'),
  }))

  return { chartTokens }
}
