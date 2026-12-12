<template>
  <div class="flex flex-col gap-3 min-w-0">
    <h3 class="chart-box__title chart-box__title--mb">
      {{ t('dashboard.tokenUsageTrend') }}
    </h3>
    <div v-if="showSkeleton" class="chart-skeleton">
      <span v-for="i in 4" :key="i" class="st-skeleton chart-skeleton__row"></span>
    </div>
    <div v-else-if="trendData.length > 0" class="chart-line">
      <div class="chart-line__legend" role="group" :aria-label="t('dashboard.tokenUsageTrend')">
        <button
          v-for="item in legendItems"
          :key="item.key"
          type="button"
          class="chart-line__legend-item"
          :class="{ 'chart-line__legend-item--off': !selectedSeries[item.key] }"
          :aria-pressed="selectedSeries[item.key]"
          @click="toggleSeries(item.key)"
        >
          <span class="chart-line__legend-dot" :style="{ backgroundColor: item.color }" aria-hidden="true"></span>
          <span class="chart-line__legend-label">{{ item.label }}</span>
        </button>
      </div>
      <div class="chart-line__chart">
        <VChart
          class="chart-echart-line"
          :option="lineOption"
          :autoresize="CHART_AUTORESIZE"
          role="img"
          :aria-label="t('dashboard.tokenUsageTrend')"
        />
      </div>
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
import { useSkeleton } from '@/composables/useSkeleton'
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { themeUpdating } from '@/utils/theme-transition'
import { CHART_AUTORESIZE } from '@/theme/utils/chartAutoresize'
import { use as useECharts } from 'echarts/core'
import { sideTooltipPosition } from './positionTooltip'
import { SERIES_COLORS } from './seriesColors'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import VChart from 'vue-echarts'
import type { TrendDataPoint } from '@/types'

useECharts([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

const { t, n } = useI18n()

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** 折线图入场动画的延迟：盖住首屏其余图表的初始化任务（实测最晚 ~510ms 结束） */
const TREND_ENTRANCE_DELAY = 320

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


/* 系列色与分布图共用同一份固定顺序（见 seriesColors.ts），
   顺序对齐原版趋势图：输入蓝、输出绿、缓存创建琥珀、缓存读取青、缓存命中紫 */
const chartColors = computed(() => ({
  text: chartTokens.value.ink2,
  grid: chartTokens.value.grid,
  input: SERIES_COLORS[0],
  output: SERIES_COLORS[1],
  cacheCreation: SERIES_COLORS[2],
  cacheRead: SERIES_COLORS[10],
  cacheHitRate: SERIES_COLORS[4],
}))

type SeriesKey = 'input' | 'output' | 'cacheCreation' | 'cacheRead' | 'hitRate'

const selectedSeries = reactive<Record<SeriesKey, boolean>>({
  input: true,
  output: true,
  cacheCreation: true,
  cacheRead: true,
  hitRate: true,
})

const legendItems = computed(() => [
  { key: 'input' as const, label: t('dashboard.input'), color: chartColors.value.input },
  { key: 'output' as const, label: t('dashboard.output'), color: chartColors.value.output },
  { key: 'cacheCreation' as const, label: t('usage.cacheCreationTokensLabel'), color: chartColors.value.cacheCreation },
  { key: 'cacheRead' as const, label: t('usage.cacheReadTokensLabel'), color: chartColors.value.cacheRead },
  { key: 'hitRate' as const, label: t('usage.cacheHitRate'), color: chartColors.value.cacheHitRate },
])

function toggleSeries(key: SeriesKey): void {
  selectedSeries[key] = !selectedSeries[key]
}

const toPairs = (values: number[]): Array<[number, number]> => values.map((value, index) => [index, value])

const lineSeries = (
  name: string,
  data: Array<number | null | [number, number]>,
  color: string,
  area = false,
  yAxisIndex = 0,
) => ({
  name,
  type: 'line' as const,
  yAxisIndex,
  data,
  smooth: 0.35,
  showSymbol: true,
  symbol: 'circle' as const,
  symbolSize: 4,
  emphasis: { scale: 1.8 },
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
    grid: { left: 4, right: 8, top: 8, bottom: 2, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
    tooltip: {
      trigger: 'axis',
      triggerOn: 'mousemove|click',
      appendToBody: false,
      confine: false,
      position: sideTooltipPosition,
      className: 'chart-echarts-tooltip',
      backgroundColor: chartTokens.value.ink,
      borderColor: chartTokens.value.border,
      borderWidth: 1,
      padding: 9,
      borderRadius: 8,
      textStyle: { color: chartTokens.value.bg, fontSize: 12 },
      extraCssText: 'box-shadow:var(--st-shadow-2);max-width:calc(100vw - 40px);white-space:normal;',
      axisPointer: { type: 'line', snap: true, lineStyle: { color: chartTokens.value.border, width: 1 } },
      formatter: (params: any) => {
        const items = Array.isArray(params) ? params : [params]
        const index = Math.round(Number(items[0]?.dataIndex ?? 0))
        const point = points[index]
        const rows = items.map((item: any) => {
          const raw = Array.isArray(item.value) ? item.value[1] : item.value
          const value = Number(raw)
          const formatted = item.seriesName === t('usage.cacheHitRate')
            ? formatPercent(value, 1)
            : formatTokens(value)
          return `<div class="chart-echarts-tip__row"><span class="chart-echarts-tip__dot" style="background:${item.color}"></span><span>${escapeHtml(item.seriesName)}: ${escapeHtml(formatted)}</span></div>`
        }).join('')
        const footer = point
          ? `<div class="chart-echarts-tip__footer">${escapeHtml(t('dashboard.actual'))}: $${escapeHtml(formatCost(point.actual_cost))} | ${escapeHtml(t('dashboard.standard'))}: $${escapeHtml(formatCost(point.cost))}</div>`
          : ''
        return `<div class="chart-echarts-body"><p class="chart-echarts-tip__title">${escapeHtml(labels[index] ?? '')}</p>${rows}${footer}</div>`
      },
    },
    xAxis: {
      type: 'value',
      min: 0,
      max: Math.max(1, labels.length - 1),
      minInterval: 1,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: grid } },
      axisLabel: {
        color: text,
        fontSize: 10,
        hideOverlap: true,
        formatter: (value: number) => labels[Math.round(value)] ?? '',
      },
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
      { key: 'input' as const, series: lineSeries(names.input, toPairs(points.map((point) => point.input_tokens)), chartColors.value.input, true) },
      { key: 'output' as const, series: lineSeries(names.output, toPairs(points.map((point) => point.output_tokens)), chartColors.value.output, true) },
      { key: 'cacheCreation' as const, series: lineSeries(names.cacheCreation, toPairs(points.map((point) => point.cache_creation_tokens)), chartColors.value.cacheCreation, true) },
      { key: 'cacheRead' as const, series: lineSeries(names.cacheRead, toPairs(points.map((point) => point.cache_read_tokens)), chartColors.value.cacheRead, true) },
      {
        key: 'hitRate' as const,
        series: {
          ...lineSeries(names.hitRate, toPairs(hitRate), hitColor, false, 1),
          lineStyle: { width: 2, type: 'dashed', color: hitColor },
        },
      },
    ]
      .filter((item) => selectedSeries[item.key])
      // 入场：等其它图的初始化任务跑完再开始画线。
      // 折线图先出现（~180ms）就开画，而后面三张分布图要到 ~440ms / ~510ms 才初始化
      // （各是一次 60~100ms 的任务）—— 两次都压在 1s 的绘制动画上，观感就是「画到一半卡一下」。
      .map((item) => ({ ...item.series, animationDelay: TREND_ENTRANCE_DELAY })),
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
const { showSkeleton } = useSkeleton(computed(() => props.loading ?? false))
</script>

<style scoped>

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
.chart-line { display: flex; flex-direction: column; gap: 8px; position: relative; height: 240px; min-width: 0; }
.chart-line__legend { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; }
.chart-line__legend-item { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; padding: 0; border: 0; background: none; font: inherit; font-size: 11px; color: var(--st-ink-2); cursor: pointer; }
.chart-line__legend-item:hover { color: var(--st-ink); }
.chart-line__legend-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; }
.chart-line__legend-label { text-decoration: none; }
.chart-line__legend-item--off .chart-line__legend-label { color: var(--st-ink-3); text-decoration: line-through; }
.chart-line__legend-item--off .chart-line__legend-dot { opacity: 0.35; }
.chart-line__chart { position: relative; flex: 1; min-height: 0; min-width: 0; overflow: visible; }
.chart-echart-line { width: 100%; height: 100%; overflow: visible; }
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
