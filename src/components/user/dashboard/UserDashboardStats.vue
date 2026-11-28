<template>
  <div class="dash-stats">
    <div class="dash-stats__grid">
      <article class="st-card st-card--pad st-card--lift dash-stats__tile dash-stats__tile--balance">
        <p class="st-stat__label">{{ c('usercore.dash.balance') }}</p>
        <p class="st-stat__value st-num">${{ formatBalance(balance) }}</p>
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
        <p class="st-stat__value st-num">${{ formatCost(stats?.total_actual_cost || 0) }}</p>
        <p class="dash-stats__tile-meta">{{ c('usercore.today') }} <span class="st-num">${{ formatCost(stats?.today_actual_cost || 0) }}</span></p>
      </article>
    </div>

    <section class="st-card st-card--pad dash-stats__strip">
      <p class="dash-stats__strip-title">{{ c('usercore.dash.more') }}</p>
      <dl class="dash-stats__strip-body">
        <div class="dash-stats__cell">
          <span class="dash-stats__cell-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7">
              <path d="M14.5 4.5l5 5-3 3-1.5-1.5M7.5 9.5l-3 3 2 2 3-3" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M9.5 3.5l3 3M3.5 12.5l3 3" stroke-linecap="round" />
            </svg>
          </span>
          <div class="dash-stats__cell-copy">
            <dt>{{ c('usercore.dash.keysTitle') }}</dt>
            <dd class="st-num">{{ stats?.active_api_keys || 0 }}<span class="dash-stats__cell-sub">/{{ stats?.total_api_keys || 0 }}</span></dd>
          </div>
        </div>
        <div class="dash-stats__cell">
          <span class="dash-stats__cell-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7">
              <path d="M12 3l8 4.5-8 4.5-8-4.5L12 3z" stroke-linejoin="round" />
              <path d="M4 12l8 4.5 8-4.5M4 16.5L12 21l8-4.5" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <div class="dash-stats__cell-copy">
            <dt>{{ c('usercore.dash.totalTokens') }}</dt>
            <dd class="st-num">{{ formatTokens(stats?.total_tokens || 0) }}</dd>
          </div>
        </div>
        <div class="dash-stats__cell">
          <span class="dash-stats__cell-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7">
              <path d="M13 3L5 13h6l-1 8 8-10h-6l1-8z" stroke-linejoin="round" />
            </svg>
          </span>
          <div class="dash-stats__cell-copy">
            <dt>{{ c('usercore.dash.speed') }}</dt>
            <dd class="st-num">{{ formatTokens(stats?.rpm || 0) }}<span class="dash-stats__cell-sub">RPM</span></dd>
          </div>
        </div>
        <div class="dash-stats__cell">
          <span class="dash-stats__cell-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7">
              <circle cx="12" cy="12" r="8.5" />
              <path d="M12 7.5V12l3 2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <div class="dash-stats__cell-copy">
            <dt>{{ c('usercore.dash.latency') }}</dt>
            <dd class="st-num">{{ formatDuration(stats?.average_duration_ms || 0) }}</dd>
          </div>
        </div>
      </dl>
    </section>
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
/* ---- 更多细节：四条并列指标，图标 + 标签 + 数值，用竖线分隔 ---- */
.dash-stats__strip { display: flex; flex-direction: column; gap: 14px; }
.dash-stats__strip-title {
  margin: 0;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--st-ink-3);
}
.dash-stats__strip-body {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 0;
}
.dash-stats__cell {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  padding-inline: 22px;
  border-left: 1px solid var(--st-line);
}
.dash-stats__cell:first-child { padding-left: 0; border-left: 0; }
.dash-stats__cell-mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  flex: none;
  border-radius: 11px;
  border: 1px solid var(--st-line);
  background: var(--st-bg-sink);
  color: var(--st-brand-text);
}
.dash-stats__cell-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.dash-stats__cell dt { font-size: 0.72rem; color: var(--st-ink-3); }
.dash-stats__cell dd {
  margin: 0;
  font-family: var(--st-font-display);
  font-size: 1.18rem;
  font-weight: 650;
  letter-spacing: -0.02em;
  color: var(--st-ink);
}
.dash-stats__cell-sub { margin-left: 3px; font-size: 0.72rem; font-weight: 500; color: var(--st-ink-3); }
@media (max-width: 1023px) {
  .dash-stats__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dash-stats__strip-body { grid-template-columns: repeat(2, minmax(0, 1fr)); row-gap: 16px; }
  .dash-stats__cell { padding-inline: 0; border-left: 0; }
}
</style>
