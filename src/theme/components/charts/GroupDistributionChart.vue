<template>
  <div ref="rootEl" class="chart-box distribution-panel">
    <div class="chart-box__head">
      <h3 class="chart-box__title">
        {{ t('admin.dashboard.groupDistribution') }}
      </h3>
      <SegmentedControl v-if="showMetricToggle" :model-value="metric" size="compact"
          :options="[{ value: 'tokens', label: t('admin.dashboard.metricTokens') }, { value: 'actual_cost', label: t('admin.dashboard.metricActualCost') }]"
          :label="t('admin.dashboard.metricTokens') + ' / ' + t('admin.dashboard.metricActualCost')"
          @update:model-value="value => emit('update:metric', value)" />
    </div>
    <div v-if="showSkeleton" class="chart-skeleton">
      <span v-for="i in 4" :key="i" class="st-skeleton chart-skeleton__row"></span>
    </div>
    <div v-else-if="displayGroupStats.length > 0 && chartData" class="distribution-layout">
      <div class="distribution-ring">
        <VChart
          class="distribution-echart"
          :option="doughnutOption"
          :autoresize="CHART_AUTORESIZE"
          role="img"
          :aria-label="t('admin.dashboard.groupDistribution')"
        />
      </div>
      <div
        class="distribution-table-wrap"
        :class="{ 'distribution-table-wrap--limited': visibleRows }"
        :style="visibleRows ? { '--distribution-rows': visibleRows } : undefined"
        role="region"
        :tabindex="visibleRows ? undefined : 0"
        :aria-label="t('admin.dashboard.groupDistribution')"
      >
        <!-- 表头独立成表：只有下方 tbody 滚动，滚动条不会伸进表头 -->
                        <!-- 表头独立成表：只有下方表体滚动，纵向滚动条不会伸进表头 -->
        <div class="distribution-table-head" aria-hidden="true">
          <div class="distribution-table-head-inner">
            <table class="distribution-table st-num" role="presentation">
              <thead>
            <tr class="chart-muted">
              <th class="pb-2 text-left">{{ t('admin.dashboard.group') }}</th>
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
            <template v-for="group in displayGroupStats" :key="group.group_id">
              <tr
                class="border-t chart-tr distribution-row"
                :class="enableBreakdown && group.group_id > 0 ? 'cursor-pointer chart-tr--click' : ''"
                @click="enableBreakdown && group.group_id > 0 && toggleBreakdown('group', group.group_id)"
              >
                <td
                  class="font-medium"
                  :class="enableBreakdown && group.group_id > 0 ? 'chart-link' : 'chart-strong'"
                  :title="group.group_name || String(group.group_id)"
                >
                  <span class="distribution-series">
                    <svg v-if="enableBreakdown && group.group_id > 0 && expandedKey === `group-${group.group_id}`" class="h-3 w-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>
                    <svg v-else-if="enableBreakdown && group.group_id > 0" class="h-3 w-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
                    <span class="distribution-series__dot" :style="{ backgroundColor: seriesColor(group.group_name || String(group.group_id)) }" aria-hidden="true"></span>
                    <span class="distribution-series__name">{{ group.group_name || t('admin.dashboard.noGroup') }}</span>
                  </span>
                </td>
                <td class="py-1.5 text-right chart-cell">
                  {{ formatNumber(group.requests) }}
                </td>
                <td class="py-1.5 text-right chart-cell">
                  {{ formatTokens(group.total_tokens) }}
                </td>
                <td :data-label="t('admin.dashboard.actual')" class="py-1.5 text-right chart-money">
                  ${{ formatCost(group.actual_cost) }}
                </td>
                <td v-if="showAccountCost" :data-label="t('admin.dashboard.accountCost')" class="py-1.5 text-right chart-account">
                  ${{ formatCost(group.account_cost) }}
                </td>
                <td :data-label="t('admin.dashboard.standard')" class="py-1.5 text-right chart-dim">
                  ${{ formatCost(group.cost) }}
                </td>
              </tr>
              <!-- User breakdown sub-rows -->
              <tr v-if="expandedKey === `group-${group.group_id}`">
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
import type { GroupStat, UserBreakdownItem } from '@/types'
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

const props = withDefaults(defineProps<{
  groupStats: GroupStat[]
  loading?: boolean
  metric?: DistributionMetric
  showMetricToggle?: boolean
  enableBreakdown?: boolean
  visibleRows?: number
  showAccountCost?: boolean
  startDate?: string
  endDate?: string
  filters?: Record<string, any>
}>(), {
  loading: false,
  metric: 'tokens',
  showMetricToggle: false,
  enableBreakdown: true,
  showAccountCost: true,
})

const emit = defineEmits<{
  'update:metric': [value: DistributionMetric]
}>()

const expandedKey = ref<string | null>(null)
const breakdownItems = ref<UserBreakdownItem[]>([])
const breakdownLoading = ref(false)
const showAccountCost = computed(() => props.showAccountCost)
const distributionColspan = computed(() => showAccountCost.value ? 6 : 5)

const toggleBreakdown = async (type: string, id: number | string) => {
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
      group_id: Number(id),
    })
    breakdownItems.value = res.users || []
  } catch {
    breakdownItems.value = []
  } finally {
    breakdownLoading.value = false
  }
}

const seriesColorMap = computed(() =>
  createSeriesColorMap(
    displayGroupStats.value.map((group) => group.group_name || String(group.group_id)),
    chartTokens.value,
  ),
)

function seriesColor(name: string) {
  return seriesColorMap.value.get(name) ?? chartTokens.value.ink3
}

const displayGroupStats = computed(() => {
  if (!props.groupStats?.length) return []

  const metricKey = props.metric === 'actual_cost' ? 'actual_cost' : 'total_tokens'
  return [...props.groupStats].sort((a, b) => toFiniteNumber(b[metricKey]) - toFiniteNumber(a[metricKey]))
})

const distributionBody = useDistributionTableLimit()

const chartData = computed(() => {
  if (!props.groupStats?.length) return null

  return {
    labels: displayGroupStats.value.map((g) => g.group_name || String(g.group_id)),
    datasets: [
      {
        data: displayGroupStats.value.map((g) => toFiniteNumber(props.metric === 'actual_cost' ? g.actual_cost : g.total_tokens)),
        backgroundColor: displayGroupStats.value.map((group) => seriesColor(group.group_name || String(group.group_id))),
        borderWidth: 0
      }
    ]
  }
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
</script>

<style src="./distribution-layout.css"></style>

<style scoped>
.chart-box { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.chart-box__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.chart-box__title { margin: 0; font-family: var(--st-font-display); font-size: 0.95rem; font-weight: 600; letter-spacing: -0.02em; color: var(--st-ink); }
.chart-box__title--mb { margin-bottom: 2px; }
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