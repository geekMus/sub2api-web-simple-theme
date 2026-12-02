import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { HealthState, MonitorCoverage, MonitorHealth, MonitorMatrixRow } from '@/api/channelMonitorV2'
import type { GroupPlatform } from '@/types'
import { platformLabel } from '@/utils/platformColors'
import { formatDateTime } from '@/utils/format'
import { formatMonitorMs, formatMonitorPercent, formatMonitorTokensPerSecond, healthModeScore, type HealthDisplayMode } from './monitorFormat'

export interface MonitorChannelProps {
  rows: MonitorMatrixRow[]
  coverage: MonitorCoverage
  healthMode: HealthDisplayMode
  showThroughput: boolean
}

export const monitorStateLabels = {
  healthy: 'channelMonitorV2.matrix.healthyLegend',
  warning: 'channelMonitorV2.matrix.warningLegend',
  critical: 'channelMonitorV2.matrix.criticalLegend',
  unknown: 'channelMonitorV2.matrix.unknownLegend',
} as const

export function useMonitorChannels(props: MonitorChannelProps, historyLimit = 24) {
  const { t, locale } = useI18n()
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
    const first = Math.max(Math.floor(start / step), last - historyLimit + 1)
    return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step)
  })

  const channels = computed(() => props.rows.map(row => {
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
  return channels
}
