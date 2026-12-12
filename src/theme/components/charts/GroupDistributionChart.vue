<template>
  <DistributionPanel
    :title="t('admin.dashboard.groupDistribution')"
    :loading="showSkeleton"
    :empty="!displayGroupStats.length || !chartData"
    :empty-text="t('admin.dashboard.noDataAvailable')"
  >
    <template #actions>
      <SegmentedControl v-if="showMetricToggle" :model-value="metric" size="compact"
          :options="[{ value: 'tokens', label: t('admin.dashboard.metricTokens') }, { value: 'actual_cost', label: t('admin.dashboard.metricActualCost') }]"
          :label="t('admin.dashboard.metricTokens') + ' / ' + t('admin.dashboard.metricActualCost')"
          @update:model-value="value => emit('update:metric', value)" />
    </template>

    <div v-if="displayGroupStats.length > 0 && chartData" class="distribution-layout">
      <div class="distribution-ring">
        <VChart
          class="distribution-echart"
          :option="doughnutOption"
          :autoresize="CHART_AUTORESIZE"
          role="img"
          :aria-label="t('admin.dashboard.groupDistribution')"
        />
      </div>
      <DistributionTable :columns="columns" :visible-rows="visibleRows" :label="t('admin.dashboard.groupDistribution')">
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
      </DistributionTable>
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
import type { GroupStat, UserBreakdownItem } from '@/types'
import { getUserBreakdown } from '@/api/admin/dashboard'

useECharts([PieChart, TooltipComponent, CanvasRenderer])

const { t } = useI18n()


const columns = computed(() => [
  { label: t('admin.dashboard.group'), class: 'pb-2 text-left' },
  { label: t('admin.dashboard.requests'), class: 'pb-2 text-right' },
  { label: t('admin.dashboard.tokens'), class: 'pb-2 text-right' },
  { label: t('admin.dashboard.actual'), class: 'pb-2 text-right' },
  ...(props.showAccountCost ? [{ label: t('admin.dashboard.accountCost'), class: 'pb-2 text-right' }] : []),
  { label: t('admin.dashboard.standard'), class: 'pb-2 text-right' },
])

const { chartTokens } = useChartTokens()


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
const { showSkeleton } = useSkeleton(computed(() => props.loading ?? false))
</script>

<style src="./distribution-layout.css"></style>

<style scoped>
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
</style>