<template>
  <section
    class="card monitor-chart flex min-h-[360px] flex-col overflow-hidden !rounded-3xl !border-0 !p-6 shadow-sm ring-1 ring-line"
  >
    <div class="card-header mb-4 flex shrink-0 flex-wrap items-start justify-between gap-3 !border-0 !p-0">
      <div class="min-w-0">
        <h2 class="monitor-chart__title flex items-center gap-2 text-sm font-bold">
          <span class="monitor-chart__icon inline-flex h-4 w-4" aria-hidden="true">
            <Icon name="chart" size="sm" />
          </span>
          {{ t('channelMonitorV2.chart.title') }}
        </h2>
        <p class="monitor-chart__sub mt-0.5 text-xs">
          {{ t('channelMonitorV2.chart.description') }}
        </p>
      </div>
      <div class="monitor-chart__sub flex w-full min-w-0 flex-wrap items-center justify-end gap-2 text-xs sm:w-auto">
        <span class="flex shrink-0 items-center gap-1">
          <span class="h-2 w-2 rounded-full" :style="{ backgroundColor: 'var(--st-danger)' }"></span>{{ t('channelMonitorV2.chart.errorLegend') }}
        </span>
        <span class="flex shrink-0 items-center gap-1">
          <span class="h-2 w-2 rounded-full" :style="{ backgroundColor: 'var(--st-ok)' }"></span>{{ t('channelMonitorV2.chart.cacheLegend') }}
        </span>
        <span class="flex shrink-0 items-center gap-1">
          <span class="h-2 w-2 rounded-full" :style="{ backgroundColor: 'var(--st-chart-cache-read)' }"></span>{{ t('channelMonitorV2.chart.ttftLegend') }}
        </span>
        <span class="badge badge-gray shrink-0">{{ bucketLabel }}</span>
        <span class="hidden text-[11px] sm:inline">{{ t('channelMonitorV2.wheelZoomModifier') }}</span>
        <button
          type="button"
          class="monitor-chart__reset inline-flex shrink-0 items-center rounded-lg px-2 py-1 text-[11px] font-semibold disabled:opacity-50"
          :disabled="!zoomed"
          @click="resetChartZoom"
        >
          {{ t('channelMonitorV2.chart.resetZoom') }}
        </button>
      </div>
    </div>
    <div class="card-body min-h-0 flex-1 !p-0">
      <div v-if="loading" class="flex h-[280px] items-center justify-center sm:h-[300px]">
        <div class="monitor-chart__sub animate-pulse text-sm">{{ t('common.loading') }}</div>
      </div>
      <div
        v-else-if="visibleTrend.length > 0"
        ref="chartRef"
        class="monitor-chart__echart h-[280px] sm:h-[300px]"
        @wheel="onChartWheel"
      >
        <VChart class="w-full h-full" :option="chartOption" :autoresize="CHART_AUTORESIZE" role="img" :aria-label="t('channelMonitorV2.chart.title')" />
      </div>
      <div v-else class="flex h-[280px] items-center justify-center sm:h-[300px]">
        <EmptyState
          :title="t('channelMonitorV2.chart.emptyTitle')"
          :description="t('channelMonitorV2.empty.description')"
        />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { use as useECharts } from 'echarts/core'
import { CHART_AUTORESIZE } from '@/theme/utils/chartAutoresize'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import VChart from 'vue-echarts'
import EmptyState from '@/theme/components/common/EmptyState.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import type { MonitorCoverage, MonitorMetric, MonitorHealth } from '@/api/channelMonitorV2'
import { formatMonitorMs, formatMonitorPercent } from '@/theme/components/monitor/monitorFormat'
import {
  applyWheelZoom,
  clientXRatio,
  isZoomed,
  resetZoom,
  sliceByZoom,
  type ZoomState,
} from '@/theme/components/monitor/monitorZoom'

useECharts([LineChart, GridComponent, TooltipComponent, CanvasRenderer])
const { t, locale } = useI18n()

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const props = defineProps<{
  trend: Array<{ bucket_start: string; metrics: MonitorMetric; health: MonitorHealth }>
  coverage: MonitorCoverage | null
  loading?: boolean
}>()

const chartRef = ref<HTMLElement | null>(null)
const zoom = ref<ZoomState>(resetZoom())
const zoomed = computed(() => isZoomed(zoom.value))

const themeTick = ref(0)
let themeObserver: MutationObserver | null = null
onMounted(() => {
  if (typeof MutationObserver === 'undefined') return
  themeObserver = new MutationObserver(() => { themeTick.value++ })
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
})
onUnmounted(() => { themeObserver?.disconnect() })

const readToken = (name: string, fallback: string): string => {
  void themeTick.value
  if (typeof document === 'undefined') return fallback
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

const chartPalette = computed(() => ({
  text: readToken('--st-ink-2', '#55565c'),
  grid: readToken('--st-line', '#e6e6e8'),
  border: readToken('--st-line-2', '#d2d2d6'),
  danger: readToken('--st-danger', '#dc2626'),
  ok: readToken('--st-ok', '#16a34a'),
  ttft: readToken('--st-chart-cache-read', '#06b6d4'),
}))

const bucketLabel = computed(() => {
  const seconds = props.coverage?.bucket_seconds || 60
  const minutes = seconds / 60
  if (minutes < 60) return t('channelMonitorV2.bucket.minutes', { count: minutes })
  const hours = minutes / 60
  if (hours < 24) return t('channelMonitorV2.bucket.hours', { count: hours })
  return t('channelMonitorV2.bucket.days', { count: hours / 24 })
})

const chartOption = computed(() => {
  const points = visibleTrend.value
  if (!points.length) return {}
  const labels = points.map((point) =>
    new Intl.DateTimeFormat(locale.value || undefined, {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(point.bucket_start))
  )
  const palette = chartPalette.value
  const names = {
    error: t('channelMonitorV2.chart.errorDataset'),
    cache: t('channelMonitorV2.chart.cacheDataset'),
    ttft: t('channelMonitorV2.chart.ttftDataset'),
  }
  const errorRates = smoothTrend(points.map((point) => (point.metrics.error_rate || 0) * 100))
  const cacheRates = smoothTrend(points.map((point) => (point.metrics.cache_rate || 0) * 100))
  const ttftP50 = smoothTrend(points.map((point) => point.metrics.ttft?.p50_ms ?? null))
  const line = (name: string, data: Array<number | null>, color: string, area = false) => ({
    name,
    type: 'line' as const,
    data,
    smooth: 0.4,
    showSymbol: false,
    symbol: 'circle' as const,
    symbolSize: 4,
    lineStyle: { width: 2, color },
    itemStyle: { color },
    connectNulls: true,
    ...(area ? { areaStyle: { color, opacity: 0.1 } } : {}),
  })
  return {
    animation: true,
    grid: { left: 4, right: 4, top: 8, bottom: 2, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
    tooltip: {
      trigger: 'axis',
      triggerOn: 'mousemove|click',
      appendToBody: false,
      confine: true,
      className: 'chart-echarts-tooltip',
      backgroundColor: 'transparent',
      borderWidth: 0,
      padding: 0,
      extraCssText: 'box-shadow:none;padding:0;background:transparent;max-width:calc(100vw - 40px);white-space:normal;',
      axisPointer: { type: 'line', lineStyle: { color: palette.border, width: 1 } },
      formatter: (params: any) => {
        const items = Array.isArray(params) ? params : [params]
        const rows = items.map((item: any) => {
          const value = Number(item.value)
          const formatted = item.seriesName === names.error || item.seriesName === names.cache
            ? formatMonitorPercent(value / 100)
            : formatMonitorMs(value)
          return `<div class="chart-echarts-tip__row"><span class="chart-echarts-tip__dot" style="background:${item.color}"></span><span>${escapeHtml(item.seriesName)}: ${escapeHtml(formatted)}</span></div>`
        }).join('')
        return `<div class="chart-echarts-tip"><p class="chart-echarts-tip__title">${escapeHtml(items[0]?.axisValueLabel ?? '')}</p>${rows}</div>`
      },
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: labels,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: palette.grid } },
      axisLabel: { color: palette.text, fontSize: 10, hideOverlap: true },
      splitLine: { show: false },
    },
    yAxis: [
      {
        type: 'value',
        name: t('channelMonitorV2.chart.percentAxis'),
        min: 0,
        max: 100,
        nameTextStyle: { color: palette.text, fontSize: 10 },
        axisLabel: { color: palette.text, fontSize: 10, formatter: '{value}%' },
        splitLine: { lineStyle: { color: palette.grid, type: 'dashed' } },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      {
        type: 'value',
        name: t('channelMonitorV2.metrics.ttftP50'),
        position: 'right',
        nameTextStyle: { color: palette.ttft, fontSize: 10 },
        axisLabel: { color: palette.ttft, fontSize: 10, formatter: (value: number) => formatMonitorMs(Number(value)) },
        splitLine: { show: false },
        axisLine: { show: false },
        axisTick: { show: false },
      },
    ],
    series: [
      line(names.error, errorRates, palette.danger, true),
      line(names.cache, cacheRates, palette.ok),
      line(names.ttft, ttftP50, palette.ttft),
    ],
  }
})

/** Window the series by zoom state around the cursor — not always the last N points. */
const visibleTrend = computed(() => sliceByZoom(props.trend || [], zoom.value))

function onChartWheel(event: WheelEvent) {
  if (!event.altKey) return
  event.preventDefault()
  const ratio = clientXRatio(event.clientX, chartRef.value)
  zoom.value = applyWheelZoom(zoom.value, event, ratio)
}

function resetChartZoom() {
  zoom.value = resetZoom()
}

watch(() => props.trend, () => {
  zoom.value = resetZoom()
})

function smoothTrend(values: Array<number | null>): Array<number | null> {
  if (values.length <= 2) return values
  return values.map((value, index) => {
    if (value == null) return null
    const neighbors = values.slice(Math.max(0, index - 1), Math.min(values.length, index + 2))
      .filter((item): item is number => item != null)
    if (!neighbors.length) return value
    return neighbors.reduce((sum, item) => sum + item, 0) / neighbors.length
  })
}

</script>

<style scoped>
.monitor-chart {
  background: var(--st-bg) !important;
  border: 1px solid var(--st-line) !important;
  box-shadow: none !important;
}
.monitor-chart__title { color: var(--st-ink); }
.monitor-chart__icon { color: var(--st-brand-text); }
.monitor-chart__sub { color: var(--st-ink-3) !important; }
.monitor-chart__reset {
  border: 1px solid var(--st-line);
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
}
.monitor-chart__reset:hover { border-color: var(--st-line-2); color: var(--st-ink); }

</style>
