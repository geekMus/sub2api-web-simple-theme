<template>
  <div class="board__grid" :aria-busy="loading && items.length === 0" aria-live="polite">
    <template v-if="loading && items.length === 0">
      <div v-for="i in 4" :key="`board-skeleton-${i}`" class="board__card st-card board__card--sk" aria-hidden="true">
        <span class="board__card-head">
          <span class="st-skeleton board__icon"></span>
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
          <span class="st-skeleton board__skel board__skel--avail-k"></span>
          <span class="st-skeleton board__skel board__skel--avail-v"></span>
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
      @click="emit('select', item)"
    >
      <span class="board__card-head">
        <span class="board__icon" aria-hidden="true">
          <ProviderIcon :provider="item.provider" :size="20" />
        </span>
        <span class="board__card-id">
          <span class="board__name">{{ item.name }}</span>
          <span class="board__meta" :title="`${providerLabel(item.provider)} · ${formatMonitorModel(item.primary_model)}`">
            {{ providerLabel(item.provider) }} · {{ formatMonitorModel(item.primary_model) }}
          </span>
        </span>
        <span class="board__badge">
          {{ statusLabel(item.primary_status) }}
        </span>
      </span>

      <span class="board__card-metrics">
        <span class="board__metric">
          <span class="board__metric-k">{{ lc('探测延迟', 'Probe latency') }}</span>
          <span class="board__metric-v st-num">{{ milliseconds(item.primary_latency_ms) }}</span>
        </span>
        <span class="board__metric">
          <span class="board__metric-k">{{ t('monitorCommon.endpointPing') }}</span>
          <span class="board__metric-v st-num">{{ milliseconds(item.primary_ping_latency_ms) }}</span>
        </span>
      </span>

      <span class="board__rate">
        <span class="board__metric-k">{{ c('status.availability') }} · {{ c('status.win7d') }}</span>
        <span class="board__rate-value st-num">{{ formatPercent(item.availability_7d) }}</span>
      </span>

      <span class="board__history">
        <span class="board__card-spark" aria-hidden="true">
          <i v-for="(tone, index) in sparkPoints(item)" :key="index" class="board__spark-cell"
             :class="`board__spark-cell--${tone}`"></i>
        </span>
        <span class="board__history-line" aria-hidden="true">
          <span>{{ lc('过去', 'Past') }}</span>
          <span>{{ lc('现在', 'Now') }}</span>
        </span>
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { UserMonitorView } from '@/api/channelMonitor'
import { STATUS_DEGRADED, STATUS_OPERATIONAL } from '@/constants/channelMonitor'
import { useChannelMonitorFormat } from '@/composables/useChannelMonitorFormat'
import { useMiscCopy } from '@/composables/copy/misc'
import ProviderIcon from '@/theme/components/icons/ProviderIcon.vue'

defineProps<{
  items: UserMonitorView[]
  loading?: boolean
}>()

const emit = defineEmits<{
  select: [item: UserMonitorView]
}>()

const { t, locale } = useI18n()
const { c } = useMiscCopy()
const { providerLabel, formatMonitorModel, formatPercent } = useChannelMonitorFormat()

const lc = (zh: string, en: string) => locale.value.startsWith('zh') ? zh : en

function toneOf(status: string): 'ok' | 'warn' | 'bad' {
  if (status === STATUS_OPERATIONAL) return 'ok'
  if (status === STATUS_DEGRADED) return 'warn'
  return 'bad'
}

function milliseconds(value: number | null): string {
  return value == null ? t('common.noData') : `${Math.round(value).toLocaleString()} ms`
}

function statusLabel(status: string): string {
  const tone = toneOf(status)
  if (tone === 'ok') return c('status.badgeOk')
  if (tone === 'warn') return c('status.badgeWarn')
  return c('status.badgeBad')
}

function sparkPoints(item: UserMonitorView): string[] {
  const recent = (item.timeline ?? []).slice(-60)
  return [...Array<string>(60 - recent.length).fill('empty'), ...recent.map(point => toneOf(point.status))]
}
</script>

<style scoped>
.board__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
  gap: 16px;
  --tone-ok: var(--st-ok);
  --tone-warn: var(--st-warn);
  --tone-bad: var(--st-danger);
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
.board__card--sk { pointer-events: none; cursor: default; }

.board__card-head { display: flex; align-items: flex-start; gap: 11px; min-width: 0; }
.board__card-id { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.board__icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 42px;
  height: 42px;
  border-radius: var(--st-r-sm, 10px);
  color: var(--st-brand-text);
  background: var(--st-brand-soft);
}

.board__badge {
  flex: none;
  align-self: flex-start;
  padding: 3px 10px;
  border-radius: 8px;
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
  color: var(--row-tone);
  background: color-mix(in srgb, var(--row-tone) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--row-tone) 28%, transparent);
}

.board__card-metrics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.board__metric {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-sm, 10px);
  background: var(--st-bg-sink);
}
.board__metric-k { font-size: 0.78rem; color: var(--st-ink-3); }
.board__metric-v { font-size: 1.12rem; font-weight: 650; color: var(--st-ink); }
.board__rate { display: flex; flex-direction: column; gap: 6px; padding-top: 16px; border-top: 1px solid var(--st-line); }
.board__rate-value {
  font-family: var(--st-font-display);
  font-size: clamp(1.45rem, 2vw, 2.1rem);
  font-weight: 650;
  letter-spacing: -0.03em;
  color: var(--row-tone);
}

.board__history { display: grid; gap: 8px; margin-top: auto; }
.board__history-line { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.75rem; color: var(--st-ink-3); }
.board__card-spark { display: flex; gap: 2px; height: 20px; }
.board__spark-cell { flex: 1 1 0; min-width: 0; border-radius: 4px; background: var(--st-line); }
.board__spark-cell--ok { background: var(--tone-ok); opacity: 0.85; }
.board__spark-cell--warn { background: var(--tone-warn); }
.board__spark-cell--bad { background: var(--tone-bad); }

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

.board__skel { display: block; border-radius: 6px; }
.board__skel--name { width: min(100%, 148px); height: 22px; }
.board__skel--meta { width: min(100%, 196px); height: 17px; }
.board__skel--badge { width: 58px; height: 26px; border-radius: 999px; flex: none; }
.board__skel--metric { width: 100%; height: 46px; }
.board__skel--avail-k { width: min(100%, 116px); height: 17px; }
.board__skel--avail-v { width: 72px; height: 35px; }
.board__skel--spark { width: 100%; height: 100%; border-radius: 2px; }
.board__skel--axis { width: 34px; height: 16px; }

@media (max-width: 639px) {
  .board__meta {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
@media (max-width: 560px) {
  .board__name { font-size: 0.88rem; }
}
</style>
