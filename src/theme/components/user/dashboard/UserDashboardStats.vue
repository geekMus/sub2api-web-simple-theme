<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UserDashboardStats as UserStatsType } from '@/api/usage'
import { useUserCoreCopy } from '@/composables/copy/userCore'
import type { PlatformQuotaItem } from '@/types'
import { formatCostFixed, formatTokensK } from '@/utils/format'

const props = defineProps<{
  stats: UserStatsType
  balance: number
  isSimple: boolean
  platformQuotas?: PlatformQuotaItem[] | null
}>()

const { c } = useUserCoreCopy()
const { t, n } = useI18n()

const tokenPeriods = computed(() => {
  const { stats } = props
  return [
    {
      label: 'usercore.dash.todayTokens',
      total: stats.today_tokens,
      input: stats.today_input_tokens,
      output: stats.today_output_tokens,
      cache: (stats.today_cache_creation_tokens ?? 0) + (stats.today_cache_read_tokens ?? 0),
    },
    {
      label: 'usercore.dash.totalTokens',
      total: stats.total_tokens,
      input: stats.total_input_tokens,
      output: stats.total_output_tokens,
      cache: (stats.total_cache_creation_tokens ?? 0) + (stats.total_cache_read_tokens ?? 0),
    },
  ].map(({ label, total, input, output, cache }) => {
    const counts = [
      { label: 'dashboard.input', color: 'dash-stats__input', value: input ?? 0 },
      { label: 'dashboard.output', color: 'dash-stats__output', value: output ?? 0 },
      { label: 'dashboard.cache', color: 'dash-stats__cache', value: cache },
    ].map(part => ({ ...part, value: Math.max(0, Number.isFinite(part.value) ? part.value : 0) }))
    const breakdownTotal = counts.reduce((sum, { value }) => sum + value, 0)
    const parts = counts.map(part => ({ ...part, share: breakdownTotal > 0 ? part.value / breakdownTotal : 0 }))
    return { label, total, parts, segments: parts.filter(({ share }) => share > 0) }
  })
})

function formatShare(share: number): string {
  const unit = { style: 'percent', maximumFractionDigits: 1 } as const
  return share > 0 && share < 0.001 ? '<' + n(0.001, unit) : n(share, unit)
}

function formatBalance(value: number): string {
  return (Number.isFinite(value) ? value : 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatNumber(value: number): string {
  return (value ?? 0).toLocaleString('en-US')
}

function formatCompactTokens(value: number | null | undefined): string {
  const amount = Number(value ?? 0)
  if (!Number.isFinite(amount) || amount <= 0) return '0'
  if (amount >= 1_000_000_000) return trim((amount / 1_000_000_000).toFixed(1)) + 'B'
  if (amount >= 1_000_000) return trim((amount / 1_000_000).toFixed(1)) + 'M'
  if (amount >= 1_000) return trim((amount / 1_000).toFixed(1)) + 'K'
  return String(Math.round(amount))
}

function trim(value: string): string {
  return value.endsWith('.0') ? value.slice(0, -2) : value
}

function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—'
  if (ms < 1000) return Math.round(ms) + ' ms'
  return (ms / 1000).toFixed(2) + ' s'
}
</script>

<template>
  <section class="st-card st-card--pad dash-stats" :aria-label="c('usercore.dash.more')">
    <div class="dash-stats__grid">
      <div class="dash-stats__section dash-stats__finance">
        <div class="dash-stats__copy">
          <p class="st-stat__label">{{ t('common.availableBalance') }}</p>
          <p class="st-stat__value dash-stats__balance st-num">${{ formatBalance(balance) }}</p>
        </div>
        <div class="dash-stats__copy">
          <table class="dash-stats__cost">
            <caption class="st-stat__label">{{ t('usage.costDetails') }}</caption>
            <thead>
              <tr>
                <td></td>
                <th scope="col">{{ t('dashboard.actual') }}</th>
                <th scope="col">{{ t('dashboard.standard') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{{ t('common.today') }}</th>
                <td class="dash-stats__billed st-num">${{ formatCostFixed(stats.today_actual_cost ?? 0) }}</td>
                <td class="st-num">${{ formatCostFixed(stats.today_cost ?? 0) }}</td>
              </tr>
              <tr>
                <th scope="row">{{ t('common.total') }}</th>
                <td class="st-num">${{ formatCostFixed(stats.total_actual_cost ?? 0) }}</td>
                <td class="st-num">${{ formatCostFixed(stats.total_cost ?? 0) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="dash-stats__section dash-stats__tokens">
        <div v-for="period in tokenPeriods" :key="period.label" class="dash-stats__token-period">
          <dl class="dash-stats__token-heading">
            <dt class="st-stat__label">{{ c(period.label) }}</dt>
            <dd class="st-stat__value st-num" :title="formatNumber(period.total)">{{ formatCompactTokens(period.total) }}</dd>
          </dl>
          <div v-if="period.segments.length" class="dash-stats__token-bar" aria-hidden="true">
            <span
              v-for="segment in period.segments"
              :key="segment.label"
              class="dash-stats__token-segment"
              :class="segment.color"
              :style="{ inlineSize: (segment.share * 100) + '%' }"
            ></span>
          </div>
          <dl class="dash-stats__token-breakdown">
            <div v-for="part in period.parts" :key="part.label" :class="part.color">
              <dt>{{ t(part.label) }}</dt>
              <dd class="st-num">
                <strong :title="formatNumber(part.value)">{{ formatCompactTokens(part.value) }}</strong>
                <span class="dash-stats__token-share">{{ formatShare(part.share) }}</span>
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <dl class="dash-stats__section dash-stats__summary">
        <div class="dash-stats__metric">
          <dt class="st-stat__label">{{ t('dashboard.todayRequests') }}</dt>
          <dd class="st-stat__value st-num">{{ formatNumber(stats.today_requests) }}</dd>
          <dd class="dash-stats__meta">{{ t('common.total') }}: <span class="st-num">{{ formatNumber(stats.total_requests) }}</span></dd>
        </div>
        <div class="dash-stats__metric">
          <dt class="st-stat__label">{{ t('dashboard.apiKeys') }}</dt>
          <dd class="st-stat__value st-num">{{ formatNumber(stats.total_api_keys) }}</dd>
          <dd class="dash-stats__meta dash-stats__active"><span class="st-num">{{ formatNumber(stats.active_api_keys) }}</span> {{ t('common.active') }}</dd>
        </div>
        <div class="dash-stats__metric">
          <dt class="st-stat__label">{{ t('dashboard.performance') }}</dt>
          <dd class="st-stat__value st-num">{{ formatTokensK(stats.rpm ?? 0) }} <span class="st-stat__unit">RPM</span></dd>
          <dd class="dash-stats__meta st-num"><span class="dash-stats__emphasis">{{ formatTokensK(stats.tpm ?? 0) }}</span> TPM</dd>
        </div>
        <div class="dash-stats__metric">
          <dt class="st-stat__label">{{ t('dashboard.avgResponse') }}</dt>
          <dd class="st-stat__value st-num">{{ formatDuration(stats.average_duration_ms) }}</dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<style scoped>
.dash-stats { display: flex; min-width: 0; container: dashboard-stats / inline-size; }
.dash-stats__grid { --section-gap: 12px; display: grid; flex: 1; min-width: 0; grid-template-columns: minmax(0, 1fr); }
.dash-stats__section { min-width: 0; overflow-wrap: anywhere; }
.dash-stats__section + .dash-stats__section {
  margin-top: var(--section-gap);
  padding-top: var(--section-gap);
  border-top: 1px solid var(--st-line);
}
.dash-stats :is(dl, dd, p) { margin: 0; }
.dash-stats .st-stat__label { color: var(--st-ink-2); line-height: 1.4; }
.dash-stats__finance { display: flex; flex-direction: column; justify-content: center; gap: 12px; }
.dash-stats__copy { display: flex; flex-direction: column; gap: 4px; }
.dash-stats__finance .dash-stats__balance {
  color: var(--st-brand-text);
  font-size: clamp(1.85rem, 4cqi, 2.65rem);
  font-weight: 650;
  line-height: 1.15;
}
.dash-stats__cost { width: 100%; border-collapse: collapse; font-size: 0.78rem; color: var(--st-ink-2); }
.dash-stats__cost caption { padding-bottom: 4px; text-align: start; }
.dash-stats__cost :is(th, td) {
  padding: 3px 0 3px 6px;
  border: 0;
  font-size: inherit;
  text-align: end;
  vertical-align: baseline;
  letter-spacing: normal;
  text-transform: none;
}
.dash-stats__cost th { font-weight: 500; }
.dash-stats__cost th[scope='row'] { padding-inline-start: 0; text-align: start; }
.dash-stats__cost .dash-stats__billed { font-weight: 650; color: var(--st-ink); }

.dash-stats__tokens { display: grid; align-content: center; gap: 9px; }
.dash-stats__token-period { display: grid; gap: 4px; }
.dash-stats__token-period + .dash-stats__token-period { padding-top: 8px; border-top: 1px solid var(--st-line); }
.dash-stats__token-heading { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.dash-stats__token-heading .st-stat__value { font-size: clamp(1.15rem, 2.2cqi, 1.5rem); }
.dash-stats__token-bar { display: flex; height: 4px; overflow: hidden; border-radius: 999px; }
.dash-stats__token-segment { flex-shrink: 0; background: var(--token-color); }
.dash-stats__input { --token-color: var(--st-chart-1); }
.dash-stats__output { --token-color: var(--st-ok); }
.dash-stats__cache { --token-color: var(--st-ink-3); }
.dash-stats__token-breakdown {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  color: var(--st-ink-2);
  font-size: 0.72rem;
  line-height: 1.35;
}
.dash-stats__token-breakdown > div { min-width: 0; }
.dash-stats__token-breakdown dt::before {
  content: '';
  display: inline-block;
  width: 5px;
  height: 5px;
  margin-inline-end: 3px;
  border-radius: 50%;
  background: var(--token-color);
  vertical-align: 0.12em;
}
.dash-stats__token-breakdown dd { display: grid; margin-top: 2px; }
.dash-stats__token-breakdown strong { color: var(--st-ink); font-weight: 600; }
.dash-stats__token-share { color: var(--st-ink-2); white-space: nowrap; }

.dash-stats__summary { display: grid; grid-auto-rows: 1fr; }
.dash-stats__metric {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-content: center;
  align-items: center;
  gap: 0 8px;
  padding-block: 4px;
}
.dash-stats__metric + .dash-stats__metric { border-top: 1px solid var(--st-line); }
.dash-stats__metric dt { grid-row: 1 / span 2; }
.dash-stats__metric .st-stat__value { text-align: end; font-size: clamp(1rem, 2cqi, 1.25rem); font-weight: 650; }
.dash-stats__meta { grid-column: 2; color: var(--st-ink-2); font-size: 0.76rem; text-align: end; }
.dash-stats__active { color: var(--st-ok); }
.dash-stats__emphasis { color: var(--st-brand-text); }

@container dashboard-stats (min-width: 330px) {
  .dash-stats__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: var(--section-gap); }
  .dash-stats__grid > .dash-stats__tokens {
    margin-top: 0;
    padding-top: 0;
    padding-inline-start: var(--section-gap);
    border-top: 0;
    border-inline-start: 1px solid var(--st-line);
  }
  .dash-stats__summary { grid-column: 1 / -1; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: var(--section-gap); }
  .dash-stats__metric:nth-child(2) { border-top: 0; }
}
@container dashboard-stats (min-width: 620px) {
  .dash-stats__grid { --section-gap: clamp(14px, 2cqi, 24px); grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .dash-stats__grid > .dash-stats__summary {
    grid-column: auto;
    grid-template-columns: minmax(0, 1fr);
    margin-top: 0;
    padding-top: 0;
    padding-inline-start: var(--section-gap);
    border-top: 0;
    border-inline-start: 1px solid var(--st-line);
  }
  .dash-stats__metric:nth-child(2) { border-top: 1px solid var(--st-line); }
}
</style>
