<template>
  <div class="chart-box">
    <h3 class="chart-box__title chart-box__title--mb">
      {{ t('dashboard.tokenUsageTrend') }}
    </h3>
    <div v-if="loading" class="chart-skeleton">
      <span v-for="i in 4" :key="i" class="st-skeleton chart-skeleton__row"></span>
    </div>
    <div v-else-if="trendData.length > 0" class="chart-line">
      <VChart
        class="chart-echart-line"
        :option="lineOption"
        autoresize
        role="img"
        :aria-label="t('dashboard.tokenUsageTrend')"
      />
    </div>
    <div
      v-else
      class="chart-empty"
    >
      {{ t('dashboard.noDataAvailable') }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { themeUpdating } from '@/utils/theme-transition'
import { use as useECharts } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import VChart from 'vue-echarts'
import type { TrendDataPoint } from '@/types'

useECharts([LineChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer])

const { t, n } = useI18n()

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const themeTick = ref(0)
let themeObserver: MutationObserver | null = null
onMounted(() => {
  if (typeof MutationObserver === 'undefined') return
  themeObserver = new MutationObserver(() => { themeTick.value++ })
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
})
onUnmounted(() => { themeObserver?.disconnect() })

// 颜色来自 src/theme/styles/simple-theme.css；缓存系列使用专用令牌。
const readToken = (name: string, fallback: string): string => {
  void themeTick.value
  if (typeof document === 'undefined') return fallback
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}
const chartTokens = computed(() => ({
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
  cacheRead: readToken('--st-chart-cache-read', '#06b6d4'),
  cacheHitRate: readToken('--st-chart-cache-hit-rate', '#8b5cf6'),
}))

const props = defineProps<{
  trendData: TrendDataPoint[]
  loading?: boolean
}>()

const chartColors = computed(() => ({
  text: chartTokens.value.ink2,
  grid: chartTokens.value.grid,
  input: chartTokens.value.brand,
  output: chartTokens.value.ok,
  cacheCreation: chartTokens.value.warn,
  cacheRead: chartTokens.value.cacheRead,
  cacheHitRate: chartTokens.value.cacheHitRate
}))

const lineSeries = (
  name: string,
  data: Array<number | null>,
  color: string,
  area = false,
  yAxisIndex = 0,
) => ({
  name,
  type: 'line' as const,
  yAxisIndex,
  data,
  smooth: 0.35,
  showSymbol: data.length <= 2,
  symbol: 'circle' as const,
  symbolSize: 4,
  lineStyle: { width: 2, color },
  itemStyle: { color },
  ...(area ? { areaStyle: { color, opacity: 0.1 } } : {}),
})

const lineOption = computed(() => {
  const points = props.trendData
  if (!points.length) return {}
  const labels = points.map((point) => point.date)
  const names = {
    input: t('dashboard.input'),
    output: t('dashboard.output'),
    cacheCreation: t('usage.cacheCreationTokensLabel'),
    cacheRead: t('usage.cacheReadTokensLabel'),
    hitRate: t('usage.cacheHitRate'),
  }
  const hitRate = points.map((point) => {
    const total = point.input_tokens + point.cache_read_tokens + point.cache_creation_tokens
    return total > 0 ? (point.cache_read_tokens / total) * 100 : 0
  })
  const text = chartColors.value.text
  const grid = chartColors.value.grid
  const hitColor = chartColors.value.cacheHitRate
  return {
    animation: !themeUpdating.value,
    grid: { left: 4, right: 8, top: 48, bottom: 2, containLabel: true },
    legend: {
      top: 0,
      left: 'center',
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 12,
      textStyle: { color: text, fontSize: 11 },
      data: [names.input, names.output, names.cacheCreation, names.cacheRead, names.hitRate],
    },
    tooltip: {
      trigger: 'axis',
      triggerOn: 'mousemove|click',
      appendToBody: true,
      className: 'chart-echarts-tooltip',
      backgroundColor: 'transparent',
      borderWidth: 0,
      padding: 0,
      extraCssText: 'box-shadow:none;padding:0;background:transparent;max-width:calc(100vw - 40px);white-space:normal;',
      axisPointer: { type: 'line', lineStyle: { color: chartTokens.value.border, width: 1 } },
      formatter: (params: any) => {
        const items = Array.isArray(params) ? params : [params]
        const index = items[0]?.dataIndex ?? 0
        const point = points[index]
        const rows = items.map((item: any) => {
          const value = Number(item.value)
          const formatted = item.seriesName === names.hitRate
            ? formatPercent(value, 1)
            : formatTokens(value)
          return `<div class="chart-echarts-tip__row"><span class="chart-echarts-tip__dot" style="background:${item.color}"></span><span>${escapeHtml(item.seriesName)}: ${escapeHtml(formatted)}</span></div>`
        }).join('')
        const footer = point
          ? `<div class="chart-echarts-tip__footer">${escapeHtml(t('dashboard.actual'))}: $${escapeHtml(formatCost(point.actual_cost))} | ${escapeHtml(t('dashboard.standard'))}: $${escapeHtml(formatCost(point.cost))}</div>`
          : ''
        return `<div class="chart-echarts-tip"><p class="chart-echarts-tip__title">${escapeHtml(items[0]?.axisValueLabel ?? labels[index])}</p>${rows}${footer}</div>`
      },
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: labels,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: grid } },
      axisLabel: { color: text, fontSize: 10, hideOverlap: true },
      splitLine: { show: false },
    },
    yAxis: [
      {
        type: 'value',
        axisLabel: { color: text, fontSize: 10, formatter: (value: number) => formatTokens(Number(value)) },
        splitLine: { lineStyle: { color: grid } },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      {
        type: 'value',
        min: 0,
        max: 100,
        position: 'right',
        axisLabel: { color: hitColor, fontSize: 10, formatter: (value: number) => formatPercent(Number(value), 0) },
        splitLine: { show: false },
        axisLine: { show: false },
        axisTick: { show: false },
      },
    ],
    series: [
      lineSeries(names.input, points.map((point) => point.input_tokens), chartColors.value.input, true),
      lineSeries(names.output, points.map((point) => point.output_tokens), chartColors.value.output, true),
      lineSeries(names.cacheCreation, points.map((point) => point.cache_creation_tokens), chartColors.value.cacheCreation, true),
      lineSeries(names.cacheRead, points.map((point) => point.cache_read_tokens), chartColors.value.cacheRead, true),
      {
        ...lineSeries(names.hitRate, hitRate, hitColor, false, 1),
        lineStyle: { width: 2, type: 'dashed', color: hitColor },
      },
    ],
  }
})
function formatTokens(value: number): string {
  return n(value, { notation: 'compact', maximumFractionDigits: 2 })
}

function formatPercent(value: number, digits: number): string {
  return n(value / 100, { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits })
}

function formatCost(value: number): string {
  if (value >= 1000) return formatTokens(value)
  const digits = value >= 1 ? 2 : value >= 0.01 ? 3 : 4
  return n(value, { minimumFractionDigits: digits, maximumFractionDigits: digits })
}
</script>

<style scoped>
.chart-box { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.chart-box__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.chart-box__title { margin: 0; font-family: var(--st-font-display); font-size: 0.95rem; font-weight: 600; letter-spacing: -0.02em; color: var(--st-ink); }
.chart-box__title--mb { margin-bottom: 2px; }
.chart-toggle { display: inline-flex; gap: 2px; padding: 3px; border-radius: 999px; border: 1px solid var(--st-line); background: var(--st-bg-soft); }
.chart-tab { height: 26px; padding-inline: 10px; border: 0; border-radius: 999px; background: transparent; font-family: inherit; font-size: 0.75rem; color: var(--st-ink-2); cursor: pointer; transition: background-color var(--st-t) var(--st-ease), color var(--st-t) var(--st-ease); }
.chart-tab:hover { color: var(--st-ink); }
.chart-tab--active { background: var(--st-bg); color: var(--st-ink); box-shadow: var(--st-shadow-1); }
.chart-tab--idle { color: var(--st-ink-2); }
.chart-body { display: flex; flex-direction: column; align-items: center; gap: 16px; min-width: 0; }
.chart-doughnut { width: 100%; max-width: 190px; height: 190px; flex-shrink: 0; }
.chart-tablewrap { width: 100%; min-width: 0; max-height: 220px; overflow: auto; flex: 1; }
.chart-table { width: 100%; border-collapse: collapse; font-size: 0.75rem; }
.chart-table th { padding-bottom: 8px; font-weight: 400; white-space: nowrap; color: var(--st-ink-3); }
.chart-table td { padding: 6px 6px; white-space: nowrap; }
.chart-tr { border-top: 1px solid var(--st-line); }
.chart-tr--click { cursor: pointer; }
.chart-tr--click:hover { background: var(--st-bg-soft); }
.chart-tr--other { background: var(--st-bg-soft); }
.chart-muted { color: var(--st-ink-3); }
.chart-cell { color: var(--st-ink-2); }
.chart-dim { color: var(--st-ink-3); }
.chart-strong { color: var(--st-ink); }
.chart-money { color: var(--st-ok); }
.chart-account { color: var(--st-warn); }
.chart-link { color: var(--st-brand-text); }
.chart-link:hover { text-decoration: underline; }
.chart-state, .chart-empty { display: flex; align-items: center; justify-content: center; height: 190px; font-size: 0.82rem; color: var(--st-ink-3); }
.chart-line { position: relative; height: 220px; min-width: 0; }
.chart-echart-line { width: 100%; height: 100%; }
@media (min-width: 640px) {
  .chart-body { flex-direction: row; gap: 22px; }
  .chart-doughnut { width: 190px; }
}
@media (max-width: 520px) {
  .chart-tab { height: 24px; padding-inline: 8px; font-size: 0.7rem; }
  .chart-table { font-size: 0.7rem; }
}
@media (max-width: 720px) {
  .chart-table thead { display: none; }
  .chart-table, .chart-table tbody, .chart-table tr, .chart-table td { display: block; }
  .chart-table tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 12px; padding: 11px 0; border-top: 1px solid var(--st-line); }
  .chart-table td { padding: 0; text-align: left; white-space: normal; }
  .chart-table td:first-child { grid-column: 1 / -1; margin-bottom: 2px; font-weight: 600; color: var(--st-ink); }
  .chart-table td::before { content: attr(data-label); margin-right: 4px; font-size: 0.75rem; color: var(--st-ink-3); }
  .chart-table td:first-child::before { content: none; }
  .chart-tab { height: 44px; }
}
.chart-skeleton { display: flex; flex-direction: column; gap: 10px; justify-content: center; min-height: 190px; padding: 8px 0; }
.chart-skeleton__row { display: block; height: 14px; border-radius: 999px; }
.chart-skeleton__row:nth-child(1) { width: 62%; }
.chart-skeleton__row:nth-child(2) { width: 88%; }
.chart-skeleton__row:nth-child(3) { width: 74%; }
.chart-skeleton__row:nth-child(4) { width: 52%; }
.chart-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; height: 190px; font-size: 0.82rem; color: var(--st-ink-3); }
.chart-empty::before { content: ""; width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--st-line); background: var(--st-bg-soft); }
</style>
