<template>
  <UserShell>
    <section class="st-section--tight board">
      <div class="st-shell">
        <header class="board__hero">
          <div class="board__top">
            <div class="board__pills st-reveal" style="--i: 3">
              <span class="st-pill st-pill--dot" :class="overallStatus === 'operational' ? 'st-pill--accent' : 'board__pill--warn'">
                {{ overallStatus === 'operational' ? c('status.overallOk') : c('status.overallDegraded') }}
              </span>
              <span v-if="countdown > 0" class="st-pill st-num board__countdown">
                {{ t('monitorCommon.nextUpdateIn', { n: countdown }) }}
              </span>
            </div>

            <div class="board__controls st-reveal" style="--i: 3">
              <button
                type="button"
                class="st-btn st-btn--quiet st-btn--sm"
                :title="autoRefresh.enabled.value ? c('status.pause') : c('status.resume')"
                @click="toggleAutoRefresh"
              >
                <span class="board__autodot" :class="{ 'board__autodot--off': !autoRefresh.enabled.value }" aria-hidden="true"></span>
                {{ c('status.autoRefresh') }}
              </button>

              <button
                type="button"
                class="st-btn st-btn--sm"
                :disabled="loading"
                :title="t('common.refresh')"
                @click="refresh()"
              >
                <svg :class="{ 'board__spin': loading }" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                  <path d="M16 10a6 6 0 1 1-1.8-4.3M16 4v4h-4" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
            </div>
          </div>

          <dl class="board__stats st-reveal" style="--i: 3">
            <div class="board__stat st-stat">
              <dt class="st-stat__label">{{ c('status.statChannels') }}</dt>
              <dd class="st-stat__value st-num">{{ items.length }}</dd>
            </div>
            <div class="board__stat st-stat">
              <dt class="st-stat__label">{{ c('status.statOk') }}</dt>
              <dd class="st-stat__value st-num">{{ operationalCount }}</dd>
            </div>
            <div class="board__stat st-stat">
              <dt class="st-stat__label">{{ c('status.statLatency') }}</dt>
              <dd class="board__stat-inline">
                <span class="st-stat__value st-num">{{ avgLatencyMs ?? '-' }}</span>
                <span class="st-stat__unit">ms</span>
              </dd>
            </div>
          </dl>
        </header>

        <!-- 加载骨架 -->
        <!-- 错误 -->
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

        <!-- 加载态 / 渠道卡片网格：同一个容器，只切内部内容，避免加载完成时整块换布局 -->
        <div
          v-else-if="items.length > 0 || loading"
          class="board__grid"
          :aria-busy="loading && items.length === 0"
          aria-live="polite"
        >
          <!-- 骨架：与真实渠道卡同构（头部 / 两格指标 / 可用率 / 记录条 / 页脚），尺寸按实测真实元素定 -->
          <template v-if="loading && items.length === 0">
            <div v-for="i in 4" :key="`board-skeleton-${i}`" class="board__card st-card board__card--sk" aria-hidden="true">
              <span class="board__card-head">
                <span class="st-skeleton board__skel board__skel--dot"></span>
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
              <span class="board__card-avail">
                <span class="st-skeleton board__skel board__skel--avail-k"></span>
                <span class="st-skeleton board__skel board__skel--avail-v"></span>
              </span>
              <span class="board__card-spark"><span class="st-skeleton board__skel board__skel--spark"></span></span>
              <span class="board__card-foot">
                <span class="st-skeleton board__skel board__skel--foot"></span>
                <span class="st-skeleton board__skel board__skel--go"></span>
              </span>
            </div>
          </template>
          <button
            v-for="item in items"
            :key="item.id"
            type="button"
            class="board__card st-card"
            :class="`board__card--${toneOf(item.primary_status)}`"
            @click="openDetail(item)"
          >
            <!-- 头部：状态点 + 名称 + 状态徽章 -->
            <span class="board__card-head">
              <span class="board__dot" aria-hidden="true"></span>
              <span class="board__card-id">
                <span class="board__name">{{ item.name }}</span>
                <span class="board__meta" :title="`${providerLabel(item.provider)} · ${formatMonitorModel(item.primary_model)}`">
                  {{ providerLabel(item.provider) }} · {{ formatMonitorModel(item.primary_model) }}
                </span>
              </span>
              <span class="board__badge" :class="`board__badge--${toneOf(item.primary_status)}`">
                {{ statusLabel(item.primary_status) }}
              </span>
            </span>

            <!-- 两格指标：延迟 / PING -->
            <span class="board__card-metrics">
              <span class="board__metric">
                <span class="board__metric-k">{{ c('status.latency') }}</span>
                <span class="board__metric-v st-num">{{ latencyText(item) }}</span>
              </span>
              <span class="board__metric">
                <span class="board__metric-k">{{ c('status.ping') }}</span>
                <span class="board__metric-v st-num">{{ pingText(item) }}</span>
              </span>
            </span>

            <!-- 可用率：本卡主角 -->
            <span class="board__card-avail">
              <span class="board__avail-k">{{ c('status.availability') }} · {{ windowLabel }}</span>
              <span class="board__avail-v st-num">{{ availabilityText(item) }}<i>%</i></span>
            </span>

            <!-- 最近检测记录条：一次一格，按状态着色 -->
            <span class="board__card-spark" aria-hidden="true">
              <i
                v-for="(point, pi) in sparkPoints(item)"
                :key="pi"
                class="board__spark-cell"
                :class="`board__spark-cell--${toneOf(point.status)}`"
              ></i>
            </span>

            <span class="board__card-foot">
              <span class="board__checked-v st-num">{{ lastChecked(item) }}</span>
              <span class="board__go" aria-hidden="true">
                <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7">
                  <path d="M7.5 5l5 5-5 5" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
            </span>
          </button>
        </div>

        <!-- 空状态 -->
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
        <p class="board__legend">
          <span><i class="board__legend-dot board__legend-dot--ok"></i>{{ c('status.legendOk') }}</span>
          <span><i class="board__legend-dot board__legend-dot--warn"></i>{{ c('status.legendWarn') }}</span>
          <span><i class="board__legend-dot board__legend-dot--bad"></i>{{ c('status.legendFail') }}</span>
        </p>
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

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppStore } from '@/stores/app'
import { extractApiErrorMessage } from '@/utils/apiError'
import { formatDateTime } from '@/utils/format'
import {
  list as listChannelMonitorViews,
  type UserMonitorView,
} from '@/api/channelMonitor'
import UserShell from '@/theme/components/shell/UserShell.vue'
import MonitorDetailDialog from '@/theme/components/user/MonitorDetailDialog.vue'
import { DEFAULT_INTERVAL_SECONDS, STATUS_OPERATIONAL, STATUS_DEGRADED } from '@/constants/channelMonitor'
import { useAutoRefresh } from '@/composables/useAutoRefresh'
import { useChannelMonitorFormat } from '@/composables/useChannelMonitorFormat'
import { useMiscCopy } from '@/composables/copy/misc'

const { t } = useI18n()
const { c } = useMiscCopy()
const appStore = useAppStore()
const { providerLabel, formatMonitorModel } = useChannelMonitorFormat()

// ── State ──
const items = ref<UserMonitorView[]>([])
const loading = ref(false)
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
const countdown = autoRefresh.countdown

// ── Computed ──
/** 页头三个大数字：渠道数 / 正常数 / 平均延迟。 */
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

/** 可用率固定看近 7 天：更远的窗口对「现在能不能用」没有指导意义，不再提供切换。 */
function resolveAvailability(item: UserMonitorView): number | null {
  return item.availability_7d ?? null
}

function availabilityText(item: UserMonitorView): string {
  const v = resolveAvailability(item)
  // 卡片里 % 由模板单独渲染成小字，这里只给数字
  return v == null ? '-' : (Math.round(v * 10) / 10).toFixed(1)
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

/** 最近检测记录条：取时间线最后 N 个点，按状态着色（与上游的 60 格记录条同构） */
function sparkPoints(item: UserMonitorView): { status: string }[] {
  const timeline = item.timeline ?? []
  const slice = timeline.slice(-60)
  return slice.map((p) => ({ status: p.status }))
}

function latencyText(item: UserMonitorView): string {
  const v = item.primary_latency_ms ?? item.primary_ping_latency_ms
  return v == null ? '-' : `${Math.round(v)} ms`
}

/** 卡片可用率标题上的窗口标签，固定 7 天。 */
const windowLabel = computed(() => c('status.win7d'))

function lastChecked(item: UserMonitorView): string {
  const last = item.timeline?.[item.timeline.length - 1]
  if (!last?.checked_at) return '-'
  return formatDateTime(last.checked_at) || '-'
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

<style scoped>
.board {
  padding-bottom: 0;
  --tone-ok: var(--st-brand);
  --tone-warn: var(--st-warn);
  --tone-bad: var(--st-danger);
}

.board__hero {
  display: flex;
  flex-direction: column;
  gap: clamp(10px, 1.2vw, 14px);
  margin-bottom: clamp(12px, 1.4vw, 18px);
}
/* 首行：状态胶囊 + 刷新控件，两端对齐；统计单独一行，不再用分隔线 */
.board__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.board__title { margin-top: 12px; }
.board__lede { margin-top: 14px; }
.board__pills { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0; }
.board__pill--warn {
  color: var(--tone-warn);
  border-color: color-mix(in srgb, var(--tone-warn) 30%, transparent);
  background: color-mix(in srgb, var(--tone-warn) 12%, transparent);
}
.board__countdown { color: var(--st-ink-3); }

.board__stats {
  display: flex;
  flex-wrap: wrap;
  gap: clamp(14px, 2vw, 24px);
  margin: 0;
  padding: 0;
}
.board__stat { min-width: 72px; }
.board__stat dt { margin: 0; }
.board__stat dd { margin: 0; }
.board__stat-inline { display: flex; align-items: baseline; gap: 2px; }

.board__controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.board__autodot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--tone-ok);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--tone-ok) 22%, transparent);
}
.board__autodot--off { background: var(--st-ink-3); box-shadow: none; }
.board__spin { animation: board-spin 900ms linear infinite; }
@keyframes board-spin { to { transform: rotate(360deg); } }

/* 加载骨架：外框复用 .board__card，内部块高度对齐实测真实元素 */
.board__card--sk { pointer-events: none; cursor: default; }
.board__skel { display: block; border-radius: 6px; }
.board__skel--dot { width: 8px; height: 8px; margin-top: 6px; border-radius: 50%; flex: none; }
.board__skel--name { width: 148px; height: 26px; }
.board__skel--meta { width: 196px; height: 20px; }
.board__skel--badge { width: 58px; height: 26px; border-radius: 999px; flex: none; }
.board__skel--metric { width: 100%; height: 46px; }
.board__skel--avail-k { width: 116px; height: 20px; }
.board__skel--avail-v { width: 72px; height: 46.8px; margin-left: auto; }
.board__skel--spark { width: 100%; height: 100%; border-radius: 2px; }
.board__skel--foot { width: 112px; height: 20px; }
.board__skel--go { width: 14px; height: 14px; margin-left: auto; }

/* ---- 渠道卡片网格（对齐上游站的信息密度，沿用我们的胶囊/卡片语言） ---- */
.board__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
  gap: 16px;
}
.board__card {
  --row-tone: var(--tone-ok);
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: clamp(18px, 1.8vw, 24px);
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

.board__card-head { display: flex; align-items: flex-start; gap: 11px; min-width: 0; }
.board__card-id { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 5px; }

.board__dot {
  flex: none;
  width: 8px;
  height: 8px;
  margin-top: 6px;
  border-radius: 50%;
  background: var(--row-tone);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--row-tone) 18%, transparent);
}

/* 状态徽章：与状态点同色，弱底 */
.board__badge {
  flex: none;
  align-self: flex-start;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
  color: var(--row-tone);
  background: color-mix(in srgb, var(--row-tone) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--row-tone) 28%, transparent);
}

/* 两格指标：延迟 / PING */
.board__card-metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.board__metric {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 11px 13px;
  border-radius: var(--st-r-sm, 10px);
  background: var(--st-bg-sink);
}
.board__metric-k { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--st-ink-3); }
.board__metric-v { font-size: 0.95rem; font-weight: 600; color: var(--st-ink); font-variant-numeric: tabular-nums; }

/* 可用率：本卡主角，但仍控制在正文 2 倍以内 */
.board__card-avail { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; padding-top: 4px; }
.board__card-avail .board__avail-k { font-size: 0.78rem; color: var(--st-ink-3); }
.board__card-avail .board__avail-v {
  font-family: var(--st-font-display);
  font-size: 1.85rem;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: var(--row-tone);
}
.board__card-avail .board__avail-v i { margin-left: 2px; font-style: normal; font-size: 0.85rem; font-weight: 500; opacity: 0.75; }

/* 最近检测记录条：一格一个采样点 */
.board__card-spark {
  display: flex;
  gap: 2px;
  height: 22px;
  align-items: stretch;
}
.board__spark-cell { flex: 1 1 0; min-width: 1px; border-radius: 2px; background: var(--st-line); }
.board__spark-cell--ok { background: var(--tone-ok); opacity: 0.85; }
.board__spark-cell--warn { background: var(--tone-warn); }
.board__spark-cell--bad { background: var(--tone-bad); }

.board__card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid color-mix(in srgb, var(--st-line) 60%, transparent);
}
.board__card-foot .board__checked-v { font-size: 0.78rem; color: var(--st-ink-3); }
.board__card:hover .board__go { color: var(--st-brand-text); }

.board__id { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.board__name {
  font-size: 1.02rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--st-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.board__meta {
  font-size: 0.8rem;
  color: var(--st-ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 窄屏：模型名较长，允许折到两行，避免只看到半截 id（桌面仍单行） */
@media (max-width: 639px) {
  .board__meta {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}

.board__avail,
.board__checked { display: flex; flex-direction: column; gap: 3px; }
.board__avail-k,
.board__checked-k { font-size: 10px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--st-ink-3); }
.board__avail-v,
.board__checked-v {
  font-size: 0.82rem;
  font-weight: 550;
  color: var(--st-ink);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.board__latency { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.board__latency-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.board__latency-k { font-size: 10px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--st-ink-3); }
.board__latency-v { font-size: 0.78rem; color: var(--st-ink-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
.board__bar {
  display: block;
  height: 5px;
  border-radius: 999px;
  background: var(--st-bg-sink);
  overflow: hidden;
}
.board__bar i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, color-mix(in srgb, var(--row-tone) 45%, transparent), var(--row-tone));
  transition: width var(--st-t-slow) var(--st-ease);
}

.board__go { color: var(--st-ink-3); display: grid; place-items: center; }
.board__row:hover .board__go { color: var(--st-brand-text); }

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

.board__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin: 18px 0 0;
  padding-left: 4px;
  font-size: 0.74rem;
  color: var(--st-ink-3);
}
.board__legend span { display: inline-flex; align-items: center; gap: 6px; }
.board__legend-dot { width: 7px; height: 7px; border-radius: 50%; }
.board__legend-dot--ok { background: var(--tone-ok); }
.board__legend-dot--warn { background: var(--tone-warn); }
.board__legend-dot--bad { background: var(--tone-bad); }

@media (max-width: 860px) {
  .board__row {
    grid-template-columns: 10px minmax(0, 1fr) 24px;
    grid-template-areas:
      'dot id go'
      'dot latency latency'
      'dot meta meta';
    row-gap: 8px;
    padding: 14px;
  }
  .board__dot { grid-area: dot; align-self: start; margin-top: 5px; }
  .board__id { grid-area: id; }
  .board__latency { grid-area: latency; }
  .board__avail { grid-area: meta; flex-direction: row; align-items: baseline; gap: 6px; }
  .board__checked { display: none; }
  .board__go { grid-area: go; align-self: start; }
}

@media (max-width: 720px) {
  .board__state { padding-block: 18px; gap: 8px; }
  .board__stats { gap: 14px 18px; }
  .board__hero { gap: 18px; }
  .board__controls { display: grid; grid-template-columns: minmax(0, 1fr) auto; width: 100%; }
  .board__stat { flex: 1 1 0; }
  .board__avail-k,
  .board__checked-k,
  .board__latency-k { font-size: 12px; }
  .board__meta { font-size: 0.78rem; }
  .board__controls .st-btn { min-height: 44px; }
  .board__legend { font-size: 0.8rem; gap: 12px; }
}
@media (max-width: 719px) and (max-height: 740px) {
  .board__hero { gap: 10px; }
  .board__pills { gap: 6px; }
  .board__lede { display: none; }
  .board__state { padding: 12px; }
  .board__legend { font-size: 0.74rem; gap: 10px; padding-top: 2px; }
  .board__hero { margin-bottom: 12px; }
  .board { gap: 14px; }
  .board__controls .st-btn { min-height: 40px; }
  .board__title { font-size: 1.5rem; }
  .board__lede { display: none; }
  .board__stats { gap: 8px 12px; }
  .board__state { padding-block: 16px; }
  .board__controls { gap: 8px; }
}
@media (max-width: 560px) {
  .board__name { font-size: 0.88rem; }
  .board__avail-v,
  .board__latency-v { font-size: 0.8rem; }
}
</style>
