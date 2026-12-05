<script setup lang="ts">
import SegmentedControl from '@/theme/components/common/SegmentedControl.vue'
import { computed } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import ModelDistributionChart from '@/theme/components/charts/ModelDistributionChart.vue'
import TokenUsageTrend from '@/theme/components/charts/TokenUsageTrend.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import { useUserCoreCopy } from '@/composables/copy/userCore'
import type { ModelStat, TrendDataPoint } from '@/types'
import type { DashboardChartGranularity, DashboardChartRange } from './useDashboardCharts'

const { loading, failed, models, trend } = defineProps<{
  loading: boolean
  failed: boolean
  models: ModelStat[]
  trend: TrendDataPoint[]
}>()
const range = defineModel<DashboardChartRange>('range', { required: true })
const granularity = defineModel<DashboardChartGranularity>('granularity', { required: true })
const emit = defineEmits<{ refresh: [] }>()
const { t, locale } = useI18n()
const { c } = useUserCoreCopy()

// 面板在桌面端更高：多给几行，行数多时在表格内部滚动
const isWide = useMediaQuery('(min-width: 1024px)')
const visibleRows = computed(() => (isWide.value ? 8 : 4))

const rangeOptions = [
  { value: 'today', label: 'dates.today' },
  { value: 'yesterday', label: 'dates.yesterday' },
  { value: 'last7Days', label: 'dashboard.last7Days' },
] as const
const granularityOptions = [
  { value: 'day', label: 'dashboard.day' },
  { value: 'hour', label: 'dashboard.hour' },
] as const

const trendForChart = computed(() => {
  if (granularity.value !== 'hour') return trend
  const multiDay = range.value === 'last7Days'
  const formatter = new Intl.DateTimeFormat(locale.value, {
    month: multiDay ? '2-digit' : undefined,
    day: multiDay ? '2-digit' : undefined,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  return trend.map((point) => {
    const hour = new Date(point.date.replace(' ', 'T'))
    return Number.isNaN(hour.getTime()) ? point : { ...point, date: formatter.format(hour) }
  })
})
</script>

<template>
  <div class="dash-charts">
    <article class="st-card st-card--pad dash-charts__panel dash-charts__models" :aria-busy="loading">
      <ModelDistributionChart
        :model-stats="failed ? [] : models"
        :visible-rows="visibleRows"
        :loading="loading"
        :show-account-cost="false"
        :enable-breakdown="false"
        show-series-markers
        :empty-message="failed ? c('usercore.errorTitle') : undefined"
      >
        <template #controls>
          <SegmentedControl v-model="range" :options="rangeOptions.map(option => ({ value: option.value, label: t(option.label) }))" :label="t('dashboard.timeRange')" />
          <SegmentedControl v-model="granularity" :options="granularityOptions.map(option => ({ value: option.value, label: t(option.label) }))" :label="t('dashboard.granularity')" />
          <button type="button" class="st-icon-btn" :aria-label="t('common.refresh')" :title="t('common.refresh')" :disabled="loading" @click="emit('refresh')">
            <Icon name="refresh" size="sm" aria-hidden="true" />
          </button>
        </template>
      </ModelDistributionChart>
    </article>

    <article class="st-card st-card--pad dash-charts__panel" :aria-busy="loading">
      <TokenUsageTrend v-if="!failed" :trend-data="trendForChart" :loading="loading" />
      <template v-else>
        <h3 class="dash-charts__title">{{ t('dashboard.tokenUsageTrend') }}</h3>
        <p class="dash-charts__notice" role="status">{{ c('usercore.errorTitle') }}</p>
      </template>
    </article>
  </div>
</template>

<style scoped>
.dash-charts {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}
.dash-charts__panel { min-width: 0; padding: 14px 16px; }
.dash-charts__panel :deep(.chart-box) { gap: 8px; }
.dash-charts__panel :deep(.chart-line) { height: 212px; }
.dash-charts__panel :deep(.chart-doughnut) { width: 150px; max-width: 150px; height: 150px; }
.dash-charts__panel :deep(.chart-body) { gap: 14px; }
.dash-charts__panel :deep(.chart-tablewrap) { max-height: 180px; }
.dash-charts__title {
  margin: 0;
  color: var(--st-ink);
  font-family: var(--st-font-display);
  font-size: 0.95rem;
  font-weight: 600;
}
.dash-charts__notice {
  display: grid;
  place-items: center;
  min-height: 190px;
  font-size: 0.82rem;
  color: var(--st-ink-2);
}
@container (min-width: 760px) {
  .dash-charts { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); }
}
</style>
