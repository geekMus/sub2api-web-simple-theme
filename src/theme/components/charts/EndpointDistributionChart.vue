<template>
  <DistributionPanel
    :title="title || t('usage.endpointDistribution')"
    :loading="showSkeleton"
    :skeleton-widths="[62, 88, 54]"
    :empty="displayStats.length === 0"
    empty-variant="compact"
    :empty-text="t('admin.dashboard.noDataAvailable')"
  >
    <template #actions>
      <SegmentedControl v-if="showMetricToggle" :model-value="metric" size="compact"
        :options="[{ value: 'tokens', label: t('admin.dashboard.metricTokens') }, { value: 'actual_cost', label: t('admin.dashboard.metricActualCost') }]"
        :label="t('admin.dashboard.metricTokens') + ' / ' + t('admin.dashboard.metricActualCost')"
        @update:model-value="value => emit('update:metric', value)" />
    </template>

    <div v-if="displayStats.length > 0" class="distribution-layout">
      <div class="distribution-ring">
        <VChart
          class="distribution-echart"
          :option="donutOption"
          :autoresize="CHART_AUTORESIZE"
          role="img"
          :aria-label="title || t('usage.endpointDistribution')"
        />
      </div>
      <DistributionTable :columns="columns" :visible-rows="visibleRows" :label="title || t('usage.endpointDistribution')">
              <tr v-for="item in displayStats" :key="item.endpoint" class="distribution-row">
                <td class="font-medium chart-strong" :title="item.endpoint">
                  <span class="distribution-series">
                    <span class="distribution-series__dot" :style="{ backgroundColor: seriesColor(item.endpoint) }" aria-hidden="true"></span>
                    <span class="distribution-series__name">{{ item.endpoint }}</span>
                  </span>
                </td>
                <td class="chart-cell">{{ formatNumber(item.requests) }}</td>
                <td class="chart-cell">{{ formatTokens(item.total_tokens) }}</td>
                <td class="chart-money">${{ formatCost(item.actual_cost) }}</td>
                <td class="chart-dim">${{ formatCost(item.cost) }}</td>
              </tr>
      </DistributionTable>
    </div>
  </DistributionPanel>
</template>

<script setup lang="ts">
import { useSkeleton } from '@/composables/useSkeleton'
import SegmentedControl from '@/theme/components/common/SegmentedControl.vue'
import DistributionPanel from './DistributionPanel.vue'
import DistributionTable from './DistributionTable.vue'
import { createSeriesColorMap } from './seriesColors'
import { sideTooltipPosition } from './positionTooltip'
import { CHART_AUTORESIZE } from '@/theme/utils/chartAutoresize'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { themeUpdating } from '@/utils/theme-transition'
import { use as useECharts } from 'echarts/core'
import { PieChart } from 'echarts/charts'
import { TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import VChart from 'vue-echarts'
import type { EndpointStat } from '@/types'

useECharts([PieChart, TooltipComponent, CanvasRenderer])

const { t } = useI18n()

type DistributionMetric = 'tokens' | 'actual_cost'

const props = withDefaults(defineProps<{
  endpointStats: EndpointStat[]
  loading?: boolean
  visibleRows?: number
  title?: string
  metric?: DistributionMetric
  showMetricToggle?: boolean
}>(), {
  loading: false,
  metric: 'tokens',
  showMetricToggle: false,
})

const emit = defineEmits<{
  'update:metric': [value: DistributionMetric]
}>()

const themeTick = ref(0)
let themeObserver: MutationObserver | null = null

onMounted(() => {
  if (typeof MutationObserver !== 'undefined') {
    themeObserver = new MutationObserver(() => { themeTick.value++ })
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  }
})
onUnmounted(() => {
  themeObserver?.disconnect()
})

const columns = computed(() => [
  { label: t('usage.endpoint') },
  { label: t('admin.dashboard.requests') },
  { label: t('admin.dashboard.tokens') },
  { label: t('admin.dashboard.actual') },
  { label: t('admin.dashboard.standard') },
])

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
}))

const toFiniteNumber = (value: unknown): number => {
  const numberValue = Number(value)
  return Number.isFinite(numberValue) ? numberValue : 0
}

const displayStats = computed(() => {
  if (!props.endpointStats?.length) return []
  const key = props.metric === 'actual_cost' ? 'actual_cost' : 'total_tokens'
  return [...props.endpointStats].sort((a, b) => toFiniteNumber(b[key]) - toFiniteNumber(a[key]))
})


const seriesColorMap = computed(() =>
  createSeriesColorMap(displayStats.value.map((item) => item.endpoint), chartTokens.value),
)
function seriesColor(name: string) {
  return seriesColorMap.value.get(name) ?? chartTokens.value.ink3
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function tooltipHtml(title: string, color: string, value: number, total: number, asCost: boolean): string {
  const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : '0.0'
  const formatted = asCost ? `$${formatCost(value)}` : formatTokens(value)
  return [
    '<div class="chart-echarts-tip">',
    `<p class="chart-echarts-tip__title">${escapeHtml(title)}</p>`,
    '<div class="chart-echarts-tip__row">',
    `<span class="chart-echarts-tip__dot" style="background:${color}"></span>`,
    `<span>${escapeHtml(formatted)} (${percentage}%)</span>`,
    '</div>',
    '</div>',
  ].join('')
}

const donutOption = computed(() => {
  const items = displayStats.value
  if (!items.length) return {}
  const values = items.map((item) => toFiniteNumber(item.total_tokens))
  const total = values.reduce((sum, value) => sum + value, 0)
  const asCost = false
  return {
    animation: !themeUpdating.value,
    tooltip: {
      trigger: 'item',
      triggerOn: 'mousemove|click',
      appendToBody: false,
      position: sideTooltipPosition,
      className: 'chart-echarts-tooltip',
      backgroundColor: 'transparent',
      borderWidth: 0,
      padding: 0,
      extraCssText: 'box-shadow:none;padding:0;background:transparent;max-width:calc(100vw - 40px);white-space:normal;',
      formatter: (params: any) =>
        tooltipHtml(String(params.name ?? ''), String(params.color ?? chartTokens.value.brand), Number(params.value) || 0, total, asCost),
    },
    series: [
      {
        type: 'pie',
        radius: ['54%', '82%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: false,
        label: { show: false },
        labelLine: { show: false },
        emphasis: { scale: true, scaleSize: 8, focus: 'self' },
        blur: { itemStyle: { opacity: 0.45 } },
        data: items.map((item, index) => ({
          name: item.endpoint,
          value: values[index],
          itemStyle: { color: seriesColor(item.endpoint) },
        })),
      },
    ],
  }
})

function formatNumber(value: number): string {
  return toFiniteNumber(value).toLocaleString()
}

function formatTokens(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(2)}K`
  return value.toLocaleString()
}

function formatCost(value: number | null | undefined): string {
  const safeValue = toFiniteNumber(value)
  if (safeValue >= 1000) return (safeValue / 1000).toFixed(2) + 'K'
  if (safeValue >= 1) return safeValue.toFixed(2)
  if (safeValue >= 0.01) return safeValue.toFixed(3)
  return safeValue.toFixed(4)
}
const { showSkeleton } = useSkeleton(computed(() => props.loading ?? false))
</script>

<style src="./distribution-layout.css"></style>
