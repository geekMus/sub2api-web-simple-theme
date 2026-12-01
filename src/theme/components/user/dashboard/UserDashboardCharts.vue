<template>
  <div class="dash-charts">
    <article class="st-card st-card--pad dash-charts__card">
      <header class="dash-charts__head">
        <h2 class="dash-charts__title">{{ t('dashboard.modelDistribution') }}</h2>
        <div class="dash-charts__controls">
          <div class="st-seg dash-charts__range" role="group" :aria-label="t('dashboard.timeRange')">
            <button v-for="period in periods" :key="period.value" type="button" class="st-seg__item"
              :class="{ 'st-seg__item--active': range === period.value }" :value="period.value"
              :aria-pressed="range === period.value" @click="range = period.value">{{ t(period.label) }}</button>
          </div>
          <div class="st-seg dash-charts__granularity" role="group" :aria-label="t('dashboard.granularity')">
            <button v-for="unit in units" :key="unit" type="button" class="st-seg__item"
              :class="{ 'st-seg__item--active': granularity === unit }" :value="unit"
              :aria-pressed="granularity === unit" @click="granularity = unit">{{ t('dashboard.' + unit) }}</button>
          </div>
          <button type="button" class="st-btn st-btn--sm dash-charts__refresh" :disabled="loading"
            :title="t('common.refresh')" :aria-label="t('common.refresh')" @click="$emit('refresh')">
            <Icon name="refresh" size="sm" aria-hidden="true" />
          </button>
        </div>
      </header>
      <div v-if="loading" class="st-skeleton dash-charts__placeholder" aria-busy="true"></div>
      <p v-else-if="failed" class="dash-charts__placeholder">{{ c('usercore.errorTitle') }}</p>
      <p v-else-if="!models.length" class="dash-charts__placeholder">{{ t('dashboard.noDataAvailable') }}</p>
      <div v-else class="dash-charts__distribution">
        <div v-if="modelData" class="dash-charts__ring">
          <Doughnut :data="modelData" :options="doughnutOptions" :aria-label="t('dashboard.modelDistribution')" />
        </div>
        <div class="dash-charts__table-wrap">
          <table class="dash-charts__table">
            <thead>
              <tr>
                <th scope="col">{{ t('dashboard.model') }}</th>
                <th scope="col">{{ t('dashboard.requests') }}</th>
                <th scope="col">{{ t('dashboard.tokens') }}</th>
                <th scope="col">{{ t('dashboard.actual') }}</th>
                <th scope="col">{{ t('dashboard.standard') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(model, index) in models" :key="model.model">
                <th scope="row" :title="model.model">
                  <span class="dash-charts__dot" :style="{ background: modelColor(index) }" aria-hidden="true"></span>
                  <span class="dash-charts__model">{{ model.model }}</span>
                </th>
                <td class="st-num">{{ formatNumber(model.requests) }}</td>
                <td class="st-num">{{ formatTokens(model.total_tokens) }}</td>
                <td class="dash-charts__actual st-num">${{ formatCost(model.actual_cost) }}</td>
                <td class="st-num">${{ formatCost(model.cost) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </article>

    <article class="st-card st-card--pad dash-charts__card">
      <template v-if="failed">
        <h2 class="dash-charts__title">{{ t('dashboard.tokenUsageTrend') }}</h2>
        <p class="dash-charts__placeholder">{{ c('usercore.errorTitle') }}</p>
      </template>
      <TokenUsageTrend v-else :trend-data="displayTrend" :loading="loading" />
    </article>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArcElement, Chart as ChartJS, Tooltip, type ChartOptions } from 'chart.js'
import { Doughnut } from 'vue-chartjs'
import TokenUsageTrend from '@/theme/components/charts/TokenUsageTrend.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import { useUserCoreCopy } from '@/composables/copy/userCore'
import type { ModelStat, TrendDataPoint } from '@/types'
import { formatCostFixed as formatCost, formatNumberLocaleString as formatNumber, formatTokensK as formatTokens } from '@/utils/format'

ChartJS.register(ArcElement, Tooltip)

const props = defineProps<{
  loading: boolean
  failed: boolean
  models: ModelStat[]
  trend: TrendDataPoint[]
}>()

const range = defineModel<'today' | 'yesterday' | 'last7Days'>('range', { required: true })
const granularity = defineModel<'day' | 'hour'>('granularity', { required: true })
defineEmits<{ refresh: [] }>()
const units = ['day', 'hour'] as const
const periods = [
  { value: 'today', label: 'admin.groups.usageToday' },
  { value: 'yesterday', label: 'admin.groups.usageYesterday' },
  { value: 'last7Days', label: 'dashboard.last7Days' },
] as const
const { t, locale } = useI18n()
const { c } = useUserCoreCopy()
const modelPalette = typeof document === 'undefined'
  ? ''
  : getComputedStyle(document.documentElement).getPropertyValue('--st-dashboard-model-colors').trim()
const modelColors = modelPalette.split(/\s+/)
const modelColor = (index: number) => modelColors[index % modelColors.length] || 'steelblue'

const displayTrend = computed(() => {
  if (granularity.value !== 'hour') return props.trend
  const multiDay = range.value === 'last7Days'
  const formatter = new Intl.DateTimeFormat(locale.value, {
    month: multiDay ? '2-digit' : undefined, day: multiDay ? '2-digit' : undefined,
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })
  return props.trend.map(point => {
    const hour = new Date(point.date.replace(' ', 'T'))
    return { ...point, date: Number.isNaN(hour.getTime()) ? point.date : formatter.format(hour) }
  })
})

const modelData = computed(() => props.models.some((model) => model.total_tokens > 0) ? {
  labels: props.models.map((model) => model.model),
  datasets: [{
    data: props.models.map((model) => model.total_tokens),
    backgroundColor: props.models.map((_, index) => modelColor(index)),
    borderWidth: 0,
    spacing: 2,
  }],
} : null)

const doughnutOptions: ChartOptions<'doughnut'> = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: '56%',
  plugins: {
    legend: { display: false },
    tooltip: {
      callbacks: {
        label: (context) => `${context.label}: ${formatTokens(context.parsed)} ${t('dashboard.tokens')}`,
      },
    },
  },
}
</script>

<style scoped>
.dash-charts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.dash-charts__card { display: flex; flex-direction: column; gap: 12px; min-width: 0; container-type: inline-size; }
.dash-charts__title { font-family: var(--st-font-display); font-size: 0.95rem; font-weight: 600; color: var(--st-ink); }
.dash-charts__head, .dash-charts__controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dash-charts__controls { margin-inline-start: auto; }
.dash-charts__controls .st-seg__item { height: 24px; padding-inline: 9px; white-space: nowrap; }
.dark .dash-charts__controls .st-seg__item--active { background: var(--st-brand); color: var(--st-brand-ink); font-weight: 600; }
.dash-charts__refresh { width: 32px; padding: 0; }
.dash-charts__placeholder { display: grid; place-items: center; min-height: 220px; font-size: 0.82rem; color: var(--st-ink-2); }
.dash-charts__distribution { display: flex; align-items: center; flex: 1; gap: 12px; min-width: 0; }
.dash-charts__ring {
  --ring-size: clamp(104px, 26cqi, 176px);
  position: relative;
  width: var(--ring-size);
  height: var(--ring-size);
  flex: none;
}
.dash-charts__table-wrap { flex: 1; min-width: 0; max-height: 220px; overflow: auto; }
.dash-charts__table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 0.76rem; color: var(--st-ink-2); }
.dash-charts__table th, .dash-charts__table td { padding: 6px 3px; text-align: right; overflow-wrap: anywhere; }
.dash-charts__table th:first-child { width: 31%; text-align: left; }
.dash-charts__table thead th:nth-child(2), .dash-charts__table thead th:nth-child(3) { width: 15%; }
.dash-charts__table thead th { position: sticky; top: 0; background: var(--st-bg); text-transform: none; z-index: 1; }
.dash-charts__table tbody tr { border-top: 1px solid var(--st-line); }
.dash-charts__table tbody th { font-weight: 500; color: var(--st-ink); }
.dash-charts__dot { display: inline-block; width: 6px; height: 6px; margin-right: 5px; border-radius: 50%; vertical-align: middle; }
.dash-charts__model { display: inline-block; max-width: calc(100% - 11px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: middle; }
.dash-charts__actual { color: var(--st-brand-text); }

@media (max-width: 1199px) {
  .dash-charts { grid-template-columns: minmax(0, 1fr); }
}
@container (max-width: 430px) {
  .dash-charts__distribution { flex-direction: column; }
  .dash-charts__table-wrap { width: 100%; }
}
</style>
