<template>
  <section class="dash-stats st-card st-card--pad" :aria-label="c('usercore.dash.more')">
    <div class="dash-stats__grid">
      <div class="dash-stats__pair">
        <article class="dash-stats__tile">
          <div class="dash-stats__copy">
            <p class="st-stat__label">{{ t('common.availableBalance') }}</p>
            <p class="st-stat__value dash-stats__emphasis st-num">${{ formatBalance(balance) }}</p>
          </div>
        </article>
        <article class="dash-stats__tile">
          <div class="dash-stats__copy">
            <p class="st-stat__label">{{ t('usage.costDetails') }}</p>
            <table class="dash-stats__cost st-num" :aria-label="t('usage.costDetails')">
              <thead><tr>
                <td></td>
                <th scope="col">{{ t('dashboard.actual') }}</th>
                <th scope="col">{{ t('dashboard.standard') }}</th>
              </tr></thead>
              <tbody>
                <tr>
                  <th scope="row">{{ t('common.today') }}</th>
                  <td class="dash-stats__billed">${{ formatCostFixed(stats.today_actual_cost ?? 0) }}</td>
                  <td>${{ formatCostFixed(stats.today_cost ?? 0) }}</td>
                </tr>
                <tr>
                  <th scope="row">{{ t('common.total') }}</th>
                  <td>${{ formatCostFixed(stats.total_actual_cost ?? 0) }}</td>
                  <td>${{ formatCostFixed(stats.total_cost ?? 0) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>
      </div>

      <div class="dash-stats__pair dash-stats__tokens">
        <article v-for="card in tokenCards" :key="card.label" class="dash-stats__tile">
          <div class="dash-stats__copy">
            <p class="st-stat__label">{{ t(card.label) }}</p>
            <p class="st-stat__value st-num">{{ formatTokensK(card.total) }}</p>
            <div v-if="card.parts.some(part => part.value > 0)" class="dash-stats__bar" aria-hidden="true">
              <span v-for="part in card.parts" :key="part.label" :class="part.color" :style="{ flexGrow: part.value }"></span>
            </div>
            <p class="dash-stats__meta dash-stats__numbers">
              <span v-for="part in card.parts" :key="part.label">
                <i :class="part.color" aria-hidden="true"></i>{{ t(part.label) }}: <span class="st-num">{{ formatTokensK(part.value) }}</span>
              </span>
            </p>
          </div>
        </article>
      </div>

      <div class="dash-stats__summary">
        <article class="dash-stats__tile">
          <div class="dash-stats__copy">
            <p class="st-stat__label">{{ t('dashboard.todayRequests') }}</p>
            <p class="st-stat__value st-num">{{ formatNumber(stats.today_requests) }}</p>
            <p class="dash-stats__meta">{{ t('common.total') }}: <span class="st-num">{{ formatNumber(stats.total_requests) }}</span></p>
          </div>
        </article>
        <article class="dash-stats__tile">
          <div class="dash-stats__copy">
            <p class="st-stat__label">{{ t('dashboard.apiKeys') }}</p>
            <p class="st-stat__value st-num">{{ formatNumber(stats.total_api_keys) }}</p>
            <p class="dash-stats__meta dash-stats__active">{{ formatNumber(stats.active_api_keys) }} {{ t('common.active') }}</p>
          </div>
        </article>
        <article class="dash-stats__tile">
          <div class="dash-stats__copy">
            <p class="st-stat__label">{{ t('dashboard.performance') }}</p>
            <p class="st-stat__value st-num">{{ formatTokensK(stats.rpm ?? 0) }} <span class="st-stat__unit">RPM</span></p>
            <p class="dash-stats__meta st-num"><span class="dash-stats__emphasis">{{ formatTokensK(stats.tpm ?? 0) }}</span> TPM</p>
          </div>
        </article>
        <article class="dash-stats__tile">
          <div class="dash-stats__copy">
            <p class="st-stat__label">{{ t('dashboard.avgResponse') }}</p>
            <p class="st-stat__value st-num">{{ formatDuration(stats.average_duration_ms) }}</p>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UserDashboardStats as UserStatsType } from '@/api/usage'
import type { PlatformQuotaItem } from '@/types'
import { useUserCoreCopy } from '@/composables/copy/userCore'
import { formatCostFixed, formatTokensK } from '@/utils/format'

const props = defineProps<{
  stats: UserStatsType
  balance: number
  isSimple: boolean
  platformQuotas?: PlatformQuotaItem[] | null
}>()

const { t } = useI18n()
const { c } = useUserCoreCopy()
const tokenCards = computed(() => {
  const { stats } = props
  return [
    {
      label: 'dashboard.todayTokens',
      total: stats.today_tokens ?? 0,
      parts: [
        { label: 'dashboard.input', color: 'dash-stats__input', value: stats.today_input_tokens ?? 0 },
        { label: 'dashboard.output', color: 'dash-stats__output', value: stats.today_output_tokens ?? 0 },
        { label: 'dashboard.cache', color: 'dash-stats__cache', value: (stats.today_cache_creation_tokens ?? 0) + (stats.today_cache_read_tokens ?? 0) },
      ],
    },
    {
      label: 'dashboard.totalTokens',
      total: stats.total_tokens ?? 0,
      parts: [
        { label: 'dashboard.input', color: 'dash-stats__input', value: stats.total_input_tokens ?? 0 },
        { label: 'dashboard.output', color: 'dash-stats__output', value: stats.total_output_tokens ?? 0 },
        { label: 'dashboard.cache', color: 'dash-stats__cache', value: (stats.total_cache_creation_tokens ?? 0) + (stats.total_cache_read_tokens ?? 0) },
      ],
    },
  ]
})

function formatBalance(value: number): string {
  const amount = Number(value ?? 0)
  return (Number.isFinite(amount) ? amount : 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatNumber(value: number): string {
  return (value ?? 0).toLocaleString('en-US')
}

function formatDuration(ms: number): string {
  const value = Number(ms ?? 0)
  if (!Number.isFinite(value) || value <= 0) return '—'
  if (value < 1000) return Math.round(value) + ' ms'
  return (value / 1000).toFixed(2) + ' s'
}
</script>

<style scoped>
.dash-stats { display: flex; min-width: 0; container-type: inline-size; }
.dash-stats__grid {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: clamp(14px, 2cqi, 24px);
  min-width: 0;
}
.dash-stats__pair {
  display: grid;
  grid-row: span 2;
  grid-template-rows: subgrid;
  min-width: 0;
}
.dash-stats__tile {
  min-width: 0;
  padding-block: 4px 6px;
}
.dash-stats__pair > article + article { padding-top: 10px; }
.dash-stats__tokens { grid-template-rows: auto auto; align-content: center; row-gap: 14px; }
.dash-stats__tokens > .dash-stats__tile { padding-block: 0; }
.dash-stats__grid > div + div { border-inline-start: 1px solid var(--st-line); padding-inline-start: clamp(14px, 2cqi, 24px); }
.dash-stats__copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.dash-stats__copy .st-stat__label {
  line-height: 1.4;
  color: var(--st-ink-2);
}
.dash-stats__copy .st-stat__value {
  font-size: clamp(1.35rem, 2.75cqi, 1.72rem);
  font-weight: 650;
}
.dash-stats__copy .st-stat__value.dash-stats__emphasis {
  font-size: clamp(1.85rem, 4cqi, 2.65rem);
  line-height: 1.15;
}
.dash-stats__meta { font-size: 0.76rem; font-weight: 400; color: var(--st-ink-2); }
.dash-stats__emphasis { color: var(--st-brand-text); }
.dash-stats__active { color: var(--st-ok); }
.dash-stats__numbers { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; }

.dash-stats__cost { width: 100%; border-collapse: collapse; font-size: 0.78rem; color: var(--st-ink-2); }
.dash-stats__cost th { font-weight: 500; letter-spacing: normal; text-transform: none; }
.dash-stats__cost th, .dash-stats__cost td { padding: 3px 0; text-align: end; vertical-align: baseline; }
.dash-stats__cost th[scope="row"] { text-align: start; }
.dash-stats__cost .dash-stats__billed { font-weight: 650; color: var(--st-ink); }
.dash-stats__bar { display: flex; height: 5px; border-radius: 4px; overflow: hidden; }
.dash-stats__bar span { flex-basis: 0; }
.dash-stats__input { background: var(--st-chart-1); }
.dash-stats__output { background: var(--st-ok); }
.dash-stats__cache { background: var(--st-ink-3); }
.dash-stats__numbers > span { white-space: nowrap; }
.dash-stats__numbers i { display: inline-block; width: 6px; height: 6px; margin-inline-end: 4px; vertical-align: middle; border-radius: 50%; }

.dash-stats__summary {
  display: grid;
  grid-row: span 2;
  grid-template-rows: repeat(4, 1fr);
  min-width: 0;
}
.dash-stats__summary .dash-stats__tile { display: grid; align-content: center; padding-block: 4px; }
.dash-stats__summary .dash-stats__tile + .dash-stats__tile { border-top: 1px solid var(--st-line); }
.dash-stats__summary .dash-stats__copy {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0 8px;
  align-items: center;
}
.dash-stats__summary .st-stat__label { grid-row: 1 / span 2; }
.dash-stats__summary .st-stat__value { text-align: end; font-size: clamp(1rem, 2cqi, 1.25rem); }
.dash-stats__summary .dash-stats__meta { grid-column: 2; text-align: end; }

@container (max-width: 620px) {
  .dash-stats__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dash-stats__grid > .dash-stats__summary {
    grid-column: 1 / -1;
    grid-row: auto;
    grid-template: auto auto / repeat(2, minmax(0, 1fr));
    gap: 0 16px;
    border-inline-start: 0;
    border-top: 1px solid var(--st-line);
    padding-inline-start: 0;
  }
  .dash-stats__summary .dash-stats__tile:nth-child(2) { border-top: 0; }
}
@container (max-width: 330px) {
  .dash-stats__grid { grid-template-columns: minmax(0, 1fr); }
  .dash-stats__grid > .dash-stats__pair { border-inline-start: 0; padding-inline-start: 0; }
  .dash-stats__pair + .dash-stats__pair { border-top: 1px solid var(--st-line); }
  .dash-stats__grid > .dash-stats__summary { grid-template-columns: minmax(0, 1fr); }
  .dash-stats__summary .dash-stats__tile:nth-child(2) { border-top: 1px solid var(--st-line); }
}
</style>
