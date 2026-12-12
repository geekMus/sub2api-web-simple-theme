<template>
  <DistributionPanel
    :title="panelTitle"
    :loading="panelLoading"
    :empty="panelEmpty"
    :empty-text="panelEmptyText"
  >
    <template #actions>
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
    </template>

    <div
      v-if="activeView === 'model_distribution' && displayModelStats.length > 0 && chartData"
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
      <DistributionTable :columns="columns" :visible-rows="visibleRows" :label="t('admin.dashboard.modelDistribution')">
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
      </DistributionTable>
    </div>
    <div v-else-if="!rankingError && rankingDisplayItems.length > 0 && rankingChartData" class="chart-body">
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
  </DistributionPanel>
</template>

<script setup lang="ts">
import { useSkeleton } from '@/composables/useSkeleton'
import SegmentedControl from '@/theme/components/common/SegmentedControl.vue'
import DistributionPanel from './DistributionPanel.vue'
import DistributionTable from './DistributionTable.vue'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { themeUpdating } from '@/utils/theme-transition'
import { buildDonutOption } from './distributionChart'
import { formatCost, formatNumber, formatTokens, toFiniteNumber } from './distributionFormat'
import { useChartTokens } from './useChartTokens'
import { CHART_AUTORESIZE } from '@/theme/utils/chartAutoresize'
import { use as useECharts } from 'echarts/core'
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


const columns = computed(() => [
  { label: t('admin.dashboard.model'), class: 'pb-2 text-left' },
  { label: t('admin.dashboard.requests'), class: 'pb-2 text-right' },
  { label: t('admin.dashboard.tokens'), class: 'pb-2 text-right' },
  { label: t('admin.dashboard.actual'), class: 'pb-2 text-right' },
  ...(props.showAccountCost ? [{ label: t('admin.dashboard.accountCost'), class: 'pb-2 text-right' }] : []),
  { label: t('admin.dashboard.standard'), class: 'pb-2 text-right' },
])

const { chartTokens } = useChartTokens()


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
  createSeriesColorMap(displayModelStats.value.map((model) => model.model)),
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

  const rankingColors = createSeriesColorMap(labels)
  const backgroundColor = labels.map((label) => rankingColors.get(label) ?? chartTokens.value.ink3)
  // 「其他」用中性灰收尾，与上游一致，避免它看起来又是一个正经系列
  if (otherRankingItem.value) backgroundColor[backgroundColor.length - 1] = chartTokens.value.ink3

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

const doughnutOption = computed(() => {
  const data = chartData.value
  if (!data) return {}
  return buildDonutOption({
    labels: data.labels,
    values: data.datasets[0].data as number[],
    colors: data.datasets[0].backgroundColor as string[],
    asCost: props.metric === 'actual_cost',
    tokens: chartTokens.value,
    variant: 'boxed',
    animated: !themeUpdating.value,
  })
})

const rankingDoughnutOption = computed(() => {
  const data = rankingChartData.value
  if (!data) return {}
  return buildDonutOption({
    labels: data.labels,
    values: data.datasets[0].data as number[],
    colors: data.datasets[0].backgroundColor as string[],
    asCost: true,
    tokens: chartTokens.value,
    variant: 'boxed',
    animated: !themeUpdating.value,
  })
})

const getRankingUserLabel = (item: UserSpendingRankingItem): string => {
  if (item.username?.trim()) return item.username.trim()
  if (item.email?.trim()) return item.email.trim()
  return t('admin.redeem.userPrefix', { id: item.user_id })
}

const getRankingRowLabel = (item: RankingDisplayItem): string => {
  if (item.isOther) return t('admin.dashboard.spendingRankingOther')
  return getRankingUserLabel(item)
}

const { showSkeleton } = useSkeleton(computed(() => props.loading ?? false))
const { showSkeleton: showRankingSkeleton } = useSkeleton(computed(() => props.rankingLoading ?? false))

/* 面板状态：模型分布与消费排行是两套分支，外壳只关心「加载中 / 空 / 内容」 */
const panelTitle = computed(() =>
  !props.enableRankingView || activeView.value === 'model_distribution'
    ? t('admin.dashboard.modelDistribution')
    : t('admin.dashboard.spendingRankingTitle'),
)
const panelLoading = computed(() =>
  activeView.value === 'model_distribution' ? showSkeleton.value : showRankingSkeleton.value,
)
const panelEmpty = computed(() =>
  activeView.value === 'model_distribution'
    ? !(displayModelStats.value.length > 0 && chartData.value)
    : props.rankingError || !(rankingDisplayItems.value.length > 0 && rankingChartData.value),
)
const panelEmptyText = computed(() => {
  if (activeView.value === 'model_distribution') {
    return props.emptyMessage ?? t('admin.dashboard.noDataAvailable')
  }
  return props.rankingError ? t('admin.dashboard.failedToLoad') : t('admin.dashboard.noDataAvailable')
})
</script>

<style src="./distribution-layout.css"></style>

<style scoped>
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
.chart-state { display: flex; align-items: center; justify-content: center; height: 190px; font-size: 0.82rem; color: var(--st-ink-3); }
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
</style>