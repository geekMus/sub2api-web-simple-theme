<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatDateTime } from '@/utils/format'
import BaseDialog from '@/theme/components/common/BaseDialog.vue'
import EmptyState from '@/theme/components/common/EmptyState.vue'
import PlatformIcon from '@/theme/components/common/PlatformIcon.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import { monitorStateLabels, useMonitorChannels, type MonitorChannelProps } from './useMonitorChannels'

const props = defineProps<MonitorChannelProps>()
const { t, locale } = useI18n()
const channels = useMonitorChannels(props, 60)
const selectedKey = ref<string | null>(null)
const selected = computed(() => channels.value.find(channel => channel.key === selectedKey.value))
const metricLabels = computed(() => [
  t('channelMonitorV2.metrics.successRate'),
  t('channelMonitorV2.metrics.ttftP50'),
  t('channelMonitorV2.metrics.cacheRate'),
  ...(props.showThroughput ? [t('channelMonitorV2.metrics.tps')] : []),
])
const bucketLabel = computed(() => {
  const seconds = props.coverage.bucket_seconds
  const unit = seconds >= 86400 ? 'days' : seconds >= 3600 ? 'hours' : 'minutes'
  const divisor = unit === 'days' ? 86400 : unit === 'hours' ? 3600 : 60
  return t('channelMonitorV2.bucket.' + unit, { count: seconds / divisor })
})
const windowLabel = computed(() => [props.coverage.requested_start, props.coverage.requested_end || props.coverage.data_through]
  .map(value => formatDateTime(value, undefined, locale.value)).join(' — '))

watch(channels, () => {
  if (!selected.value) selectedKey.value = null
})
</script>

<template>
  <section class="monitor-list" :style="{ '--monitor-metrics': metricLabels.length }" :aria-label="t('channelMonitorV2.list.title')">
    <header class="monitor-list__heading">
      <h2 class="st-display-3">{{ t('channelMonitorV2.list.title') }}</h2>
      <ul class="monitor-list__legend" :aria-label="t('channelMonitorV2.matrix.legendAria')">
        <li v-for="(label, state) in monitorStateLabels" :key="state" :data-health="state">
          <i class="monitor-list__dot" aria-hidden="true"></i>{{ t(label) }}
        </li>
      </ul>
    </header>

    <div v-if="channels.length" class="monitor-list__surface st-card">
      <div class="monitor-list__row monitor-list__columns" aria-hidden="true">
        <span>{{ t('channelMonitorV2.matrix.dimension') }}</span>
        <span>{{ t('channelMonitorV2.list.health') }}</span>
        <span v-for="label in metricLabels" :key="label">{{ label }}</span>
        <span>{{ t('channelMonitorV2.cards.history') }}</span>
        <span></span>
      </div>
      <button
        v-for="channel in channels"
        :key="channel.key"
        type="button"
        class="monitor-list__row monitor-list__action"
        :data-health="channel.state"
        aria-haspopup="dialog"
        :aria-label="t('channelMonitorV2.list.openDetails', { name: channel.name })"
        @click="selectedKey = channel.key"
      >
        <span class="monitor-list__identity">
          <span class="monitor-list__icon" aria-hidden="true"><PlatformIcon :platform="channel.platform" size="sm" /></span>
          <span class="monitor-list__copy">
            <strong :title="channel.name">{{ channel.name }}</strong>
            <small v-if="channel.subtitle" :title="channel.subtitle">{{ channel.subtitle }}</small>
          </span>
        </span>
        <span class="monitor-list__state"><i class="monitor-list__dot" aria-hidden="true"></i>{{ t('channelMonitorV2.cards.' + channel.state) }}</span>
        <span class="monitor-list__metrics">
          <span v-for="metric in channel.stats" :key="metric.label" class="monitor-list__metric">
            <span class="monitor-list__label">{{ metric.label }}</span>
            <strong class="st-num">{{ metric.value }}</strong>
          </span>
        </span>
        <span class="monitor-list__history">
          <span class="monitor-list__label">{{ t('channelMonitorV2.cards.history') }}</span>
          <span class="monitor-list__buckets">
            <span v-for="bucket in channel.history" :key="bucket.key" :data-health="bucket.state" role="img"
              :title="bucket.label + ' · ' + t(monitorStateLabels[bucket.state])"
              :aria-label="bucket.label + ' · ' + t(monitorStateLabels[bucket.state])"></span>
          </span>
          <small>{{ bucketLabel }}</small>
        </span>
        <Icon class="monitor-list__arrow" name="chevronRight" size="sm" aria-hidden="true" />
      </button>
    </div>
    <div v-else class="st-card st-card--pad">
      <EmptyState :title="t('channelMonitorV2.empty.title')" :description="t('channelMonitorV2.empty.description')" />
    </div>

    <BaseDialog :show="!!selected" :title="selected?.name || t('channelMonitorV2.list.details')" @close="selectedKey = null">
      <div v-if="selected" class="monitor-list__detail" :data-health="selected.state">
        <p v-if="selected.subtitle" class="st-muted">{{ selected.subtitle }}</p>
        <p class="monitor-list__state"><i class="monitor-list__dot" aria-hidden="true"></i>{{ t('channelMonitorV2.cards.' + selected.state) }}</p>
        <dl class="monitor-list__detail-metrics">
          <div v-for="metric in selected.stats" :key="metric.label"><dt>{{ metric.label }}</dt><dd class="st-num">{{ metric.value }}</dd></div>
        </dl>
        <div class="monitor-list__history">
          <span>{{ t('channelMonitorV2.cards.history') }}</span>
          <div class="monitor-list__buckets">
            <span v-for="bucket in selected.history" :key="bucket.key" :data-health="bucket.state" role="img"
              :title="bucket.label + ' · ' + t(monitorStateLabels[bucket.state])"
              :aria-label="bucket.label + ' · ' + t(monitorStateLabels[bucket.state])"></span>
          </div>
        </div>
        <p class="st-muted monitor-list__window">{{ t('channelMonitorV2.list.range') }} · {{ windowLabel }}</p>
      </div>
    </BaseDialog>
  </section>
</template>

<style scoped>
[data-health] { --monitor-health: var(--st-ink-3); }
[data-health='healthy'] { --monitor-health: var(--st-ok); }
[data-health='warning'] { --monitor-health: var(--st-warn); }
[data-health='critical'] { --monitor-health: var(--st-danger); }
.monitor-list { container: monitor-list / inline-size; min-width: 0; }
.monitor-list__heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin-bottom: 12px; }
.monitor-list__heading h2 { margin: 0; }
.monitor-list__legend { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 0; padding: 0; list-style: none; font-size: 0.74rem; color: var(--st-ink-2); }
.monitor-list__legend li, .monitor-list__state { display: inline-flex; align-items: center; gap: 5px; }
.monitor-list__dot { width: 7px; height: 7px; flex: none; border-radius: 50%; background: var(--monitor-health); }
.monitor-list__surface { overflow: hidden; }
.monitor-list__row { display: grid; grid-template-columns: minmax(0, 1fr) auto 18px; grid-template-areas: 'identity state arrow' 'metrics metrics metrics' 'history history history'; align-items: center; gap: 12px; width: 100%; padding: 14px 16px; }
.monitor-list__columns { display: none; }
.monitor-list__row + .monitor-list__row { border-top: 1px solid var(--st-line); }
.monitor-list__action { background: transparent; color: var(--st-ink); text-align: start; cursor: pointer; transition: background-color var(--st-t-fast) var(--st-ease); }
.monitor-list__action:hover { background: var(--st-bg-soft); }
.monitor-list__action:focus-visible { outline: 2px solid var(--st-brand); outline-offset: -3px; }
.monitor-list__identity { grid-area: identity; display: flex; align-items: center; gap: 9px; min-width: 0; }
.monitor-list__icon { flex: none; color: var(--st-brand-text); }
.monitor-list__copy { display: grid; gap: 3px; min-width: 0; }
.monitor-list__copy strong, .monitor-list__copy small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.monitor-list__copy strong { font-size: 0.86rem; font-weight: 600; }
.monitor-list__copy small, .monitor-list__history small { font-size: 0.72rem; color: var(--st-ink-2); }
.monitor-list__action > .monitor-list__state { grid-area: state; }
.monitor-list__state { color: var(--monitor-health); font-size: 0.76rem; white-space: nowrap; }
.monitor-list__metrics { grid-area: metrics; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.monitor-list__metric { display: grid; gap: 4px; font-size: 0.86rem; }
.monitor-list__metric strong { font-weight: 550; }
.monitor-list__label { color: var(--st-ink-2); font-size: 0.72rem; }
.monitor-list__history { grid-area: history; display: grid; gap: 5px; min-width: 0; }
.monitor-list__buckets { display: flex; gap: 2px; height: 12px; min-width: 0; }
.monitor-list__buckets > span { flex: 1 1 0; min-width: 0; border-radius: 2px; background: var(--monitor-health); }
.monitor-list__arrow { grid-area: arrow; color: var(--st-ink-3); }
.monitor-list__detail { display: grid; gap: 18px; }
.monitor-list__detail > .monitor-list__history { grid-area: auto; }
.monitor-list__detail-metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.monitor-list__detail-metrics dt { color: var(--st-ink-2); font-size: 0.8rem; }
.monitor-list__detail-metrics dd { margin: 6px 0 0; font-size: 1.3rem; font-weight: 600; }
.monitor-list__window { font-size: 0.76rem; overflow-wrap: anywhere; }
@container monitor-list (min-width: 920px) {
  .monitor-list__row { grid-template-columns: minmax(150px, 1.2fr) 96px repeat(var(--monitor-metrics), minmax(80px, 0.7fr)) minmax(140px, 1fr) 18px; grid-template-areas: none; }
  .monitor-list__columns { display: grid; color: var(--st-ink-2); background: var(--st-bg-soft); font-size: 0.72rem; }
  .monitor-list__identity, .monitor-list__action > .monitor-list__state, .monitor-list__history, .monitor-list__arrow { grid-area: auto; }
  .monitor-list__metrics { display: contents; }
  .monitor-list__metric .monitor-list__label, .monitor-list__history > .monitor-list__label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
@media (prefers-reduced-motion: reduce) { .monitor-list__action { transition: none; } }
</style>
