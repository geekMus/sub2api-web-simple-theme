<template>
  <dl class="usage-metrics st-num" :class="'usage-metrics--' + kind">
    <div
      v-for="metric in metrics"
      :key="metric.key"
      class="usage-metrics__item"
      :class="{ 'usage-metrics__item--wide': metric.wide }"
      :data-metric="metric.key"
    >
      <dt :title="metric.hint">{{ metric.label }}</dt>
      <dd :class="metric.severity && 'usage-metrics__value--' + metric.severity">{{ metric.value }}</dd>
    </div>
  </dl>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UsageLog } from '@/types'
import { isImageUsage } from '@/utils/billingMode'
import { formatImageBillingSize, textInputTokens, textOutputTokens } from '@/utils/imageUsage'
import { durationSeverity, firstTokenSeverity, formatUsageOutputRate, type LatencySeverity } from '@/utils/latencyHealth'

const props = defineProps<{ log: UsageLog; kind: 'tokens' | 'latency' }>()
const { t, n } = useI18n()

interface Metric {
  key: string
  label: string
  value: string
  wide?: boolean
  hint?: string
  severity?: LatencySeverity
}

function formatLatency(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '—'
  if (ms < 1000) return n(Math.round(ms)) + ' ms'
  return (ms / 1000).toFixed(2) + ' s'
}

function getLatencyMetrics(log: UsageLog): Metric[] {
  const firstToken = formatLatency(log.first_token_ms)
  const duration = formatLatency(log.duration_ms)
  return [
    {
      key: 'first-token',
      label: t('usage.latencyFirstToken'),
      hint: t('usage.firstToken'),
      value: firstToken,
      severity: log.first_token_ms != null && firstToken !== '—' ? firstTokenSeverity(log.first_token_ms) : undefined,
    },
    {
      key: 'duration',
      label: t('usage.latencyDuration'),
      value: duration,
      severity: log.duration_ms != null && duration !== '—' ? durationSeverity(log.duration_ms) : undefined,
    },
    {
      key: 'output-tps',
      label: t('usage.outputTps'),
      hint: t('usage.outputTpsHint'),
      value: formatUsageOutputRate(log),
    },
  ]
}

function getTokenMetrics(log: UsageLog): Metric[] {
  if (isImageUsage(log)) {
    return [
      { key: 'image-count', label: t('usage.imageCount'), value: n(log.image_count), wide: true },
      { key: 'image-size', label: t('usage.imageBillingSize'), value: formatImageBillingSize(log, t), wide: true },
    ]
  }

  const counts = [
    { key: 'input', label: 'usage.in', count: textInputTokens(log), always: true },
    { key: 'output', label: 'usage.out', count: textOutputTokens(log), always: true },
    { key: 'cache-read', label: 'usage.cacheReadTokensLabel', count: log.cache_read_tokens },
    { key: 'cache-write', label: 'usage.cacheCreationTokensLabel', count: log.cache_creation_tokens },
    { key: 'image-input', label: 'usage.imageInputTokens', count: log.image_input_tokens ?? 0, wide: true },
    { key: 'image-output', label: 'usage.imageOutputTokens', count: log.image_output_tokens ?? 0, wide: true },
  ]
  return counts.filter(({ count, always }) => always || count > 0)
    .map(({ key, label, count, wide }) => ({ key, label: t(label), value: n(count), wide }))
}

const metrics = computed(() => props.kind === 'latency' ? getLatencyMetrics(props.log) : getTokenMetrics(props.log))
</script>

<style scoped>
.usage-metrics {
  display: grid;
  gap: 3px 12px;
  width: 100%;
  margin: 0;
  color: var(--st-ink-2);
  font-size: 0.75rem;
  line-height: 1.45;
}
.usage-metrics--tokens { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.usage-metrics__item { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; min-width: 0; }
.usage-metrics__item--wide { grid-column: 1 / -1; }
.usage-metrics__item dt { color: var(--st-ink-2); }
.usage-metrics__item dd { margin: 0; color: var(--st-ink); font-weight: 550; text-align: end; }
.usage-metrics__item:not(.usage-metrics__item--wide) dd { white-space: nowrap; }
.usage-metrics__item dd.usage-metrics__value--warn,
.usage-metrics__item dd.usage-metrics__value--slow { color: var(--st-warn); }
.usage-metrics__item dd.usage-metrics__value--critical { color: var(--st-danger); }
</style>
