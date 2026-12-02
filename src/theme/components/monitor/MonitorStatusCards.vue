<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { HealthState, MonitorCoverage, MonitorHealth, MonitorMatrixRow } from '@/api/channelMonitorV2'
import type { GroupPlatform } from '@/types'
import { platformLabel } from '@/utils/platformColors'
import { formatDateTime } from '@/utils/format'
import PlatformIcon from '@/theme/components/common/PlatformIcon.vue'
import EmptyState from '@/theme/components/common/EmptyState.vue'
import { formatMonitorMs, formatMonitorPercent, formatMonitorTokensPerSecond, healthModeScore, type HealthDisplayMode } from './monitorFormat'

const props = defineProps<{
  rows: MonitorMatrixRow[]
  coverage: MonitorCoverage
  healthMode: HealthDisplayMode
  showThroughput: boolean
}>()
const { t, locale } = useI18n()
const stateLabels = {
  healthy: 'channelMonitorV2.matrix.healthyLegend',
  warning: 'channelMonitorV2.matrix.warningLegend',
  critical: 'channelMonitorV2.matrix.criticalLegend',
  unknown: 'channelMonitorV2.matrix.unknownLegend',
} as const

function stateOf(health: MonitorHealth, count: number): HealthState {
  if (!(count > 0)) return 'unknown'
  const mode = props.healthMode
  const score = healthModeScore(health, mode)
  if (score != null) return score >= 80 ? 'healthy' : score >= 50 ? 'warning' : 'critical'
  if (mode === 'ttft') return 'unknown'
  return (mode === 'success' ? health.error_rate : mode === 'cache' ? health.cache : health.overall) ?? 'unknown'
}

const historyStarts = computed(() => {
  const step = Math.max(60, props.coverage.bucket_seconds) * 1000
  const start = Date.parse(props.coverage.requested_start)
  const requestedEnd = Date.parse(props.coverage.requested_end ?? '')
  const end = requestedEnd > start ? requestedEnd : Date.parse(props.coverage.data_through)
  if (!Number.isFinite(step) || !(end > start)) return []
  const last = Math.ceil(end / step) - 1
  const first = Math.max(Math.floor(start / step), last - 23)
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step)
})

const cards = computed(() => props.rows.map(row => {
  const { metrics } = row
  const modelName = row.model === '__other__' ? t('channelMonitorV2.otherModels') : row.model
  const buckets = new Map((row.buckets ?? []).map(bucket => [Date.parse(bucket.bucket_start), bucket]))
  const hasTraffic = metrics.request_count > 0
  return {
    key: JSON.stringify([row.platform, row.group_id, row.model]),
    platform: row.platform as GroupPlatform,
    name: modelName || row.group_name || (row.group_id ? '#' + row.group_id : platformLabel(row.platform)),
    subtitle: row.model || row.group_id ? [platformLabel(row.platform), row.model && (row.group_name || (row.group_id ? '#' + row.group_id : ''))].filter(Boolean).join(' / ') : '',
    state: stateOf(row.health, metrics.request_count),
    stats: [
      { label: t('channelMonitorV2.metrics.successRate'), value: hasTraffic ? formatMonitorPercent(1 - metrics.error_rate) : '—' },
      { label: t('channelMonitorV2.metrics.ttftP50'), value: formatMonitorMs(metrics.ttft.p50_ms) },
      { label: t('channelMonitorV2.metrics.cacheRate'), value: hasTraffic ? formatMonitorPercent(metrics.cache_rate) : '—' },
      ...(props.showThroughput ? [{ label: t('channelMonitorV2.metrics.tps'), value: hasTraffic ? formatMonitorTokensPerSecond(metrics.tpm) : '—' }] : []),
    ],
    history: historyStarts.value.map(start => {
      const bucket = buckets.get(start)
      return {
        key: start,
        label: formatDateTime(new Date(start), { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }, locale.value),
        state: bucket ? stateOf(bucket.health, bucket.metrics.request_count) : 'unknown',
      }
    }),
  }
}))
</script>

<template>
  <section aria-labelledby="monitor-card-title">
    <div class="monitor-cards__head">
      <h2 id="monitor-card-title" class="st-display-3">{{ t('channelMonitorV2.cards.title') }}</h2>
      <ul v-if="cards.length" class="monitor-cards__legend" :aria-label="t('channelMonitorV2.matrix.legendAria')">
        <li v-for="(label, state) in stateLabels" :key="state" :data-health="state">
          <i class="monitor-cards__dot" aria-hidden="true"></i>{{ t(label) }}
        </li>
      </ul>
    </div>
    <div v-if="cards.length" class="monitor-cards">
      <article v-for="card in cards" :key="card.key" class="st-card monitor-card" :data-health="card.state">
        <header class="monitor-card__head">
          <span class="monitor-card__icon" aria-hidden="true"><PlatformIcon :platform="card.platform" size="sm" /></span>
          <div class="monitor-card__name">
            <h3 :title="card.name">{{ card.name }}</h3>
            <p v-if="card.subtitle">{{ card.subtitle }}</p>
          </div>
          <span class="monitor-card__state" :title="t(stateLabels[card.state])">
            <i class="monitor-cards__dot" aria-hidden="true"></i>{{ t('channelMonitorV2.cards.' + card.state) }}
          </span>
        </header>
        <dl class="monitor-card__metrics">
          <div v-for="metric in card.stats" :key="metric.label">
            <dt>{{ metric.label }}</dt>
            <dd class="st-num">{{ metric.value }}</dd>
          </div>
        </dl>
        <div class="monitor-card__history">
          <span>{{ t('channelMonitorV2.cards.history') }}</span>
          <div v-if="card.history.length" class="monitor-card__buckets">
            <span v-for="bucket in card.history" :key="bucket.key" :data-health="bucket.state" role="img"
              :title="bucket.label + ' · ' + t(stateLabels[bucket.state])" :aria-label="bucket.label + ' · ' + t(stateLabels[bucket.state])"></span>
          </div>
          <span v-else class="monitor-card__empty">{{ t('channelMonitorV2.cards.unknown') }}</span>
        </div>
      </article>
    </div>
    <div v-else class="st-card st-card--pad">
      <EmptyState :title="t('channelMonitorV2.empty.title')" :description="t('channelMonitorV2.empty.description')" />
    </div>
  </section>
</template>

<style scoped>
[data-health] { --monitor-health: var(--st-ink-3); }
[data-health='healthy'] { --monitor-health: var(--st-ok); }
[data-health='warning'] { --monitor-health: var(--st-warn); }
[data-health='critical'] { --monitor-health: var(--st-danger); }
.monitor-cards__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin-bottom: 12px; }
.monitor-cards__head h2 { margin: 0; }
.monitor-cards__legend { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 0; padding: 0; list-style: none; font-size: 0.74rem; color: var(--st-ink-2); }
.monitor-cards__legend li, .monitor-card__state { display: inline-flex; align-items: center; gap: 5px; }
.monitor-cards__dot { width: 7px; height: 7px; flex: none; border-radius: 50%; background: var(--monitor-health); }
.monitor-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: var(--st-console-gap, 16px); }
.monitor-card { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 14px; }
.monitor-card__head { display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; align-items: center; gap: 10px; }
.monitor-card__icon { display: grid; width: 34px; height: 34px; place-items: center; border-radius: var(--st-r-sm); background: var(--st-bg-soft); color: var(--st-ink); }
.monitor-card__name { min-width: 0; }
.monitor-card__name h3, .monitor-card__name p { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin: 0; }
.monitor-card__name h3 { color: var(--st-ink); font-size: 0.92rem; font-weight: 650; }
.monitor-card__name p { color: var(--st-ink-2); font-size: 0.72rem; }
.monitor-card__state { max-width: 110px; padding: 3px 7px; border-radius: 999px; background: color-mix(in srgb, var(--monitor-health) 13%, var(--st-bg)); color: var(--st-ink-2); font-size: 0.72rem; }
.monitor-card__metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(58px, 1fr)); gap: 6px; margin: 0; }
.monitor-card__metrics > div { min-width: 0; }
.monitor-card__metrics dt { color: var(--st-ink-2); font-size: 0.72rem; }
.monitor-card__metrics dd { margin: 2px 0 0; color: var(--st-ink); font-weight: 600; overflow-wrap: anywhere; }
.monitor-card__history { display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px solid var(--st-line); color: var(--st-ink-2); font-size: 0.72rem; }
.monitor-card__buckets { display: flex; gap: 3px; }
.monitor-card__buckets > span { flex: 1; min-width: 0; height: 14px; border-radius: 3px; background: var(--monitor-health); }
.monitor-card__empty { color: var(--st-ink-3); }
</style>
