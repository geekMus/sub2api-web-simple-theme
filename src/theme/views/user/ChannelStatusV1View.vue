<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppStore } from '@/stores/app'
import { extractApiErrorMessage } from '@/utils/apiError'
import { formatDateTime } from '@/utils/format'
import {
  list as listChannelMonitorViews,
  type UserMonitorView,
} from '@/api/channelMonitor'
import UserShell from '@/theme/components/shell/UserShell.vue'
import ProviderIcon from '@/theme/components/icons/ProviderIcon.vue'
import MonitorDetailDialog from '@/theme/components/user/MonitorDetailDialog.vue'
import { DEFAULT_INTERVAL_SECONDS, STATUS_OPERATIONAL, STATUS_DEGRADED } from '@/constants/channelMonitor'
import { useAutoRefresh } from '@/composables/useAutoRefresh'
import { useChannelMonitorFormat } from '@/composables/useChannelMonitorFormat'
import { useMiscCopy } from '@/composables/copy/misc'

const { t, locale } = useI18n()
const { c } = useMiscCopy()
const appStore = useAppStore()
const { providerLabel, formatMonitorModel } = useChannelMonitorFormat()

// ── State ──
const items = ref<UserMonitorView[]>([])
const loading = ref(false)
const updatedAt = shallowRef('')
const loadError = ref(false)
const showDetail = ref(false)
const detailTarget = ref<UserMonitorView | null>(null)

let abortController: AbortController | null = null

const autoRefresh = useAutoRefresh({
  storageKey: 'channel-status-auto-refresh',
  intervals: [30, 60, 120] as const,
  defaultInterval: DEFAULT_INTERVAL_SECONDS,
  defaultEnabled: true,
  onRefresh: () => refresh(true),
  shouldPause: () => document.hidden || loading.value,
})
const { countdown, enabled: autoRefreshEnabled } = autoRefresh
const refreshLabel = computed(() => {
  if (!autoRefreshEnabled.value) return locale.value.startsWith('zh') ? '已暂停刷新' : 'Refresh paused'
  if (countdown.value > 0) return t('monitorCommon.nextUpdateIn', { n: countdown.value })
  return c('status.autoRefresh')
})

// ── Computed ──
const operationalCount = computed(
  () => items.value.filter((it) => it.primary_status === STATUS_OPERATIONAL).length
)
const avgLatencyMs = computed<number | null>(() => {
  const vals = items.value
    .map((it) => it.primary_latency_ms ?? it.primary_ping_latency_ms)
    .filter((v): v is number => typeof v === 'number' && v > 0)
  if (vals.length === 0) return null
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)
})

const overallStatus = computed<'operational' | 'degraded'>(() => {
  if (items.value.length === 0) return 'operational'
  for (const it of items.value) {
    if (it.primary_status === 'failed' || it.primary_status === 'error') return 'degraded'
    if (it.primary_status !== STATUS_OPERATIONAL) return 'degraded'
  }
  return 'operational'
})

const detailTitle = computed(() => {
  return detailTarget.value?.name || t('channelStatus.detailTitle')
})

function toneOf(status: string): 'ok' | 'warn' | 'bad' {
  if (status === STATUS_OPERATIONAL) return 'ok'
  if (status === STATUS_DEGRADED) return 'warn'
  return 'bad'
}

function availabilityText(item: UserMonitorView): string {
  const value = item.availability_7d
  return value == null ? '—' : `${(Math.round(value * 10) / 10).toFixed(1)}%`
}

function pingText(item: UserMonitorView): string {
  const v = item.primary_ping_latency_ms
  return v == null ? '-' : `${Math.round(v)} ms`
}

function statusLabel(status: string): string {
  const tone = toneOf(status)
  if (tone === 'ok') return c('status.badgeOk')
  if (tone === 'warn') return c('status.badgeWarn')
  return c('status.badgeBad')
}

const historyLength = 60

function sparkPoints(item: UserMonitorView) {
  const points = (item.timeline ?? []).slice(-historyLength)
  const emptyCells = Array<'empty'>(historyLength - points.length).fill('empty')
  return [...emptyCells, ...points.map((point) => toneOf(point.status))]
}

function latencyText(item: UserMonitorView): string {
  const v = item.primary_latency_ms ?? item.primary_ping_latency_ms
  return v == null ? '-' : `${Math.round(v)} ms`
}

function lastChecked(item: UserMonitorView): string {
  const last = item.timeline?.[item.timeline.length - 1]
  return last?.checked_at ? formatDateTime(last.checked_at) || '—' : '—'
}

// ── Loaders ──
async function reload(silent = false) {
  if (abortController) abortController.abort()
  const ctrl = new AbortController()
  abortController = ctrl
  if (!silent) loading.value = true
  try {
    const res = await listChannelMonitorViews({ signal: ctrl.signal })
    if (ctrl.signal.aborted || abortController !== ctrl) return
    items.value = res.items || []
    updatedAt.value = new Date().toISOString()
    loadError.value = false
  } catch (err: unknown) {
    const e = err as { name?: string; code?: string }
    if (e?.name === 'AbortError' || e?.code === 'ERR_CANCELED') return
    loadError.value = true
    appStore.showError(extractApiErrorMessage(err, t('channelStatus.loadError')))
  } finally {
    if (abortController === ctrl) {
      if (!silent) loading.value = false
      autoRefresh.resetCountdown()
      abortController = null
    }
  }
}

async function refresh(silent = false) {
  await reload(silent)
}

// ── Handlers ──
function toggleAutoRefresh() {
  autoRefresh.setEnabled(!autoRefresh.enabled.value)
}

function openDetail(row: UserMonitorView) {
  detailTarget.value = row
  showDetail.value = true
}

function closeDetail() {
  showDetail.value = false
  detailTarget.value = null
}

watch(
  () => appStore.cachedPublicSettings?.channel_monitor_enabled,
  (enabled) => {
    if (enabled === false) autoRefresh.stop()
    else if (autoRefresh.enabled.value) autoRefresh.start()
  },
)

onMounted(() => {
  void reload(false)
  if (appStore.cachedPublicSettings?.channel_monitor_enabled !== false) {
    autoRefresh.setEnabled(autoRefresh.enabled.value)
  }
})

onBeforeUnmount(() => {
  if (abortController) abortController.abort()
})
</script>

<template>
  <UserShell>
    <section class="st-section--tight board">
      <div class="st-shell">
        <header class="board__hero">
          <div class="board__top">
            <div class="board__summary">
              <span class="st-pill st-pill--dot" :class="overallStatus === 'operational' ? 'st-pill--ok' : 'st-pill--warn'">
                {{ overallStatus === 'operational' ? c('status.overallOk') : c('status.overallDegraded') }}
              </span>
              <span class="board__updated st-num">{{ t('monitorCommon.updatedAt', { time: updatedAt ? formatDateTime(updatedAt) : '—' }) }}</span>
            </div>

            <div class="board__controls">
              <button
                type="button"
                class="st-btn st-btn--quiet st-btn--sm board__countdown st-num"
                :aria-label="c('status.autoRefresh')"
                :aria-pressed="autoRefreshEnabled"
                :title="autoRefreshEnabled ? c('status.pause') : c('status.resume')"
                @click="toggleAutoRefresh"
              >
                <span class="board__autodot" :class="{ 'board__autodot--off': !autoRefreshEnabled }" aria-hidden="true"></span>
                {{ refreshLabel }}
              </button>
              <button
                type="button"
                class="st-btn st-btn--sm board__refresh"
                :disabled="loading"
                :title="t('common.refresh')"
                :aria-label="t('common.refresh')"
                @click="refresh()"
              >
                <svg :class="{ 'board__spin': loading }" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                  <path d="M16 10a6 6 0 1 1-1.8-4.3M16 4v4h-4" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
            </div>
          </div>

          <div class="board__overview">
            <dl class="board__stats">
              <div class="board__stat">
                <dt>{{ c('status.statChannels') }}</dt>
                <dd class="st-num">{{ items.length }}</dd>
              </div>
              <div class="board__stat">
                <dt>{{ c('status.statOk') }}</dt>
                <dd class="st-num">{{ operationalCount }}</dd>
              </div>
              <div class="board__stat">
                <dt>{{ c('status.statLatency') }}</dt>
                <dd class="st-num">{{ avgLatencyMs == null ? '—' : avgLatencyMs + ' ms' }}</dd>
              </div>
            </dl>
            <ul class="board__legend">
              <li><i class="board__legend-dot board__legend-dot--ok" aria-hidden="true"></i>{{ c('status.legendOk') }}</li>
              <li><i class="board__legend-dot board__legend-dot--warn" aria-hidden="true"></i>{{ c('status.legendWarn') }}</li>
              <li><i class="board__legend-dot board__legend-dot--bad" aria-hidden="true"></i>{{ c('status.legendFail') }}</li>
            </ul>
          </div>
        </header>

        <div v-if="loadError && items.length === 0" class="board__state st-card st-card--pad" role="alert">
          <span class="board__state-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6">
              <path d="M12 8v5M12 16.5v.5" stroke-linecap="round" />
              <circle cx="12" cy="12" r="9" />
            </svg>
          </span>
          <p class="board__state-title">{{ c('status.loadFailed') }}</p>
          <button type="button" class="st-btn st-btn--primary st-btn--sm" :disabled="loading" @click="refresh()">
            {{ c('action.retry') }}
          </button>
        </div>

        <div
          v-else-if="items.length > 0 || loading"
          class="board__grid"
          :aria-busy="loading && items.length === 0"
          aria-live="polite"
        >
          <template v-if="loading && items.length === 0">
            <div v-for="i in 4" :key="`board-skeleton-${i}`" class="board__card st-card board__card--sk" aria-hidden="true">
              <span class="board__card-head">
                <span class="board__icon st-skeleton"></span>
                <span class="board__card-id">
                  <span class="st-skeleton board__skel board__skel--name"></span>
                  <span class="st-skeleton board__skel board__skel--meta"></span>
                </span>
                <span class="st-skeleton board__skel board__skel--badge"></span>
              </span>
              <span class="board__card-metrics">
                <span class="board__metric"><span class="st-skeleton board__skel board__skel--metric"></span></span>
                <span class="board__metric"><span class="st-skeleton board__skel board__skel--metric"></span></span>
              </span>
              <span class="board__rate">
                <span class="st-skeleton board__skel board__skel--rate-label"></span>
                <span class="st-skeleton board__skel board__skel--rate-value"></span>
              </span>
              <span class="board__history">
                <span class="board__card-spark"><span class="st-skeleton board__skel board__skel--spark"></span></span>
                <span class="board__history-line">
                  <span class="st-skeleton board__skel board__skel--axis"></span>
                  <span class="st-skeleton board__skel board__skel--axis"></span>
                </span>
              </span>
            </div>
          </template>
          <button
            v-for="item in items"
            :key="item.id"
            type="button"
            class="board__card st-card"
            :class="`board__card--${toneOf(item.primary_status)}`"
            aria-haspopup="dialog"
            @click="openDetail(item)"
          >
            <span class="board__card-head">
              <span class="board__icon" aria-hidden="true">
                <ProviderIcon :provider="item.provider" :size="18" />
              </span>
              <span class="board__card-id">
                <span class="board__name">{{ item.name }}</span>
                <span class="board__meta" :title="`${providerLabel(item.provider)} · ${formatMonitorModel(item.primary_model)}`">
                  {{ providerLabel(item.provider) }} · {{ formatMonitorModel(item.primary_model) }}
                </span>
              </span>
              <span class="board__badge">{{ statusLabel(item.primary_status) }}</span>
            </span>

            <span class="board__card-metrics">
              <span class="board__metric">
                <span class="board__metric-k">{{ c('status.latency') }}</span>
                <span class="board__metric-v st-num">{{ latencyText(item) }}</span>
              </span>
              <span class="board__metric">
                <span class="board__metric-k">{{ t('monitorCommon.endpointPing') }}</span>
                <span class="board__metric-v st-num">{{ pingText(item) }}</span>
              </span>
            </span>

            <span class="board__rate">
              <span class="board__metric-k">{{ c('status.availability') }} · {{ c('status.win7d') }}</span>
              <span class="board__rate-value st-num">{{ availabilityText(item) }}</span>
            </span>

            <span class="board__history">
              <span class="board__card-spark" aria-hidden="true">
                <i v-for="(tone, index) in sparkPoints(item)" :key="index" class="board__spark-cell" :class="`board__spark-cell--${tone}`"></i>
              </span>
              <span class="board__history-line">
                <span aria-hidden="true">{{ t('monitorCommon.past') }}</span>
                <span class="board__history-end">
                  <span aria-hidden="true">{{ t('monitorCommon.now') }}</span>
                  <span class="board__checked-v st-num" :title="c('status.checkedAt')">
                    <span class="sr-only">{{ c('status.checkedAt') }} </span>{{ lastChecked(item) }}
                  </span>
                </span>
              </span>
            </span>
          </button>
        </div>

        <div v-else class="board__state st-card st-card--pad">
          <span class="board__state-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6">
              <path d="M4 14l4-4 3 3 5-6 4 4" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M4 19h16" stroke-linecap="round" />
            </svg>
          </span>
          <p class="board__state-title">{{ c('status.empty') }}</p>
          <button type="button" class="st-btn st-btn--primary st-btn--sm" :disabled="loading" @click="refresh()">
            {{ c('action.retry') }}
          </button>
        </div>
      </div>
    </section>

    <MonitorDetailDialog
      :show="showDetail"
      :monitor-id="detailTarget?.id ?? null"
      :title="detailTitle"
      @close="closeDetail"
    />
  </UserShell>
</template>

<style scoped>
.board {
  padding-bottom: 0;
  --tone-ok: var(--st-ok);
  --tone-warn: var(--st-warn);
  --tone-bad: var(--st-danger);
}

.board__hero { margin-bottom: var(--st-console-gap, 16px); }
.board__top,
.board__overview {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}
.board__overview { margin-top: 8px; }
.board__summary { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; }
.board__updated { color: var(--st-ink-3); font-size: 0.76rem; }
.board__stats,
.board__legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 13px;
  margin: 0;
  padding: 0;
  color: var(--st-ink-3);
  font-size: 0.75rem;
}
.board__legend { list-style: none; }
.board__stat,
.board__legend li { display: inline-flex; align-items: baseline; gap: 5px; }
.board__legend li { align-items: center; }
.board__stat dd { margin: 0; color: var(--st-ink); font-weight: 600; }
.board__legend-dot { width: 7px; height: 7px; border-radius: 50%; }
.board__legend-dot--ok { background: var(--tone-ok); }
.board__legend-dot--warn { background: var(--tone-warn); }
.board__legend-dot--bad { background: var(--tone-bad); }

.board__controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.board__countdown { min-inline-size: 13ch; }
.board__refresh { min-inline-size: 36px; }
.board__autodot { width: 6px; height: 6px; border-radius: 50%; background: var(--tone-ok); }
.board__autodot--off { background: var(--st-ink-3); }
.board__spin { animation: board-spin 900ms linear infinite; }
@keyframes board-spin { to { transform: rotate(360deg); } }

.board__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 310px), 1fr));
  gap: var(--st-console-gap, 16px);
}
.board__card {
  --row-tone: var(--tone-ok);
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  padding: clamp(14px, 1.5vw, 18px);
  text-align: left;
  cursor: pointer;
  transition: border-color var(--st-t) var(--st-ease), background-color var(--st-t) var(--st-ease),
    transform var(--st-t-fast) var(--st-ease), box-shadow var(--st-t) var(--st-ease);
}
.board__card:hover { background: var(--st-bg-soft); box-shadow: var(--st-shadow-2), var(--st-edge); }
.board__card:active { transform: scale(0.996); }
.board__card:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.board__card--warn { --row-tone: var(--tone-warn); }
.board__card--bad { --row-tone: var(--tone-bad); }

.board__card-head { display: flex; align-items: flex-start; gap: 9px; min-width: 0; }
.board__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: var(--st-r-sm);
  color: var(--st-brand-text);
  background: var(--st-brand-soft);
}
.board__card-id { flex: 1 1 auto; min-width: 0; display: grid; gap: 2px; }
.board__name,
.board__meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.board__name { font-size: 0.95rem; font-weight: 650; color: var(--st-ink); }
.board__meta { font-size: 0.75rem; color: var(--st-ink-3); }
.board__badge {
  flex: none;
  padding: 2px 7px;
  border: 1px solid color-mix(in srgb, var(--row-tone) 28%, transparent);
  border-radius: 7px;
  color: var(--row-tone);
  background: color-mix(in srgb, var(--row-tone) 10%, transparent);
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
}

.board__card-metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.board__metric {
  display: grid;
  align-content: start;
  gap: 4px;
  padding: 8px 10px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-sm);
  background: var(--st-bg-sink);
}
.board__metric-k { color: var(--st-ink-3); font-size: 0.75rem; }
.board__metric-v { color: var(--st-ink); font-size: 0.94rem; font-weight: 650; }
.board__rate {
  display: grid;
  gap: 3px;
  padding-top: 9px;
  border-top: 1px solid var(--st-line);
}
.board__rate-value {
  color: var(--row-tone);
  font-family: var(--st-font-display);
  font-size: 1.5rem;
  font-weight: 650;
  letter-spacing: -0.02em;
  line-height: 1.15;
}

.board__history { display: grid; gap: 5px; margin-top: auto; }
.board__card-spark { display: flex; gap: 2px; height: 16px; }
.board__spark-cell { flex: 1 1 0; min-width: 0; border-radius: 2px; background: var(--st-line); }
.board__spark-cell--ok { background: var(--tone-ok); }
.board__spark-cell--warn { background: var(--tone-warn); }
.board__spark-cell--bad { background: var(--tone-bad); }
.board__history-line,
.board__history-end { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 6px; }
.board__history-line { justify-content: space-between; color: var(--st-ink-3); font-size: 0.7rem; }
.board__history-end { justify-content: flex-end; margin-inline-start: auto; }
.board__checked-v { white-space: nowrap; }
.board__checked-v::before { content: '·'; margin-inline-end: 6px; }

.board__card--sk { pointer-events: none; }
.board__skel { display: block; border-radius: 5px; }
.board__skel--name { width: min(100%, 118px); height: 20px; }
.board__skel--meta { width: min(100%, 152px); height: 16px; }
.board__skel--badge { flex: none; width: 52px; height: 22px; }
.board__skel--metric { width: 100%; height: 43px; }
.board__skel--rate-label { width: min(100%, 110px); height: 18px; }
.board__skel--rate-value { width: 68px; height: 28px; }
.board__skel--spark { width: 100%; height: 100%; border-radius: 2px; }
.board__skel--axis { width: 32px; height: 17px; }

.board__state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding-block: clamp(40px, 7vw, 72px);
  text-align: center;
}
.board__state-mark {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 1px solid var(--st-line);
  background: var(--st-bg-soft);
  color: var(--st-ink-3);
}
.board__state-title { margin: 0; font-size: 0.92rem; line-height: 1.6; color: var(--st-ink-2); max-width: 42ch; }

@media (max-width: 639px) {
  .board__controls .st-btn { min-height: 44px; }
  .board__refresh { min-inline-size: 44px; }
  .board__meta {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .board__state { padding-block: 18px; gap: 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .board__card { transition: none; }
  .board__spin { animation: none; }
}
</style>
