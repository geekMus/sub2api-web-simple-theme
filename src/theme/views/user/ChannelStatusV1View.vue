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
import ChannelStatusCardGrid from '@/theme/components/user/ChannelStatusCardGrid.vue'
import ChannelStatusListView from '@/theme/components/user/ChannelStatusListView.vue'
import MonitorDetailDialog from '@/theme/components/user/MonitorDetailDialog.vue'
import { DEFAULT_INTERVAL_SECONDS, STATUS_OPERATIONAL } from '@/constants/channelMonitor'
import { useAutoRefresh } from '@/composables/useAutoRefresh'
import { useMiscCopy } from '@/composables/copy/misc'

const { t, locale } = useI18n()
const { c } = useMiscCopy()
const lc = (zh: string, en: string) => locale.value.startsWith('zh') ? zh : en
const appStore = useAppStore()

// ── State ──
type ViewMode = 'cards' | 'list'
const VIEW_MODE_STORAGE_KEY = 'channel-status-view-mode'

function readStoredViewMode(): ViewMode {
  try {
    return localStorage.getItem(VIEW_MODE_STORAGE_KEY) === 'list' ? 'list' : 'cards'
  } catch {
    return 'cards'
  }
}

const viewMode = ref<ViewMode>(readStoredViewMode())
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

function setViewMode(mode: ViewMode) {
  viewMode.value = mode
  try {
    localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode)
  } catch {
    // localStorage 不可用时只保留当前会话内的选择
  }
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
              <div class="board__view-toggle" role="group" :aria-label="lc('显示方式', 'View mode')">
                <button
                  type="button"
                  class="board__view-btn"
                  :class="{ 'is-active': viewMode === 'cards' }"
                  :aria-pressed="viewMode === 'cards'"
                  :title="lc('卡片视图', 'Card view')"
                  :aria-label="lc('卡片视图', 'Card view')"
                  @click="setViewMode('cards')"
                >
                  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                    <rect x="3" y="3" width="5.5" height="5.5" rx="1.2" />
                    <rect x="11.5" y="3" width="5.5" height="5.5" rx="1.2" />
                    <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.2" />
                    <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.2" />
                  </svg>
                </button>
                <button
                  type="button"
                  class="board__view-btn"
                  :class="{ 'is-active': viewMode === 'list' }"
                  :aria-pressed="viewMode === 'list'"
                  :title="lc('列表视图', 'List view')"
                  :aria-label="lc('列表视图', 'List view')"
                  @click="setViewMode('list')"
                >
                  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                    <path d="M3 5h14M3 10h14M3 15h14" stroke-linecap="round" />
                  </svg>
                </button>
              </div>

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
          class="board__content"
          :aria-busy="loading && items.length === 0"
          aria-live="polite"
        >
          <ChannelStatusCardGrid
            v-if="viewMode === 'cards'"
            :items="items"
            :loading="loading"
            @select="openDetail"
          />
          <ChannelStatusListView
            v-else
            :items="items"
            :loading="loading"
            @select="openDetail"
          />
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

.board__hero {
  position: sticky;
  top: var(--cc-top-safe, 84px);
  z-index: 30;
  margin-bottom: var(--st-console-gap, 16px);
  padding: 10px 14px;
  border-radius: var(--st-r-md);
}
/* 吸顶刷新栏的遮挡层：圆角卡片左右和上方会露出滚动内容，补一层页面底色色块；
   卡片本身的底色/描边放到 ::after，避免被遮挡层覆盖。 */
.board__hero::before,
.board__hero::after {
  content: '';
  position: absolute;
  pointer-events: none;
}
.board__hero::before {
  z-index: -2;
  top: -24px;
  right: calc(-1 * var(--st-gutter));
  bottom: -12px;
  left: calc(-1 * var(--st-gutter));
  background: var(--st-canvas);
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 12px), transparent);
  mask-image: linear-gradient(to bottom, #000 calc(100% - 12px), transparent);
}
.board__hero::after {
  z-index: -1;
  inset: 0;
  border: 1px solid var(--st-line);
  border-radius: inherit;
  background: var(--st-bg);
  box-shadow: var(--st-shadow-1);
}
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
.board__view-toggle {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--st-line);
  border-radius: 10px;
  background: var(--st-bg-soft);
}
.board__view-btn {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 7px;
  color: var(--st-ink-3);
  background: transparent;
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease),
    box-shadow var(--st-t-fast) var(--st-ease);
}
.board__view-btn:hover { color: var(--st-ink); }
.board__view-btn:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 1px; }
.board__view-btn.is-active {
  color: var(--st-ink);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-1);
}
.board__countdown { min-inline-size: 13ch; }
.board__refresh { min-inline-size: 36px; }
.board__autodot { width: 6px; height: 6px; border-radius: 50%; background: var(--tone-ok); }
.board__autodot--off { background: var(--st-ink-3); }
.board__spin { animation: board-spin 900ms linear infinite; }
@keyframes board-spin { to { transform: rotate(360deg); } }
.board__content { min-width: 0; }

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
  .board__view-btn { width: 34px; height: 34px; }
  .board__state { padding-block: 18px; gap: 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .board__spin { animation: none; }
}
</style>
