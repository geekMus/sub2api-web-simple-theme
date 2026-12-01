<script setup lang="ts">
import { computed } from 'vue'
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
        :loading="loading"
        :show-account-cost="false"
        :enable-breakdown="false"
        show-series-markers
        :empty-message="failed ? c('usercore.errorTitle') : undefined"
      >
        <template #controls>
          <div class="st-seg" role="group" :aria-label="t('dashboard.timeRange')">
            <button
              v-for="option in rangeOptions"
              :key="option.value"
              type="button"
              class="st-seg__item"
              :class="{ 'st-seg__item--active': range === option.value }"
              :aria-pressed="range === option.value"
              @click="range = option.value"
            >{{ t(option.label) }}</button>
          </div>
          <div class="st-seg" role="group" :aria-label="t('dashboard.granularity')">
            <button
              v-for="option in granularityOptions"
              :key="option.value"
              type="button"
              class="st-seg__item"
              :class="{ 'st-seg__item--active': granularity === option.value }"
              :aria-pressed="granularity === option.value"
              @click="granularity = option.value"
            >{{ t(option.label) }}</button>
          </div>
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
  gap: var(--st-console-gap, 16px);
}
.dash-charts__panel { min-width: 0; }
.dash-charts__models { container: dash-models / inline-size; }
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
.dash-charts__models :deep(.chart-tablewrap:focus-visible) {
  outline: 2px solid var(--st-brand-text);
  outline-offset: 2px;
}
@container (min-width: 760px) {
  .dash-charts { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); }
}
@container dash-models (max-width: 460px) {
  .dash-charts__models :deep(.chart-body) { flex-direction: column; gap: 12px; }
  .dash-charts__models :deep(.chart-doughnut) { max-width: 152px; height: 152px; }
}
</style>
