<template>
  <div class="dash-stats">
    <div class="dash-stats__grid">
      <article class="st-card st-card--pad st-card--lift dash-stats__tile dash-stats__tile--balance">
        <p class="st-stat__label">{{ c('usercore.dash.balance') }}</p>
        <p class="st-stat__value st-num">${{ formatBalance(balance) }}<span class="st-stat__unit">{{ c('usercore.dash.balanceUnit') }}</span></p>
        <p class="dash-stats__tile-meta">{{ c('usercore.available') }}</p>
      </article>
      <article class="st-card st-card--pad st-card--lift dash-stats__tile">
        <p class="st-stat__label">{{ c('usercore.dash.todayCalls') }}</p>
        <p class="st-stat__value st-num">{{ formatNumber(stats?.today_requests || 0) }}</p>
        <p class="dash-stats__tile-meta">{{ c('usercore.total') }} <span class="st-num">{{ formatNumber(stats?.total_requests || 0) }}</span></p>
      </article>
      <article class="st-card st-card--pad st-card--lift dash-stats__tile">
        <p class="st-stat__label">{{ c('usercore.dash.todayTokens') }}</p>
        <p class="st-stat__value st-num">{{ formatTokens(stats?.today_tokens || 0) }}</p>
        <p class="dash-stats__tile-meta">{{ c('usercore.dash.tokensInOut', { input: formatTokens(stats?.today_input_tokens || 0), output: formatTokens(stats?.today_output_tokens || 0) }) }}</p>
      </article>
      <article class="st-card st-card--pad st-card--lift dash-stats__tile">
        <p class="st-stat__label">{{ c('usercore.dash.totalSpend') }}</p>
        <p class="st-stat__value st-num">${{ formatCost(stats?.total_actual_cost || 0) }}<span class="st-stat__unit">{{ c('usercore.dash.balanceUnit') }}</span></p>
        <p class="dash-stats__tile-meta">{{ c('usercore.today') }} <span class="st-num">${{ formatCost(stats?.today_actual_cost || 0) }}</span></p>
      </article>
    </div>

    <div class="st-card st-card--pad dash-stats__strip">
      <p class="st-rule-title">{{ c('usercore.dash.more') }}</p>
      <dl class="dash-stats__strip-body">
        <div class="dash-stats__cell">
          <dt>{{ c('usercore.dash.keysTitle') }}</dt>
          <dd class="st-num">{{ stats?.active_api_keys || 0 }}<span class="dash-stats__cell-sub">/{{ stats?.total_api_keys || 0 }}</span></dd>
        </div>
        <div class="dash-stats__cell">
          <dt>{{ c('usercore.dash.totalTokens') }}</dt>
          <dd class="st-num">{{ formatTokens(stats?.total_tokens || 0) }}</dd>
        </div>
        <div class="dash-stats__cell">
          <dt>{{ c('usercore.dash.speed') }}</dt>
          <dd class="st-num">{{ formatTokens(stats?.rpm || 0) }}<span class="dash-stats__cell-sub">RPM</span></dd>
        </div>
        <div class="dash-stats__cell">
          <dt>{{ c('usercore.dash.latency') }}</dt>
          <dd class="st-num">{{ formatDuration(stats?.average_duration_ms || 0) }}</dd>
        </div>
      </dl>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { UserDashboardStats as UserStatsType } from '@/api/usage'
import type { PlatformQuotaItem } from '@/types'
import { useUserCoreCopy } from '@/composables/copy/userCore'

defineProps<{
  stats: UserStatsType
  balance: number
  isSimple: boolean
  platformQuotas?: PlatformQuotaItem[] | null
}>()

const { c } = useUserCoreCopy()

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

<style scoped>
.dash-stats { display: flex; flex-direction: column; gap: 12px; }
.dash-stats__grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.dash-stats__tile { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.dash-stats__tile-meta { margin-top: auto; font-size: 0.76rem; color: var(--st-ink-3); }
.dash-stats__tile--balance { border-color: var(--st-brand-line); background: linear-gradient(150deg, var(--st-brand-soft), transparent 65%), var(--st-bg); }
.dash-stats__tile--balance .st-stat__value { color: var(--st-brand-text); }
.dash-stats__strip { display: flex; flex-direction: column; gap: 10px; }
.dash-stats__strip-body { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 0; }
.dash-stats__cell { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.dash-stats__cell dt { font-size: 0.74rem; color: var(--st-ink-3); }
.dash-stats__cell dd { margin: 0; font-family: var(--st-font-display); font-size: 1.02rem; font-weight: 600; color: var(--st-ink); letter-spacing: -0.02em; }
.dash-stats__cell-sub { margin-left: 2px; font-size: 0.7rem; font-weight: 500; color: var(--st-ink-3); }
@media (max-width: 1023px) {
  .dash-stats__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dash-stats__strip-body { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
