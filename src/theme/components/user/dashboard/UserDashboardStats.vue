<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UserDashboardStats as UserStatsType } from '@/api/usage'
import { useUserCoreCopy } from '@/composables/copy/userCore'
import type { PlatformQuotaItem } from '@/types'

const props = defineProps<{
  stats: UserStatsType
  balance: number
  isSimple: boolean
  platformQuotas?: PlatformQuotaItem[] | null
}>()

const { c } = useUserCoreCopy()
const { t } = useI18n()

const tokenPeriods = computed(() => {
  const { stats } = props

  return [
    {
      label: 'usercore.dash.todayTokens',
      total: stats?.today_tokens,
      input: stats?.today_input_tokens,
      output: stats?.today_output_tokens,
      cache: (stats?.today_cache_creation_tokens ?? 0) + (stats?.today_cache_read_tokens ?? 0),
    },
    {
      label: 'usercore.dash.totalTokens',
      total: stats?.total_tokens,
      input: stats?.total_input_tokens,
      output: stats?.total_output_tokens,
      cache: (stats?.total_cache_creation_tokens ?? 0) + (stats?.total_cache_read_tokens ?? 0),
    },
  ]
})

function formatBalance(value: number | null | undefined): string {
  const amount = Number(value ?? 0)
  return (Number.isFinite(amount) ? amount : 0).toFixed(2)
}

function formatNumber(value: number | null | undefined): string {
  return Number(value ?? 0).toLocaleString('en-US')
}

function formatTokens(value: number | null | undefined): string {
  const amount = Number(value ?? 0)
  if (!Number.isFinite(amount) || amount <= 0) return '0'
  if (amount >= 1000000000) return trim((amount / 1000000000).toFixed(1)) + 'B'
  if (amount >= 1000000) return trim((amount / 1000000).toFixed(1)) + 'M'
  if (amount >= 1000) return trim((amount / 1000).toFixed(1)) + 'K'
  return String(Math.round(amount))
}

function trim(value: string): string {
  return value.endsWith('.0') ? value.slice(0, -2) : value
}

function formatCost(value: number | null | undefined): string {
  const amount = Number(value ?? 0)
  if (!Number.isFinite(amount) || amount <= 0) return '0.0000'
  return amount.toFixed(4)
}

function formatDuration(ms: number | null | undefined): string {
  const value = Number(ms ?? 0)
  if (!Number.isFinite(value) || value <= 0) return '—'
  if (value < 1000) return Math.round(value) + ' ms'
  return (value / 1000).toFixed(2) + ' s'
}
</script>

<template>
  <div class="st-card st-card--pad dash-stats">
    <div class="dash-stats__grid">
      <div class="dash-stats__section">
        <dl class="st-stat dash-stats__balance">
          <dt class="st-stat__label">{{ c('usercore.dash.balance') }}</dt>
          <dd class="st-stat__value st-num">${{ formatBalance(balance) }}</dd>
        </dl>

        <table class="dash-stats__costs">
          <caption class="st-stat__label">{{ t('usage.costDetails') }}</caption>
          <thead>
            <tr>
              <td></td>
              <th scope="col">{{ c('usercore.actual') }}</th>
              <th scope="col">{{ c('usercore.standard') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{{ c('usercore.today') }}</th>
              <td class="st-num dash-stats__actual">${{ formatCost(stats?.today_actual_cost) }}</td>
              <td class="st-num">${{ formatCost(stats?.today_cost) }}</td>
            </tr>
            <tr>
              <th scope="row">{{ c('usercore.total') }}</th>
              <td class="st-num dash-stats__actual">${{ formatCost(stats?.total_actual_cost) }}</td>
              <td class="st-num">${{ formatCost(stats?.total_cost) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="dash-stats__section dash-stats__tokens">
        <div v-for="period in tokenPeriods" :key="period.label" class="dash-stats__token-period">
          <dl class="st-stat">
            <dt class="st-stat__label">{{ c(period.label) }}</dt>
            <dd class="st-stat__value st-num">{{ formatTokens(period.total) }}</dd>
          </dl>

          <dl class="dash-stats__token-breakdown">
            <div>
              <dt>{{ t('dashboard.input') }}</dt>
              <dd class="st-num">{{ formatTokens(period.input) }}</dd>
            </div>
            <div>
              <dt>{{ t('dashboard.output') }}</dt>
              <dd class="st-num">{{ formatTokens(period.output) }}</dd>
            </div>
            <div>
              <dt>{{ t('dashboard.cache') }}</dt>
              <dd class="st-num">{{ formatTokens(period.cache) }}</dd>
            </div>
          </dl>
        </div>
      </div>

      <section class="dash-stats__section dash-stats__metrics">
        <h2 class="dash-stats__heading">{{ c('usercore.dash.more') }}</h2>
        <dl class="dash-stats__metric-list">
          <div class="dash-stats__metric">
            <dt class="st-stat__label">{{ c('usercore.dash.todayCalls') }}</dt>
            <dd>
              <span class="st-num">{{ formatNumber(stats?.today_requests) }}</span>
              <span class="dash-stats__metric-detail">
                {{ c('usercore.total') }} <span class="st-num">{{ formatNumber(stats?.total_requests) }}</span>
              </span>
            </dd>
          </div>
          <div class="dash-stats__metric">
            <dt class="st-stat__label">{{ c('usercore.dash.keysTitle') }}</dt>
            <dd class="st-num">
              {{ c('usercore.dash.keysMeta', {
                active: formatNumber(stats?.active_api_keys),
                total: formatNumber(stats?.total_api_keys),
              }) }}
            </dd>
          </div>
          <div class="dash-stats__metric">
            <dt class="st-stat__label">{{ c('usercore.dash.speed') }}</dt>
            <dd>
              <span class="st-num">{{ formatTokens(stats?.rpm) }}</span> RPM
              <span class="dash-stats__metric-detail"><span class="st-num">{{ formatTokens(stats?.tpm) }}</span> TPM</span>
            </dd>
          </div>
          <div class="dash-stats__metric">
            <dt class="st-stat__label">{{ c('usercore.dash.latency') }}</dt>
            <dd class="st-num">{{ formatDuration(stats?.average_duration_ms) }}</dd>
          </div>
        </dl>
      </section>
    </div>
  </div>
</template>

<style scoped>
.dash-stats {
  container: dashboard-stats / inline-size;
  min-inline-size: 0;
}

.dash-stats__grid {
  --section-gap: 16px;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--section-gap);
}

.dash-stats__section {
  min-inline-size: 0;
  overflow-wrap: anywhere;
}

.dash-stats__section + .dash-stats__section {
  border-block-start: 1px solid var(--st-line);
  padding-block-start: var(--section-gap);
}

.dash-stats :is(dl, dd, h2) {
  margin: 0;
}

.dash-stats .st-stat__label {
  color: var(--st-ink-2);
}

.dash-stats__balance {
  padding-inline-start: 12px;
  border-inline-start: 2px solid var(--st-brand-line);
}

.dash-stats__balance .st-stat__value {
  color: var(--st-brand-text);
  font-size: clamp(1.75rem, 3.4cqi, 2.4rem);
}

.dash-stats__costs {
  inline-size: 100%;
  margin-block-start: 16px;
  border-collapse: collapse;
  color: var(--st-ink-2);
  font-size: 0.8rem;
}

.dash-stats__costs caption {
  padding-block-end: 4px;
  text-align: start;
  font-weight: 600;
}

.dash-stats__costs :is(th, td) {
  padding-block: 5px;
  padding-inline-start: 8px;
  text-align: end;
  vertical-align: baseline;
}

.dash-stats__costs th {
  font-weight: 500;
}

.dash-stats__costs th[scope='row'] {
  padding-inline-start: 0;
  text-align: start;
}

.dash-stats__costs tbody tr {
  border-block-start: 1px solid var(--st-line);
}

.dash-stats__actual {
  color: var(--st-ink);
  font-weight: 600;
}

.dash-stats__tokens {
  display: grid;
  align-content: start;
  gap: 12px;
}

.dash-stats__token-period {
  display: grid;
  gap: 8px;
}

.dash-stats__token-period + .dash-stats__token-period {
  padding-block-start: 12px;
  border-block-start: 1px solid var(--st-line);
}

.dash-stats__token-breakdown {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  padding: 6px 8px;
  border-radius: var(--st-r-xs);
  background: var(--st-bg-sink);
  font-size: 0.76rem;
  color: var(--st-ink-2);
}

.dash-stats__token-breakdown dd,
.dash-stats__metric dd {
  color: var(--st-ink);
  font-weight: 600;
}

.dash-stats__heading {
  padding-block-end: 4px;
  color: var(--st-ink);
  font-size: 0.85rem;
  font-weight: 600;
}

.dash-stats__metric-list {
  display: grid;
}

.dash-stats__metric {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: baseline;
  gap: 8px;
  padding-block: 6px;
  border-block-start: 1px solid var(--st-line);
  font-size: 0.8rem;
}

.dash-stats__metric dd {
  text-align: end;
}

.dash-stats__metric-detail {
  display: block;
  color: var(--st-ink-2);
  font-weight: 400;
}

@container dashboard-stats (min-width: 30rem) {
  .dash-stats__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dash-stats__grid > .dash-stats__tokens {
    border-block-start: 0;
    border-inline-start: 1px solid var(--st-line);
    padding-block-start: 0;
    padding-inline-start: var(--section-gap);
  }

  .dash-stats__metrics {
    grid-column: 1 / -1;
  }

  .dash-stats__metric-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: var(--section-gap);
  }
}

@container dashboard-stats (min-width: 40rem) {
  .dash-stats__grid {
    --section-gap: 20px;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .dash-stats__grid > .dash-stats__metrics {
    grid-column: auto;
    border-block-start: 0;
    border-inline-start: 1px solid var(--st-line);
    padding-block-start: 0;
    padding-inline-start: var(--section-gap);
  }

  .dash-stats__metric-list {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
