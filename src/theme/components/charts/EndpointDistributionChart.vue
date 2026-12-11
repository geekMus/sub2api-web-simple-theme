<template>
  <div ref="rootEl" class="chart-box distribution-panel">
    <div class="chart-box__head">
      <h3 class="chart-box__title">{{ title || t('usage.endpointDistribution') }}</h3>
      <SegmentedControl v-if="showMetricToggle" :model-value="metric" size="compact"
        :options="[{ value: 'tokens', label: t('admin.dashboard.metricTokens') }, { value: 'actual_cost', label: t('admin.dashboard.metricActualCost') }]"
        :label="t('admin.dashboard.metricTokens') + ' / ' + t('admin.dashboard.metricActualCost')"
        @update:model-value="value => emit('update:metric', value)" />
    </div>

    <div v-if="showSkeleton" class="chart-skeleton">
      <span v-for="i in 3" :key="i" class="st-skeleton chart-skeleton__row"></span>
    </div>
    <div v-else-if="displayStats.length > 0" class="distribution-layout">
      <div class="distribution-ring">
        <VChart
          class="distribution-echart"
          :option="donutOption"
          :autoresize="CHART_AUTORESIZE"
          role="img"
          :aria-label="title || t('usage.endpointDistribution')"
        />
      </div>
      <div
        class="distribution-table-wrap"
        :class="{ 'distribution-table-wrap--limited': visibleRows }"
        :style="visibleRows ? { '--distribution-rows': visibleRows } : undefined"
        role="region"
        :tabindex="visibleRows ? undefined : 0"
        :aria-label="title || t('usage.endpointDistribution')"
      >
        <!-- 表头独立成表：只有下方 tbody 滚动，滚动条不会伸进表头 -->
                        <!-- 表头独立成表：只有下方表体滚动，纵向滚动条不会伸进表头 -->
        <div class="distribution-table-head" aria-hidden="true">
          <div class="distribution-table-head-inner">
            <table class="distribution-table st-num" role="presentation">
              <thead>
              <tr class="chart-muted">
                <th scope="col">{{ t('usage.endpoint') }}</th>
                <th>{{ t('admin.dashboard.requests') }}</th>
                <th>{{ t('admin.dashboard.tokens') }}</th>
                <th>{{ t('admin.dashboard.actual') }}</th>
                <th>{{ t('admin.dashboard.standard') }}</th>
              </tr>
            </thead>
            </table>
          </div>
        </div>
        <div class="distribution-table-scroll" :class="{ 'is-scrolled': pinShadowVisible }">
          <table class="distribution-table st-num" role="table">
            <tbody ref="distributionBody" role="rowgroup" :tabindex="visibleRows ? 0 : undefined">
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
            </tbody>
          </table>
        </div>
      </div>
    </div>
    <div v-else class="chart-empty" role="status">
      {{ t('admin.dashboard.noDataAvailable') }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { useSkeleton } from '@/composables/useSkeleton'
import SegmentedControl from '@/theme/components/common/SegmentedControl.vue'
import { useDistributionTableLimit } from './useDistributionTableLimit'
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

/**
 * 首列吸左，只有横向滚动、右侧内容被压到它下面时才显示右边缘阴影。
 * 与使用记录表固定列、以及 Element Plus / Ant Design 的行为一致：
 * 没有内容被遮就不该有影子。
 */
const pinShadowVisible = ref(false)

/** 本组件根节点，用来把「这个表格的滚动」和页面上其它表格区分开 */
const rootEl = ref<HTMLElement | null>(null)

/**
 * 判断首列右侧该不该有阴影：横向滚过以后，右侧内容才会被压到固定列下面。
 *
 * scroll 事件不冒泡，但会在捕获阶段经过 document，所以在 document 上挂一个
 * capture 监听，再把事件目标和本组件根节点比对，就能只响应自己的那张表 ——
 * 不用依赖 ref 何时绑定到元素（表格是 v-if 渲染的，ref 经常在手挂时还是 null）。
 */
function onAnyScroll(event: Event) {
  const target = event.target
  if (!(target instanceof HTMLElement)) return
  if (!target.classList.contains('distribution-table-scroll')) return
  const root = rootEl.value
  if (root && !root.contains(target)) return
  // 允许 1px 误差：缩放比例下 scrollLeft 常与目标值差零点几像素
  pinShadowVisible.value = target.scrollLeft > 1
}

/** 首屏或数据到位后同步一次状态（此时可能已经滚过） */
function syncPinShadow() {
  const root = rootEl.value
  if (!root) return
  const el = root.querySelector<HTMLElement>('.distribution-table-scroll')
  pinShadowVisible.value = !!el && el.scrollLeft > 1
}

onMounted(() => {
  if (typeof MutationObserver !== 'undefined') {
    themeObserver = new MutationObserver(() => { themeTick.value++ })
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  }
  syncPinShadow()
  document.addEventListener('scroll', onAnyScroll, { capture: true, passive: true })
  window.addEventListener('resize', syncPinShadow, { passive: true })
})
onUnmounted(() => {
  themeObserver?.disconnect()
  document.removeEventListener('scroll', onAnyScroll, { capture: true })
  window.removeEventListener('resize', syncPinShadow)
})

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

const distributionBody = useDistributionTableLimit()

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

<style scoped>
.chart-box { position: relative; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.chart-box__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.chart-box__title { margin: 0; font-family: var(--st-font-display); font-size: 0.95rem; font-weight: 600; letter-spacing: -0.02em; color: var(--st-ink); }
/* 骨架高度对齐真实分布区高度（实测 .distribution-layout 159~168px，取 163）：
   以前 190px 会让卡片在数据落地时矮 27px，把下面的明细整块往上顶 */
.chart-skeleton { display: flex; flex-direction: column; gap: 10px; justify-content: center; min-height: 163px; padding: 8px 0; }
.chart-skeleton__row { display: block; height: 14px; border-radius: 999px; }
.chart-skeleton__row:nth-child(1) { width: 62%; }
.chart-skeleton__row:nth-child(2) { width: 88%; }
.chart-skeleton__row:nth-child(3) { width: 54%; }
.chart-empty { display: flex; align-items: center; justify-content: center; height: 150px; font-size: 0.82rem; color: var(--st-ink-3); }
</style>