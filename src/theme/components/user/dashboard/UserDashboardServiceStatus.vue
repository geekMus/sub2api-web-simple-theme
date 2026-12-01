<template>
  <section class="dash-service st-card st-card--pad" :aria-label="c('usercore.dash.serviceStatus')">
    <div class="dash-service__lead">
      <h2 class="st-display-3">{{ c('usercore.dash.serviceStatus') }}</h2>
      <time v-if="updatedAt && state !== 'failed' && state !== 'disabled'" class="dash-service__updated"
        :datetime="updatedAt" :title="formatDateTime(updatedAt)">
        {{ t('admin.accounts.upstreamBilling.updatedAt', { value: formatTime(updatedAt) }) }}
      </time>
      <button v-if="enabled" type="button" class="dash-service__refresh st-icon-btn" :disabled="refreshing"
        :aria-label="t('common.refresh')" :title="t('common.refresh')" @click="manualRefresh?.()">
        <Icon name="refresh" size="sm" :class="{ 'motion-safe:animate-spin': refreshing }" aria-hidden="true" />
      </button>
      <router-link v-if="enabled" to="/monitor" class="dash-service__link">
        {{ t('nav.channelStatus') }} <Icon name="arrowRight" size="xs" aria-hidden="true" />
      </router-link>
    </div>

    <p v-if="!counts || !metrics.length" role="status" class="dash-service__message">{{ c('usercore.dash.serviceState.' + state) }}</p>
    <div v-if="counts && metrics.length" class="dash-service__distribution" aria-hidden="true">
      <span v-for="metric in metrics" v-show="metric.value !== 0" :key="metric.label"
        :class="'dash-service__tone--' + metric.tone" :style="{ flexGrow: metric.value }"></span>
    </div>
    <dl v-if="metrics.length" class="dash-service__metrics" :class="{ 'dash-service__legend': counts }">
      <div v-for="metric in metrics" :key="metric.label" :class="metric.tone && 'dash-service__tone--' + metric.tone" :title="metric.label">
        <dt>{{ metric.label }}</dt>
        <dd class="st-num">{{ metric.value }}</dd>
      </div>
    </dl>
    <div v-if="channels?.length && !failed" ref="channelList" tabindex="0" role="region"
      class="dash-service__channels" :aria-label="t('nav.channelStatus')"
      @pointerenter="hovered = $event.pointerType !== 'touch'" @pointerleave="hovered = false"
      @touchmove.passive="holdScroll" @touchend.passive="holdScroll">
      <ul v-for="copy in (repeatChannels ? 2 : 1)" :key="copy" class="dash-service__group" :aria-hidden="copy > 1 || undefined">
        <li v-for="channel in channelRows" :key="channel.id" class="dash-service__unit" :class="'dash-service__tone--' + channelTone(channel.primary_status)">
          <div class="dash-service__identity">
            <strong>{{ channel.name }}</strong>
            <small>{{ formatMonitorModel(channel.primary_model) }}</small>
          </div>
          <div class="dash-service__history">
            <div class="dash-service__probes">
              <i v-for="n in probeLimit - channel.probes.length" :key="'empty-' + n" aria-hidden="true"></i>
              <i v-for="(probe, index) in channel.probes" :key="index" :class="'dash-service__tone--' + channelTone(probe.status)"
                role="img" :aria-label="probeLabel(probe)" :title="probeLabel(probe)"></i>
            </div>
            <small>{{ channel.probes.length ? t('monitorCommon.history60pts', { n: channel.probes.length }) : t('common.noData') }}</small>
          </div>
          <div class="dash-service__uptime">
            <small>{{ t('channelStatus.columns.availability7d') }}</small>
            <b class="st-num">{{ formatPercent(channel.availability_7d) }}</b>
          </div>
          <span class="dash-service__status">{{ statusLabel(channel.primary_status) }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { channelMonitorUserAPI, type MonitorStatus, type MonitorTimelinePoint, type UserMonitorView } from '@/api/channelMonitor'
import { getSnapshot, type HealthState, type MonitorFilter, type MonitorSnapshot } from '@/api/channelMonitorV2'
import { useUserCoreCopy } from '@/composables/copy/userCore'
import { STATUS_DEGRADED, STATUS_OPERATIONAL } from '@/constants/channelMonitor'
import { useChannelMonitorFormat } from '@/composables/useChannelMonitorFormat'
import Icon from '@/theme/components/icons/Icon.vue'
import { formatMonitorMs, formatMonitorPercent, formatMonitorSuccessRateFromError } from '@/theme/components/monitor/monitorFormat'
import { getChannelMonitorMode, getChannelMonitorRefreshIntervalSeconds, isChannelMonitorRouteEnabled } from '@/utils/featureFlags'
import { formatDateTime, formatTime } from '@/utils/format'

const { t } = useI18n()
const { c } = useUserCoreCopy()
const enabled = computed(isChannelMonitorRouteEnabled)
const mode = computed(getChannelMonitorMode)
const v1Interval = computed(getChannelMonitorRefreshIntervalSeconds)
const recentFilter: MonitorFilter = { range: '90m', platforms: [], groupIds: [], models: [] }
const snapshot = shallowRef<MonitorSnapshot | null>(null)
const { statusLabel, formatMonitorModel, formatPercent } = useChannelMonitorFormat()
const channels = shallowRef<UserMonitorView[] | null>(null)

const channelList = ref<HTMLElement | null>(null)
const repeatChannels = ref(false)
const hovered = ref(false)
let resumeAt = 0
function holdScroll() {
  resumeAt = Date.now() + 1800
}

watch(channelList, (list, _, onCleanup) => {
  const group = list?.firstElementChild
  if (!list || !group) return
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let cycleHeight = 0
  const measure = () => {
    const height = group.getBoundingClientRect().height
    cycleHeight = height + parseFloat(getComputedStyle(list).rowGap)
    repeatChannels.value = !reducedMotion.matches && height > list.clientHeight + 1
  }
  const observer = new ResizeObserver(measure)
  observer.observe(list)
  observer.observe(group)
  reducedMotion.addEventListener('change', measure)
  const timer = window.setInterval(() => {
    if (!repeatChannels.value || document.hidden || hovered.value || Date.now() < resumeAt || list.matches(':focus-visible')) return
    list.scrollTop = (list.scrollTop + 1) % cycleHeight
  }, 55)
  onCleanup(() => {
    window.clearInterval(timer)
    observer.disconnect()
    reducedMotion.removeEventListener('change', measure)
    repeatChannels.value = false
  })
})

const probeLimit = 8
const channelRows = computed(() => (channels.value ?? []).map(channel => ({
  ...channel,
  probes: [...(channel.timeline ?? [])]
    .sort((a, b) => Date.parse(a.checked_at) - Date.parse(b.checked_at))
    .slice(-probeLimit),
})))

function probeLabel(probe: MonitorTimelinePoint) {
  return formatDateTime(probe.checked_at) + ' · ' + statusLabel(probe.status)
}

function channelTone(status: MonitorStatus) {
  if (status === STATUS_OPERATIONAL) return 'normal'
  if (status === STATUS_DEGRADED) return 'degraded'
  return 'unavailable'
}

const counts = computed(() => {
  if (!channels.value) return null
  const result = { normal: 0, degraded: 0, unavailable: 0 }
  for (const channel of channels.value) result[channelTone(channel.primary_status)]++
  return result
})
const updatedAt = ref('')
const failed = ref(false)
const refreshing = ref(false)
let manualRefresh: (() => void) | undefined

const state = computed<HealthState | 'loading' | 'disabled' | 'failed'>(() => {
  if (!enabled.value || snapshot.value?.config.enabled === false) return 'disabled'
  if (failed.value) return 'failed'
  if (snapshot.value) return snapshot.value.health.overall
  if (!counts.value) return 'loading'
  const { normal, degraded, unavailable } = counts.value
  if (unavailable && !normal && !degraded) return 'critical'
  if (unavailable || degraded) return 'warning'
  return normal ? 'healthy' : 'unknown'
})

const metrics = computed<{ label: string; value: number | string; tone?: 'normal' | 'degraded' | 'unavailable' }[]>(() => {
  if (state.value === 'failed' || state.value === 'disabled' || state.value === 'unknown') return []
  if (counts.value) {
    return [
      { label: c('usercore.dash.serviceNormal'), value: counts.value.normal, tone: 'normal' },
      { label: c('usercore.dash.serviceDegraded'), value: counts.value.degraded, tone: 'degraded' },
      { label: c('usercore.dash.serviceUnavailable'), value: counts.value.unavailable, tone: 'unavailable' },
    ]
  }
  const values = snapshot.value?.metrics
  if (!values || !values.request_count) return []
  return [
    { label: t('channelMonitorV2.metrics.successRate'), value: formatMonitorSuccessRateFromError(values.error_rate) },
    { label: t('channelMonitorV2.metrics.ttftP50'), value: formatMonitorMs(values.ttft.p50_ms) },
    { label: t('channelMonitorV2.metrics.cacheRate'), value: formatMonitorPercent(values.cache_rate) },
  ]
})

watch([enabled, mode, v1Interval], ([active, version, interval], _, onCleanup) => {
  snapshot.value = null
  channels.value = null
  updatedAt.value = ''
  failed.value = false
  if (!active) return

  const controller = new AbortController()
  const { signal } = controller
  let timer: number | undefined
  let seconds = version === 'v1' ? Math.max(5, interval) : 300

  async function refresh() {
    if (signal.aborted || refreshing.value) return
    window.clearTimeout(timer)
    if (document.hidden) {
      timer = window.setTimeout(refresh, seconds * 1000)
      return
    }
    refreshing.value = true
    try {
      if (version === 'v2') {
        const data = await getSnapshot(recentFilter, false, signal)
        if (signal.aborted) return
        snapshot.value = data
        updatedAt.value = data.coverage.data_through
        seconds = Math.max(60, data.config.refresh_interval_seconds || 300)
      } else {
        const { items = [] } = await channelMonitorUserAPI.list({ signal })
        if (signal.aborted) return
        const priority = { unavailable: 0, degraded: 1, normal: 2 }
        channels.value = [...items].sort((a, b) => priority[channelTone(a.primary_status)] - priority[channelTone(b.primary_status)])
        let latest = 0
        for (const item of items) {
          for (const point of item.timeline ?? []) latest = Math.max(latest, Date.parse(point.checked_at) || 0)
        }
        updatedAt.value = latest ? new Date(latest).toISOString() : ''
      }
      failed.value = false
    } catch {
      if (!signal.aborted) failed.value = true
    } finally {
      if (!signal.aborted) {
        refreshing.value = false
        timer = window.setTimeout(refresh, seconds * 1000)
      }
    }
  }

  function refreshOnReturn() {
    if (document.hidden) return
    void refresh()
  }

  manualRefresh = refresh
  document.addEventListener('visibilitychange', refreshOnReturn)
  onCleanup(() => {
    controller.abort()
    manualRefresh = undefined
    refreshing.value = false
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', refreshOnReturn)
  })
  void refresh()
}, { immediate: true })
</script>

<style scoped>
.dash-service { display: flex; flex-direction: column; gap: 16px; min-width: 0; min-height: 0; }
.dash-service__lead { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
.dash-service__refresh { width: 28px; height: 28px; }
.dash-service__refresh:disabled { opacity: 0.55; cursor: wait; }
.dash-service__link { display: inline-flex; align-items: center; gap: 5px; margin-inline-start: auto; font-size: 0.76rem; color: var(--st-brand-text); text-decoration: none; }
.dash-service__link:hover { text-decoration: underline; }
.dash-service__link:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 3px; }
.dash-service__tone--normal { --channel-tone: var(--st-ok); }
.dash-service__tone--degraded { --channel-tone: var(--st-warn); }
.dash-service__tone--unavailable { --channel-tone: var(--st-danger); }
.dash-service__metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 0; }
.dash-service__metrics > div { display: flex; flex-direction: column-reverse; justify-content: flex-end; min-width: 0; }
.dash-service__metrics dt, .dash-service__message, .dash-service__updated { font-size: 0.76rem; color: var(--st-ink-2); }
.dash-service__metrics dd { margin: 0; font-size: 1.25rem; line-height: 1.25; font-weight: 650; overflow-wrap: anywhere; color: var(--channel-tone, var(--st-ink)); }
.dash-service__distribution { display: flex; gap: 3px; height: 9px; border-radius: 5px; overflow: hidden; }
.dash-service__distribution span { flex-basis: 0; background: var(--channel-tone); }
.dash-service__legend { display: flex; justify-content: space-between; flex-wrap: wrap; margin-top: -8px; }
.dash-service__legend > div { flex-direction: row; align-items: baseline; gap: 5px; }
.dash-service__legend dt::before { content: ''; display: inline-block; width: 7px; height: 7px; margin-inline-end: 5px; border-radius: 50%; background: var(--channel-tone); }
.dash-service__legend dd { font-size: 0.84rem; color: var(--st-ink); }
.dash-service__channels {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  min-height: 0;
  scrollbar-width: none;
  overflow: auto;
}
.dash-service__channels::-webkit-scrollbar { display: none; }
.dash-service__group { display: grid; flex: none; gap: inherit; margin: 0; padding: 0; list-style: none; }
@media (max-width: 1023px) {
  .dash-service__channels { max-height: min(52dvh, 25rem); }
}
.dash-service__channels:lang(en) { --status-width: 5.1rem; }
.dash-service__unit {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto var(--status-width, 2.8rem);
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 9px 12px 9px 18px;
  border-radius: var(--st-r-md);
  background: var(--st-bg-soft);
}
.dash-service__unit::before {
  content: '';
  position: absolute;
  inset-inline-start: 6px;
  inset-block: 13px;
  width: 3px;
  border-radius: 3px;
  background: var(--channel-tone);
}
.dash-service__identity, .dash-service__history, .dash-service__uptime { display: grid; gap: 3px; }
.dash-service__identity { overflow-wrap: anywhere; }
.dash-service__identity strong { font-size: 0.9rem; }
.dash-service__unit small { color: var(--st-ink-2); font-size: 0.73rem; }
.dash-service__probes { display: flex; gap: 3px; align-items: end; min-height: 15px; }
.dash-service__probes i { width: 4px; height: 13px; border-radius: 2px; background: var(--channel-tone); }
.dash-service__probes i[aria-hidden] { height: 5px; background: var(--st-line-2); }
.dash-service__uptime { text-align: end; }
.dash-service__uptime b { font-size: 0.92rem; }
.dash-service__status { font-size: 0.78rem; }
@container (max-width: 360px) {
  .dash-service__unit { grid-template-columns: minmax(0, 1fr) auto; gap: 6px 10px; }
  .dash-service__uptime { grid-area: 1 / 2; }
  .dash-service__history { display: flex; flex-wrap: wrap; gap: 3px 7px; align-items: center; }
  .dash-service__status { text-align: end; }
}
.dash-service__updated { white-space: nowrap; font-variant-numeric: tabular-nums; }
</style>
