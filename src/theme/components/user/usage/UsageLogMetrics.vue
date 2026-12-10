<template>
  <dl class="usage-metrics st-num" :class="'usage-metrics--' + kind">
    <div
      v-for="metric in metrics"
      :key="metric.key"
      class="usage-metrics__item"
      :class="metric.severity && 'usage-metrics__item--' + metric.severity"
      :data-metric="metric.key"
      :title="metric.icon ? metric.label + ' · ' + metric.value : undefined"
    >
      <dt :title="metric.hint">
        <template v-if="metric.icon">
          <Icon :name="metric.icon" size="sm" class="usage-metrics__icon" aria-hidden="true" />
          <span class="sr-only">{{ metric.label }}</span>
        </template>
        <template v-else>{{ metric.label }}</template>
      </dt>
      <dd>{{ metric.value }}</dd>
    </div>
  </dl>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UsageLog } from '@/types'
import Icon from '@/theme/components/icons/Icon.vue'
import { isImageUsage } from '@/utils/billingMode'
import { formatImageBillingSize, textInputTokens, textOutputTokens } from '@/utils/imageUsage'
import { durationSeverity, firstTokenSeverity, formatUsageOutputRate, type LatencySeverity } from '@/utils/latencyHealth'

const props = defineProps<{ log: UsageLog; kind: 'tokens' | 'latency' }>()
const { t, n } = useI18n()

interface Metric {
  key: string
  label: string
  value: string
  icon?: InstanceType<typeof Icon>['$props']['name']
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
      { key: 'image-count', label: t('usage.imageCount'), value: n(log.image_count) + t('usage.imageUnit'), icon: 'grid' },
      { key: 'image-size', label: t('usage.imageBillingSize'), value: formatImageBillingSize(log, t), icon: 'cube' },
    ]
  }

  const counts = [
    { key: 'input', label: 'usage.in', icon: 'arrowDown', count: textInputTokens(log) },
    { key: 'output', label: 'usage.out', icon: 'arrowUp', count: textOutputTokens(log) },
    { key: 'cache-read', label: 'usage.cacheReadTokensLabel', icon: 'inbox', count: log.cache_read_tokens },
    { key: 'cache-write', label: 'usage.cacheCreationTokensLabel', icon: 'database', count: log.cache_creation_tokens },
    { key: 'image-input', label: 'usage.imageInputTokens', icon: 'download', count: log.image_input_tokens ?? 0 },
    { key: 'image-output', label: 'usage.imageOutputTokens', icon: 'upload', count: log.image_output_tokens ?? 0 },
  ] as const
  return counts.filter(({ key, count }) => key === 'input' || key === 'output' || count > 0)
    .map(({ key, label, icon, count }) => ({ key, label: t(label), icon, value: n(count) }))
}

const metrics = computed(() => props.kind === 'latency' ? getLatencyMetrics(props.log) : getTokenMetrics(props.log))
</script>

<style scoped>
.usage-metrics {
  display: grid;
  width: fit-content;
  max-width: 100%;
  margin: 0;
  font-size: 0.76rem;
  line-height: 1.42;
}
.usage-metrics__item { display: grid; grid-template-columns: subgrid; grid-column: 1 / -1; align-items: center; }
.usage-metrics__item dt { color: var(--st-ink-2); }
.usage-metrics__item dd { margin: 0; color: var(--st-ink); font-weight: 550; }
.usage-metrics--tokens { grid-template-columns: max-content max-content; gap: 2px 8px; }
/* 数字整块不折行：列宽不够时应当撑开列，而不是把 "326,7" 拆成两行 */
.usage-metrics--tokens dd { white-space: nowrap; font-variant-numeric: tabular-nums; }
.usage-metrics--tokens .usage-metrics__item { min-height: 18px; }
.usage-metrics__icon { display: block; width: 13px; height: 13px; color: var(--st-brand-text); flex: none; }
[data-metric='input'] .usage-metrics__icon { color: var(--st-ok); }
[data-metric='output'] .usage-metrics__icon { color: var(--st-warn); }
[data-metric='cache-write'] .usage-metrics__icon { color: var(--st-ink-2); }
.usage-metrics--latency { grid-template-columns: max-content minmax(0, 1fr); column-gap: 8px; }
/* 左侧竖条：3px 比原来的 2px 更实，窄屏下也不会「消失」 */
.usage-metrics--latency .usage-metrics__item { border-inline-start: 3px solid var(--latency-color, var(--st-line-2)); padding-inline-start: 8px; }
.usage-metrics--latency .usage-metrics__item:first-child { border-start-start-radius: 2px; }
.usage-metrics--latency .usage-metrics__item:last-child { border-end-start-radius: 2px; }
.usage-metrics--latency dd { color: var(--latency-color, var(--st-ink)); white-space: nowrap; }
.usage-metrics__item--good { --latency-color: var(--st-ok); }
.usage-metrics__item--warn, .usage-metrics__item--slow { --latency-color: var(--st-warn); }
.usage-metrics__item--critical { --latency-color: var(--st-danger); }
</style>
