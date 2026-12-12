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
import { buildDonutOption } from './distributionChart'
import { formatCost, formatNumber, formatTokens, toFiniteNumber } from './distributionFormat'
import { useChartTokens } from './useChartTokens'
import { CHART_AUTORESIZE } from '@/theme/utils/chartAutoresize'
import { computed } from 'vue'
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

const columns = computed(() => [
  { label: t('usage.endpoint') },
  { label: t('admin.dashboard.requests') },
  { label: t('admin.dashboard.tokens') },
  { label: t('admin.dashboard.actual') },
  { label: t('admin.dashboard.standard') },
])

const { chartTokens } = useChartTokens()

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

const donutOption = computed(() => {
  const items = displayStats.value
  if (!items.length) return {}
  return buildDonutOption({
    labels: items.map((item) => item.endpoint),
    values: items.map((item) => toFiniteNumber(item.total_tokens)),
    colors: items.map((item) => seriesColor(item.endpoint)),
    // 端点图始终按 token 占比，cost 只影响 tooltip 文案外的表格列
    asCost: false,
    tokens: chartTokens.value,
    variant: 'plain',
    animated: !themeUpdating.value,
  })
})

const { showSkeleton } = useSkeleton(computed(() => props.loading ?? false))
</script>

<style src="./distribution-layout.css"></style>
