<template>
  <div ref="rootEl" class="chart-box distribution-panel">
    <div class="chart-box__head">
      <h3 class="chart-box__title">
        {{ !enableRankingView || activeView === 'model_distribution'
          ? t('admin.dashboard.modelDistribution')
          : t('admin.dashboard.spendingRankingTitle') }}
      </h3>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <slot name="controls" />
        <SegmentedControl v-if="showSourceToggle" :model-value="source" size="compact"
          :options="[{ value: 'requested', label: t('usage.requestedModel') }, { value: 'upstream', label: t('usage.upstreamModel') }, { value: 'mapping', label: t('usage.mapping') }]"
          :label="t('admin.dashboard.model')" @update:model-value="value => emit('update:source', value)" />
        <SegmentedControl v-if="showMetricToggle" :model-value="metric" size="compact"
          :options="[{ value: 'tokens', label: t('admin.dashboard.metricTokens') }, { value: 'actual_cost', label: t('admin.dashboard.metricActualCost') }]"
          :label="t('admin.dashboard.metricTokens') + ' / ' + t('admin.dashboard.metricActualCost')"
          @update:model-value="value => emit('update:metric', value)" />
        <SegmentedControl v-if="enableRankingView" v-model="activeView" size="compact"
          :options="[{ value: 'model_distribution', label: t('admin.dashboard.viewModelDistribution') }, { value: 'spending_ranking', label: t('admin.dashboard.viewSpendingRanking') }]"
          :label="t('admin.dashboard.viewModelDistribution') + ' / ' + t('admin.dashboard.viewSpendingRanking')" />
      </div>
    </div>

    <div v-if="activeView === 'model_distribution' && showSkeleton" class="chart-skeleton">
      <span v-for="i in 4" :key="i" class="st-skeleton chart-skeleton__row"></span>
    </div>
    <div
      v-else-if="activeView === 'model_distribution' && displayModelStats.length > 0 && chartData"
      class="distribution-layout"
    >
      <div class="distribution-ring">
        <VChart
          class="distribution-echart"
          :option="doughnutOption"
          :autoresize="CHART_AUTORESIZE"
          role="img"
          :aria-label="t('admin.dashboard.modelDistribution')"
        />
      </div>
      <div
        class="distribution-table-wrap"
        :class="{ 'distribution-table-wrap--limited': visibleRows }"
        :style="visibleRows ? { '--distribution-rows': visibleRows } : undefined"
        role="region"
        :tabindex="visibleRows ? undefined : 0"
        :aria-label="t('admin.dashboard.modelDistribution')"
      >
        <!-- 表头独立成表：只有下方 tbody 滚动，滚动条不会伸进表头 -->
                        <!-- 表头独立成表：只有下方表体滚动，纵向滚动条不会伸进表头 -->
        <div class="distribution-table-head" aria-hidden="true">
          <div class="distribution-table-head-inner">
            <table class="distribution-table st-num" role="presentation">
              <thead>
            <tr class="chart-muted">
              <th scope="col">{{ t('admin.dashboard.model') }}</th>
              <th class="pb-2 text-right">{{ t('admin.dashboard.requests') }}</th>
              <th class="pb-2 text-right">{{ t('admin.dashboard.tokens') }}</th>
              <th class="pb-2 text-right">{{ t('admin.dashboard.actual') }}</th>
              <th v-if="showAccountCost" class="pb-2 text-right">{{ t('admin.dashboard.accountCost') }}</th>
              <th class="pb-2 text-right">{{ t('admin.dashboard.standard') }}</th>
            </tr>
          </thead>
            </table>
          </div>
        </div>
        <div class="distribution-table-scroll" :class="{ 'is-scrolled': pinShadowVisible }">
          <table class="distribution-table st-num" role="table">
            <tbody ref="distributionBody" role="rowgroup" :tabindex="visibleRows ? 0 : undefined">
            <template v-for="model in displayModelStats" :key="model.model">
              <tr
                class="border-t chart-tr distribution-row"
                :class="enableBreakdown ? 'cursor-pointer chart-tr--click' : ''"
                @click="enableBreakdown && toggleBreakdown('model', model.model)"
              >
                <td
                  class="font-medium"
                  :class="enableBreakdown ? 'chart-link' : 'chart-strong'"
                  :title="model.model"
                >
                  <span class="distribution-series">
                    <svg v-if="enableBreakdown && expandedKey === `model-${model.model}`" class="h-3 w-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>
                    <svg v-else-if="enableBreakdown" class="h-3 w-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
                    <span v-if="showSeriesMarkers" class="distribution-series__dot" :style="{ backgroundColor: seriesColor(model.model) }" aria-hidden="true"></span>
                    <span class="distribution-series__name">{{ model.model }}</span>
                  </span>
                </td>
                <td :data-label="t('admin.dashboard.requests')" class="py-1.5 text-right chart-cell">
                  {{ formatNumber(model.requests) }}
                </td>
                <td :data-label="t('admin.dashboard.tokens')" class="py-1.5 text-right chart-cell">
                  {{ formatTokens(model.total_tokens) }}
                </td>
                <td :data-label="t('admin.dashboard.actual')" class="py-1.5 text-right chart-money">
                  ${{ formatCost(model.actual_cost) }}
                </td>
                <td v-if="showAccountCost" :data-label="t('admin.dashboard.accountCost')" class="py-1.5 text-right chart-account">
                  ${{ formatCost(model.account_cost) }}
                </td>
                <td :data-label="t('admin.dashboard.standard')" class="py-1.5 text-right chart-dim">
                  ${{ formatCost(model.cost) }}
                </td>
              </tr>
              <tr v-if="expandedKey === `model-${model.model}`">
                <td :colspan="distributionColspan" class="p-0">
                  <UserBreakdownSubTable
                    :items="breakdownItems"
                    :loading="breakdownLoading"
                    :show-account-cost="showAccountCost"
                  />
                </td>
              </tr>
            </template>
          </tbody>
          </table>
        </div>
      </div>
    </div>
    <div
      v-else-if="activeView === 'model_distribution'"
      class="chart-empty"
      role="status"
    >
      {{ emptyMessage ?? t('admin.dashboard.noDataAvailable') }}
    </div>

    <div v-else-if="showRankingSkeleton" class="chart-skeleton">
      <span v-for="i in 4" :key="i" class="st-skeleton chart-skeleton__row"></span>
    </div>
    <div
      v-else-if="rankingError"
      class="chart-empty"
    >
      {{ t('admin.dashboard.failedToLoad') }}
    </div>
    <div v-else-if="rankingDisplayItems.length > 0 && rankingChartData" class="chart-body">
      <div class="chart-doughnut">
        <VChart
          class="distribution-echart"
          :option="rankingDoughnutOption"
          :autoresize="CHART_AUTORESIZE"
          role="img"
          :aria-label="t('admin.dashboard.spendingRankingTitle')"
        />
      </div>
      <div class="chart-tablewrap">
        <table class="chart-table">
          <thead>
            <tr class="chart-muted">
              <th class="pb-2 text-left">{{ t('admin.dashboard.spendingRankingUser') }}</th>
              <th class="pb-2 text-right">{{ t('admin.dashboard.spendingRankingRequests') }}</th>
              <th class="pb-2 text-right">{{ t('admin.dashboard.spendingRankingTokens') }}</th>
              <th class="pb-2 text-right">{{ t('admin.dashboard.spendingRankingSpend') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(item, index) in rankingDisplayItems"
              :key="item.isOther ? 'others' : `${item.user_id}-${index}`"
              class="border-t chart-tr"
              :class="item.isOther
                ? 'chart-tr--other'
                : 'cursor-pointer chart-tr--click'"
              @click="item.isOther ? undefined : emit('ranking-click', item)"
            >
              <td class="py-1.5">
                <div class="flex min-w-0 items-center gap-2">
                  <span class="shrink-0 text-[11px] font-semibold chart-muted">
                    {{ item.isOther ? 'Σ' : `#${index + 1}` }}
                  </span>
                  <span
                    class="block max-w-[140px] truncate font-medium chart-strong"
                    :title="getRankingRowLabel(item)"
                  >
                    {{ getRankingRowLabel(item) }}
                  </span>
                </div>
              </td>
              <td class="py-1.5 text-right chart-cell">
                {{ formatNumber(item.requests) }}
              </td>
              <td class="py-1.5 text-right chart-cell">
                {{ formatTokens(item.tokens) }}
              </td>
              <td :data-label="t('admin.dashboard.actual')" class="py-1.5 text-right chart-money">
                ${{ formatCost(item.actual_cost) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    <div
      v-else
      class="chart-empty"
    >
      {{ t('admin.dashboard.noDataAvailable') }}
    </div>

  </div>
</template>

<script setup lang="ts">
import { useSkeleton } from '@/composables/useSkeleton'
import SegmentedControl from '@/theme/components/common/SegmentedControl.vue'
import { useDistributionTableLimit } from './useDistributionTableLimit'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { themeUpdating } from '@/utils/theme-transition'
import { CHART_AUTORESIZE } from '@/theme/utils/chartAutoresize'
import { use as useECharts } from 'echarts/core'
import { sideTooltipPosition } from './positionTooltip'
import { createSeriesColorMap } from './seriesColors'
import { PieChart } from 'echarts/charts'
import { TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import VChart from 'vue-echarts'
import UserBreakdownSubTable from './UserBreakdownSubTable.vue'
import type { ModelStat, UserSpendingRankingItem, UserBreakdownItem } from '@/types'
import { getUserBreakdown } from '@/api/admin/dashboard'

useECharts([PieChart, TooltipComponent, CanvasRenderer])

const { t } = useI18n()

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

/**
 * 首列吸左，只有横向滚动、右侧内容被压到它下面时才显示右边缘阴影。
 * 没滚动、或滚回最左端时首列右侧并没有压住内容，不该有影子。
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

// 颜色全部来自 src/styles/simple-theme.css 的设计令牌，fallback 与令牌取值保持一致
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


type DistributionMetric = 'tokens' | 'actual_cost'
type ModelSource = 'requested' | 'upstream' | 'mapping'
type RankingDisplayItem = UserSpendingRankingItem & { isOther?: boolean }
const props = withDefaults(defineProps<{
  modelStats: ModelStat[]
  upstreamModelStats?: ModelStat[]
  mappingModelStats?: ModelStat[]
  source?: ModelSource
  enableRankingView?: boolean
  rankingItems?: UserSpendingRankingItem[]
  rankingTotalActualCost?: number
  rankingTotalRequests?: number
  rankingTotalTokens?: number
  loading?: boolean
  emptyMessage?: string
  showSeriesMarkers?: boolean
  metric?: DistributionMetric
  showSourceToggle?: boolean
  showMetricToggle?: boolean
  enableBreakdown?: boolean
  visibleRows?: number
  showAccountCost?: boolean
  rankingLoading?: boolean
  rankingError?: boolean
  startDate?: string
  endDate?: string
  filters?: Record<string, any>
}>(), {
  upstreamModelStats: () => [],
  mappingModelStats: () => [],
  source: 'requested',
  enableRankingView: false,
  rankingItems: () => [],
  rankingTotalActualCost: 0,
  rankingTotalRequests: 0,
  rankingTotalTokens: 0,
  loading: false,
  metric: 'tokens',
  showSourceToggle: false,
  showMetricToggle: false,
  enableBreakdown: true,
  showAccountCost: true,
  rankingLoading: false,
  rankingError: false
})

const expandedKey = ref<string | null>(null)
const breakdownItems = ref<UserBreakdownItem[]>([])
const breakdownLoading = ref(false)

const toggleBreakdown = async (type: string, id: string) => {
  const key = `${type}-${id}`
  if (expandedKey.value === key) {
    expandedKey.value = null
    return
  }
  expandedKey.value = key
  breakdownLoading.value = true
  breakdownItems.value = []
  try {
    const res = await getUserBreakdown({
      ...props.filters,
      start_date: props.startDate,
      end_date: props.endDate,
      model: id,
      model_source: props.source,
    })
    breakdownItems.value = res.users || []
  } catch {
    breakdownItems.value = []
  } finally {
    breakdownLoading.value = false
  }
}

const emit = defineEmits<{
  'update:metric': [value: DistributionMetric]
  'update:source': [value: ModelSource]
  'ranking-click': [item: UserSpendingRankingItem]
}>()

const enableRankingView = computed(() => props.enableRankingView)
const showAccountCost = computed(() => props.showAccountCost)
const distributionColspan = computed(() => showAccountCost.value ? 6 : 5)
const activeView = ref<'model_distribution' | 'spending_ranking'>('model_distribution')

const seriesColorMap = computed(() =>
  createSeriesColorMap(displayModelStats.value.map((model) => model.model), chartTokens.value),
)

function seriesColor(name: string) {
  return seriesColorMap.value.get(name) ?? chartTokens.value.ink3
}

const displayModelStats = computed(() => {
  const sourceStats = props.source === 'upstream'
    ? props.upstreamModelStats
    : props.source === 'mapping'
      ? props.mappingModelStats
      : props.modelStats
  if (!sourceStats?.length) return []

  const metricKey = props.metric === 'actual_cost' ? 'actual_cost' : 'total_tokens'
  return [...sourceStats].sort((a, b) => toFiniteNumber(b[metricKey]) - toFiniteNumber(a[metricKey]))
})

const distributionBody = useDistributionTableLimit()

const chartData = computed(() => {
  if (!displayModelStats.value.length) return null

  return {
    labels: displayModelStats.value.map((m) => m.model),
    datasets: [
      {
        data: displayModelStats.value.map((m) => toFiniteNumber(props.metric === 'actual_cost' ? m.actual_cost : m.total_tokens)),
        backgroundColor: displayModelStats.value.map((model) => seriesColor(model.model)),
        borderWidth: 0
      }
    ]
  }
})

const rankingChartData = computed(() => {
  if (!props.rankingItems?.length) return null

  const labels = props.rankingItems.map((item, index) => `#${index + 1} ${getRankingUserLabel(item)}`)
  const data = props.rankingItems.map((item) => toFiniteNumber(item.actual_cost))

  if (otherRankingItem.value) {
    labels.push(t('admin.dashboard.spendingRankingOther'))
    data.push(otherRankingItem.value.actual_cost)
  }

  const rankingColors = createSeriesColorMap(labels, chartTokens.value)
  const backgroundColor = labels.map((label) => rankingColors.get(label) ?? chartTokens.value.ink3)

  return {
    labels,
    datasets: [
      {
        data,
        backgroundColor,
        borderWidth: 0
      }
    ]
  }
})

const otherRankingItem = computed<RankingDisplayItem | null>(() => {
  if (!props.rankingItems?.length) return null

  const rankedActualCost = props.rankingItems.reduce((sum, item) => sum + toFiniteNumber(item.actual_cost), 0)
  const rankedRequests = props.rankingItems.reduce((sum, item) => sum + toFiniteNumber(item.requests), 0)
  const rankedTokens = props.rankingItems.reduce((sum, item) => sum + toFiniteNumber(item.tokens), 0)

  const otherActualCost = Math.max((props.rankingTotalActualCost || 0) - rankedActualCost, 0)
  const otherRequests = Math.max((props.rankingTotalRequests || 0) - rankedRequests, 0)
  const otherTokens = Math.max((props.rankingTotalTokens || 0) - rankedTokens, 0)

  if (otherActualCost <= 0.000001 && otherRequests <= 0 && otherTokens <= 0) return null

  return {
    user_id: 0,
    email: '',
    username: '',
    actual_cost: otherActualCost,
    requests: otherRequests,
    tokens: otherTokens,
    isOther: true
  }
})

const rankingDisplayItems = computed<RankingDisplayItem[]>(() => {
  if (!props.rankingItems?.length) return []
  return otherRankingItem.value
    ? [...props.rankingItems, otherRankingItem.value]
    : [...props.rankingItems]
})

function tooltipHtml(title: string, color: string, value: number, total: number, asCost: boolean): string {
  const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : '0.0'
  const formatted = asCost ? `$${formatCost(value)}` : formatTokens(value)
  return [
    '<div class="chart-echarts-body">',
    `<p class="chart-echarts-tip__title">${escapeHtml(title)}</p>`,
    '<div class="chart-echarts-tip__row">',
    `<span class="chart-echarts-tip__dot" style="background:${color}"></span>`,
    `<span>${escapeHtml(formatted)} (${percentage}%)</span>`,
    '</div>',
    '</div>',
  ].join('')
}

const doughnutOption = computed(() => {
  const data = chartData.value
  if (!data) return {}
  const labels = data.labels
  const values = data.datasets[0].data as number[]
  const colors = data.datasets[0].backgroundColor as string[]
  const total = values.reduce((sum, value) => sum + value, 0)
  const asCost = props.metric === 'actual_cost'
  return {
    animation: !themeUpdating.value,
    color: colors,
    tooltip: {
      trigger: 'item',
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
      formatter: (params: any) => tooltipHtml(String(params.name ?? ''), String(params.color ?? chartTokens.value.brand), Number(params.value) || 0, total, asCost),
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
        data: labels.map((name, index) => ({ name, value: values[index], itemStyle: { color: colors[index] } })),
      },
    ],
  }
})

const rankingDoughnutOption = computed(() => {
  const data = rankingChartData.value
  if (!data) return {}
  const labels = data.labels
  const values = data.datasets[0].data as number[]
  const colors = data.datasets[0].backgroundColor as string[]
  const total = values.reduce((sum, value) => sum + value, 0)
  return {
    animation: !themeUpdating.value,
    color: colors,
    tooltip: {
      trigger: 'item',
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
      formatter: (params: any) => tooltipHtml(String(params.name ?? ''), String(params.color ?? chartTokens.value.brand), Number(params.value) || 0, total, true),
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
        data: labels.map((name, index) => ({ name, value: values[index], itemStyle: { color: colors[index] } })),
      },
    ],
  }
})

const formatTokens = (value: number): string => {
  if (value >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(2)}B`
  } else if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2)}M`
  } else if (value >= 1_000) {
    return `${(value / 1_000).toFixed(2)}K`
  }
  return value.toLocaleString()
}

const formatNumber = (value: number): string => {
  return toFiniteNumber(value).toLocaleString()
}

const getRankingUserLabel = (item: UserSpendingRankingItem): string => {
  if (item.username?.trim()) return item.username.trim()
  if (item.email?.trim()) return item.email.trim()
  return t('admin.redeem.userPrefix', { id: item.user_id })
}

const getRankingRowLabel = (item: RankingDisplayItem): string => {
  if (item.isOther) return t('admin.dashboard.spendingRankingOther')
  return getRankingUserLabel(item)
}

const toFiniteNumber = (value: unknown): number => {
  const numberValue = Number(value)
  return Number.isFinite(numberValue) ? numberValue : 0
}

const formatCost = (value: number | null | undefined): string => {
  const safeValue = toFiniteNumber(value)
  if (safeValue >= 1000) {
    return (safeValue / 1000).toFixed(2) + 'K'
  } else if (safeValue >= 1) {
    return safeValue.toFixed(2)
  } else if (safeValue >= 0.01) {
    return safeValue.toFixed(3)
  }
  return safeValue.toFixed(4)
}
const { showSkeleton } = useSkeleton(computed(() => props.loading ?? false))
const { showSkeleton: showRankingSkeleton } = useSkeleton(computed(() => props.rankingLoading ?? false))
</script>

<style src="./distribution-layout.css"></style>

<style scoped>
.chart-box { position: relative; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.chart-box__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.chart-box__title { margin: 0; font-family: var(--st-font-display); font-size: 0.95rem; font-weight: 600; letter-spacing: -0.02em; color: var(--st-ink); }
.chart-box__title--mb { margin-bottom: 2px; }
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
@media (min-width: 640px) {
  .chart-body { flex-direction: row; gap: 22px; }
  .chart-doughnut { width: 190px; }
}
@media (max-width: 520px) {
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
}
/* 骨架高度对齐真实分布区高度（实测 .distribution-layout 159~168px，取 163）：
   以前 190px 会让卡片在数据落地时矮 27px，把下面的明细整块往上顶 */
.chart-skeleton { display: flex; flex-direction: column; gap: 10px; justify-content: center; min-height: 163px; padding: 8px 0; }
.chart-skeleton__row { display: block; height: 14px; border-radius: 999px; }
.chart-skeleton__row:nth-child(1) { width: 62%; }
.chart-skeleton__row:nth-child(2) { width: 88%; }
.chart-skeleton__row:nth-child(3) { width: 74%; }
.chart-skeleton__row:nth-child(4) { width: 52%; }
.chart-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; height: 190px; font-size: 0.82rem; color: var(--st-ink-3); }
.chart-empty::before { content: ""; width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--st-line); background: var(--st-bg-soft); }
</style>