<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { channelMonitorUserAPI, type MonitorStatus, type UserMonitorView } from '@/api/channelMonitor'
import { getSnapshot, type MonitorFilter, type MonitorSnapshot } from '@/api/channelMonitorV2'
import { useMiscCopy } from '@/composables/copy/misc'
import { useChannelMonitorFormat } from '@/composables/useChannelMonitorFormat'
import Icon from '@/theme/components/icons/Icon.vue'
import { formatMonitorMs, formatMonitorNumber, formatMonitorPercent, formatMonitorSuccessRateFromError } from '@/theme/components/monitor/monitorFormat'
import { getChannelMonitorMode, getChannelMonitorRefreshIntervalSeconds, isChannelMonitorRouteEnabled } from '@/utils/featureFlags'
import { formatDateTime, formatTime } from '@/utils/format'

const PREVIEW_LIMIT = 4
const PROBE_LIMIT = 8
const V2_DEFAULT_REFRESH_SECONDS = 300
const recentFilter: MonitorFilter = { range: '90m', platforms: [], groupIds: [], models: [] }
const channelPriority = { unavailable: 0, degraded: 1, operational: 2 }

const { t } = useI18n()
const { c } = useMiscCopy()
const { statusLabel, formatMonitorModel, formatPercent } = useChannelMonitorFormat()
const enabled = computed(isChannelMonitorRouteEnabled)
const mode = computed(getChannelMonitorMode)
const refreshInterval = computed(() => mode.value === 'v1'
  ? Math.max(5, getChannelMonitorRefreshIntervalSeconds())
  : V2_DEFAULT_REFRESH_SECONDS)
const channels = shallowRef<UserMonitorView[]>([])
const snapshot = shallowRef<MonitorSnapshot | null>(null)
const loadState = shallowRef<'loading' | 'ready' | 'failed'>('loading')
const refreshing = shallowRef(false)

const state = computed(() => {
  if (!enabled.value) return 'disabled'
  if (loadState.value === 'failed') return 'failed'
  if (snapshot.value?.config?.enabled === false) return 'disabled'
  return loadState.value
})
const metrics = computed(() => {
  const values = snapshot.value?.metrics
  if (!values?.request_count || snapshot.value?.health?.overall === 'unknown') return []
  return [
    { label: 'channelMonitorV2.metrics.successRate', value: formatMonitorSuccessRateFromError(values.error_rate) },
    { label: 'channelMonitorV2.metrics.ttftP50', value: formatMonitorMs(values.ttft?.p50_ms) },
    { label: 'channelMonitorV2.metrics.cacheRate', value: formatMonitorPercent(values.cache_rate) },
  ]
})
const emptyMessage = computed(() => {
  if (mode.value === 'v1') return 'channelStatus.empty.title'
  return snapshot.value?.metrics?.request_count
    ? 'channelMonitorV2.matrix.unknownLegend'
    : 'channelMonitorV2.empty.title'
})

function channelTone(status: MonitorStatus) {
  if (status === 'operational' || status === 'degraded') return status
  return 'unavailable'
}

const channelCounts = computed(() => {
  const counts = { operational: 0, degraded: 0, unavailable: 0 }
  for (const channel of channels.value) counts[channelTone(channel.primary_status)]++
  return [
    { status: 'operational', label: 'status.legendOk', value: counts.operational },
    { status: 'degraded', label: 'status.legendWarn', value: counts.degraded },
    { status: 'unavailable', label: 'status.legendFail', value: counts.unavailable },
  ]
})
const channelPreview = computed(() => [...channels.value]
  .sort((a, b) => channelPriority[channelTone(a.primary_status)] - channelPriority[channelTone(b.primary_status)])
  .slice(0, PREVIEW_LIMIT)
  .map(channel => ({
    id: channel.id,
    name: channel.name,
    model: formatMonitorModel(channel.primary_model),
    status: channel.primary_status,
    tone: channelTone(channel.primary_status),
    availability: formatPercent(channel.availability_7d),
    probes: [...(channel.timeline ?? [])]
      .sort((a, b) => Date.parse(a.checked_at) - Date.parse(b.checked_at))
      .slice(-PROBE_LIMIT)
      .map(probe => ({
        label: formatDateTime(probe.checked_at) + ' · ' + statusLabel(probe.status),
        tone: channelTone(probe.status),
      })),
  })))
const updatedAt = computed(() => {
  if (mode.value === 'v2') return snapshot.value?.coverage?.data_through || ''
  let latest = 0
  for (const channel of channels.value) {
    for (const probe of channel.timeline ?? []) latest = Math.max(latest, Date.parse(probe.checked_at) || 0)
  }
  return latest ? new Date(latest).toISOString() : ''
})

let reload: (() => Promise<void>) | undefined
function refresh() {
  void reload?.()
}

watch([enabled, mode, refreshInterval], ([active, version, interval], _previous, onCleanup) => {
  channels.value = []
  snapshot.value = null
  loadState.value = 'loading'
  if (!active || typeof window === 'undefined') return

  const controller = new AbortController()
  const { signal } = controller
  let timer: number | undefined
  let seconds = interval

  async function load() {
    if (signal.aborted || refreshing.value) return
    window.clearTimeout(timer)
    if (document.hidden) {
      timer = window.setTimeout(load, seconds * 1000)
      return
    }

    refreshing.value = true
    try {
      if (version === 'v2') {
        const data = await getSnapshot(recentFilter, false, signal)
        if (signal.aborted) return
        snapshot.value = data
        seconds = Math.max(60, data.config?.refresh_interval_seconds || V2_DEFAULT_REFRESH_SECONDS)
      } else {
        const { items } = await channelMonitorUserAPI.list({ signal })
        if (signal.aborted) return
        channels.value = items ?? []
      }
      loadState.value = 'ready'
    } catch {
      if (!signal.aborted) loadState.value = 'failed'
    } finally {
      if (!signal.aborted) {
        refreshing.value = false
        timer = window.setTimeout(load, seconds * 1000)
      }
    }
  }

  function refreshOnReturn() {
    if (!document.hidden) void load()
  }

  reload = load
  document.addEventListener('visibilitychange', refreshOnReturn)
  onCleanup(() => {
    controller.abort()
    reload = undefined
    refreshing.value = false
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', refreshOnReturn)
  })
  void load()
}, { immediate: true })
</script>

<template>
  <section class="dash-service st-card st-card--pad" :aria-busy="state === 'loading' || refreshing">
    <header class="dash-service__head">
      <h2 class="st-display-3">{{ t('nav.channelStatus') }}</h2>
      <div v-if="enabled" class="dash-service__actions">
        <button
          v-if="state !== 'failed'"
          type="button"
          class="dash-service__refresh st-icon-btn"
          :disabled="refreshing"
          :aria-label="t('common.refresh')"
          :title="t('common.refresh')"
          @click="refresh"
        >
          <Icon name="refresh" size="sm" aria-hidden="true" />
        </button>
        <RouterLink class="dash-service__link" to="/monitor" :aria-label="t('nav.channelStatus')" :title="t('nav.channelStatus')">
          <Icon name="arrowRight" size="sm" aria-hidden="true" />
        </RouterLink>
      </div>
    </header>
    <time v-if="state === 'ready' && updatedAt" class="dash-service__window" :datetime="updatedAt" :title="formatDateTime(updatedAt)">
      {{ t('monitorCommon.updatedAt', { time: formatTime(updatedAt) }) }}
    </time>
    <div v-if="state === 'loading'" class="dash-service__loading" :aria-label="t('common.loading')">
      <span v-for="i in 3" :key="i" class="st-skeleton dash-service__bar"></span>
    </div>
    <p v-else-if="state === 'disabled'" class="dash-service__message" role="status">{{ t('channelMonitorV2.settings.modeClosed') }}</p>
    <div v-else-if="state === 'failed'" class="dash-service__message" role="status">
      <p>{{ t(mode === 'v1' ? 'channelStatus.loadError' : 'channelMonitorV2.loadFailed') }}</p>
      <button type="button" class="st-btn st-btn--quiet st-btn--sm" :disabled="refreshing" @click="refresh">{{ t('common.refresh') }}</button>
    </div>
    <template v-else-if="mode === 'v2' && metrics.length">
      <p class="dash-service__window">{{ t('channelMonitorV2.timeRange') }} · {{ t('channelMonitorV2.ranges.90m') }}</p>
      <dl class="dash-service__metrics">
        <div v-for="metric in metrics" :key="metric.label">
          <dt>{{ t(metric.label) }}</dt>
          <dd class="st-num">{{ metric.value }}</dd>
        </div>
      </dl>
    </template>
    <template v-else-if="mode === 'v1' && channelPreview.length">
      <div class="dash-service__distribution" aria-hidden="true">
        <span
          v-for="count in channelCounts"
          v-show="count.value > 0"
          :key="count.status"
          :class="'dash-service__status--' + count.status"
          :style="{ flexGrow: count.value }"
        ></span>
      </div>
      <dl class="dash-service__counts">
        <div v-for="count in channelCounts" :key="count.status">
          <dt>{{ c(count.label) }}</dt>
          <dd class="st-num dash-service__status" :class="'dash-service__status--' + count.status">{{ formatMonitorNumber(count.value) }}</dd>
        </div>
      </dl>
      <ul class="dash-service__channels">
        <li v-for="channel in channelPreview" :key="channel.id" class="dash-service__channel">
          <div class="dash-service__identity">
            <strong class="dash-service__name" :title="channel.name">{{ channel.name }}</strong>
            <small v-if="channel.model" class="dash-service__model" :title="channel.model">{{ channel.model }}</small>
          </div>
          <div class="dash-service__history">
            <div v-if="channel.probes.length" class="dash-service__probes">
              <span v-for="i in PROBE_LIMIT - channel.probes.length" :key="'empty-' + i" class="dash-service__probe--empty" aria-hidden="true"></span>
              <span
                v-for="(probe, index) in channel.probes"
                :key="index"
                class="dash-service__probe"
                :class="'dash-service__status--' + probe.tone"
                role="img"
                :aria-label="probe.label"
                :title="probe.label"
              ></span>
            </div>
            <small>{{ channel.probes.length ? t('monitorCommon.history60pts', { n: channel.probes.length }) : t('common.noData') }}</small>
          </div>
          <div class="dash-service__availability">
            <small>{{ t('channelStatus.columns.availability7d') }}</small>
            <strong class="st-num">{{ channel.availability }}</strong>
          </div>
          <span class="dash-service__status dash-service__channel-status" :class="'dash-service__status--' + channel.tone">{{ statusLabel(channel.status) }}</span>
        </li>
      </ul>
    </template>
    <p v-else class="dash-service__message" role="status">{{ t(emptyMessage) }}</p>
  </section>
</template>

<style scoped>
.dash-service { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.dash-service__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 41px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--st-line);
}
.dash-service__actions { display: flex; flex: none; align-items: center; gap: 4px; }
.dash-service__refresh { width: 32px; height: 32px; }
.dash-service__refresh:disabled { opacity: 0.55; cursor: wait; }
.dash-service__link {
  display: grid;
  flex: none;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-sm);
  color: var(--st-ink-2);
}
.dash-service__link:hover { color: var(--st-brand-text); background: var(--st-bg-soft); }
.dash-service__link:focus-visible, .dash-service__refresh:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.dash-service__message { display: grid; justify-items: start; gap: 8px; color: var(--st-ink-2); font-size: 0.85rem; }
.dash-service__loading { display: grid; gap: 8px; }
.dash-service__bar { height: 24px; border-radius: var(--st-r-xs); }
.dash-service__window { color: var(--st-ink-2); font-size: 0.76rem; }
.dash-service__metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.dash-service__metrics > div { min-width: 0; padding: 10px; border-radius: var(--st-r-sm); background: var(--st-bg-soft); }
.dash-service__metrics dt { color: var(--st-ink-2); font-size: 0.76rem; overflow-wrap: anywhere; }
.dash-service__metrics dd { margin-top: 4px; font-size: 1.12rem; font-weight: 600; overflow-wrap: anywhere; }
.dash-service__distribution { display: flex; gap: 2px; height: 6px; overflow: hidden; border-radius: var(--st-r-xs); }
.dash-service__distribution > span { flex-basis: 0; background: var(--status-tone); }
.dash-service__counts { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px 10px; font-size: 0.76rem; }
.dash-service__counts > div { display: flex; align-items: baseline; gap: 4px; }
.dash-service__counts dt { color: var(--st-ink-2); }
.dash-service__counts dd { font-weight: 600; }
.dash-service__channels { display: grid; margin: 0; padding: 0; list-style: none; container-type: inline-size; }
.dash-service__channel {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas: 'identity availability' 'history status';
  align-items: center;
  gap: 6px 10px;
  padding: 8px 0;
  border-bottom: 1px solid var(--st-line);
  font-size: 0.76rem;
}
.dash-service__channel:last-child { border-bottom: 0; }
.dash-service__identity, .dash-service__history, .dash-service__availability { display: grid; gap: 2px; }
.dash-service__identity { grid-area: identity; min-width: 0; }
.dash-service__name, .dash-service__model { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dash-service__name { color: var(--st-ink); font-weight: 600; }
.dash-service__channel small { color: var(--st-ink-2); font-size: 0.72rem; }
.dash-service__history { grid-area: history; }
.dash-service__probes { display: flex; align-items: end; gap: 3px; min-height: 12px; }
.dash-service__probe, .dash-service__probe--empty { width: 5px; height: 12px; border-radius: 2px; background: var(--status-tone); }
.dash-service__probe--empty { height: 4px; background: var(--st-line-2); }
.dash-service__availability { grid-area: availability; text-align: end; }
.dash-service__channel-status { grid-area: status; text-align: end; }
.dash-service__status { color: var(--status-tone); }
.dash-service__status.dash-service__status--operational { color: var(--st-brand-text); }
.dash-service__status--operational { --status-tone: var(--st-ok); }
.dash-service__status--degraded { --status-tone: var(--st-warn); }
.dash-service__status--unavailable { --status-tone: var(--st-danger); }
@container (min-width: 400px) {
  .dash-service__channel {
    grid-template-columns: minmax(0, 1fr) auto auto auto;
    grid-template-areas: 'identity history availability status';
  }
}
</style>
