<script setup lang="ts">
import { useSkeleton } from '@/composables/useSkeleton'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UserMonitorView } from '@/api/channelMonitor'
import { useMiscCopy } from '@/composables/copy/misc'
import { useChannelMonitorFormat } from '@/composables/useChannelMonitorFormat'
import { STATUS_DEGRADED, STATUS_OPERATIONAL } from '@/constants/channelMonitor'
import ProviderIcon from '@/theme/components/icons/ProviderIcon.vue'
import { formatDateTime } from '@/utils/format'

const props = defineProps<{
  items: UserMonitorView[]
  loading?: boolean
}>()

const emit = defineEmits<{
  select: [item: UserMonitorView]
}>()

const { t } = useI18n()
const { c } = useMiscCopy()
const { providerLabel, formatMonitorModel, formatPercent } = useChannelMonitorFormat()

const historyLength = 60
const initialLoading = computed(() => props.loading && props.items.length === 0)
const availabilityLabel = computed(() => `${c('status.availability')} · ${c('status.win7d')}`)
const rows = computed(() => props.items.map((item) => {
  const tone = toneOf(item.primary_status)
  const points = [...(item.timeline ?? [])]
    .sort((left, right) => Date.parse(left.checked_at) - Date.parse(right.checked_at))
    .slice(-historyLength)
  const lastCheckedAt = points[points.length - 1]?.checked_at
  const emptyCells = Array<'empty'>(historyLength - points.length).fill('empty')

  return {
    item,
    tone,
    meta: `${providerLabel(item.provider)} · ${formatMonitorModel(item.primary_model)}`,
    status: statusLabel(tone),
    checkedAt: lastCheckedAt ? formatDateTime(lastCheckedAt) || '—' : '—',
    history: [...emptyCells, ...points.map((point) => toneOf(point.status))],
  }
}))

function toneOf(status: string): 'ok' | 'warn' | 'bad' {
  if (status === STATUS_OPERATIONAL) return 'ok'
  if (status === STATUS_DEGRADED) return 'warn'
  return 'bad'
}

function statusLabel(tone: ReturnType<typeof toneOf>): string {
  if (tone === 'ok') return c('status.badgeOk')
  if (tone === 'warn') return c('status.badgeWarn')
  return c('status.badgeBad')
}

function milliseconds(value: number | null): string {
  return value == null ? '—' : `${Math.round(value)} ms`
}
const { showSkeleton } = useSkeleton(initialLoading)
</script>

<template>
  <div class="st-list channel-list" :aria-busy="initialLoading" aria-live="polite">
    <div class="st-row channel-list__head" aria-hidden="true">
      <span>{{ c('status.channel') }}</span>
      <span>{{ c('status.state') }}</span>
      <span>{{ t('monitorCommon.dialogLatency') }}</span>
      <span>{{ t('monitorCommon.endpointPing') }}</span>
      <span>{{ availabilityLabel }}</span>
      <span>{{ t('monitorCommon.history60pts', { n: historyLength }) }}</span>
      <span></span>
    </div>

    <template v-if="showSkeleton">
      <div v-for="index in 6" :key="index" class="st-row channel-list__row" aria-hidden="true">
        <span class="channel-list__main">
          <span class="st-skeleton channel-list__icon"></span>
          <span class="channel-list__name">
            <span class="st-skeleton channel-list__placeholder channel-list__placeholder--name"></span>
            <span class="st-skeleton channel-list__placeholder channel-list__placeholder--meta"></span>
          </span>
        </span>
        <span class="st-skeleton channel-list__badge channel-list__placeholder--badge"></span>
        <span class="channel-list__metrics">
          <span v-for="metric in 3" :key="metric" class="st-skeleton channel-list__placeholder channel-list__placeholder--metric"></span>
        </span>
        <span class="channel-list__history">
          <span class="st-skeleton channel-list__placeholder channel-list__placeholder--spark"></span>
          <span class="st-skeleton channel-list__placeholder channel-list__placeholder--meta"></span>
        </span>
      </div>
    </template>

    <button
      v-for="row in rows"
      :key="row.item.id"
      type="button"
      class="st-row channel-list__row channel-list__action"
      :class="`channel-list__row--${row.tone}`"
      aria-haspopup="dialog"
      @click="emit('select', row.item)"
    >
      <span class="channel-list__main">
        <span class="channel-list__icon" aria-hidden="true">
          <ProviderIcon :provider="row.item.provider" :size="16" brand />
        </span>
        <span class="channel-list__name">
          <span class="st-row__title" :title="row.item.name">{{ row.item.name }}</span>
          <span class="st-row__meta" :title="row.meta">{{ row.meta }}</span>
        </span>
      </span>
      <span class="channel-list__badge">{{ row.status }}</span>
      <span class="channel-list__metrics">
        <span class="channel-list__metric">
          <span class="channel-list__label">{{ t('monitorCommon.dialogLatency') }}</span>
          <span class="st-num">{{ milliseconds(row.item.primary_latency_ms) }}</span>
        </span>
        <span class="channel-list__metric">
          <span class="channel-list__label">{{ t('monitorCommon.endpointPing') }}</span>
          <span class="st-num">{{ milliseconds(row.item.primary_ping_latency_ms) }}</span>
        </span>
        <span class="channel-list__metric">
          <span class="channel-list__label">{{ availabilityLabel }}</span>
          <span class="st-num">{{ formatPercent(row.item.availability_7d) }}</span>
        </span>
      </span>
      <span class="channel-list__history">
        <span class="channel-list__spark" aria-hidden="true">
          <i
            v-for="(tone, index) in row.history"
            :key="index"
            class="channel-list__spark-cell"
            :class="`channel-list__spark-cell--${tone}`"
          ></i>
        </span>
        <span class="channel-list__history-line">
          <span aria-hidden="true">{{ t('monitorCommon.past') }}</span>
          <span class="channel-list__history-end">
            <span aria-hidden="true">{{ t('monitorCommon.now') }}</span>
            <span class="st-num" :title="c('status.checkedAt')">
              <span class="sr-only">{{ c('status.checkedAt') }} </span>{{ row.checkedAt }}
            </span>
          </span>
        </span>
      </span>
      <span class="channel-list__arrow" aria-hidden="true">
        <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6">
          <path d="m7.5 4.5 5 5.5-5 5.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </span>
    </button>
  </div>
</template>

<style scoped>
.channel-list {
  --tone-ok: var(--st-ok);
  --tone-warn: var(--st-warn);
  --tone-bad: var(--st-danger);
  container: channel-list / inline-size;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  overflow: hidden;
}
.channel-list__head { display: none; }
.channel-list__row {
  grid-template-columns: minmax(0, 1fr) auto 18px;
  grid-template-areas:
    'main badge arrow'
    'metrics metrics metrics'
    'history history history';
  gap: 8px 10px;
  width: 100%;
  padding: 12px 14px;
  text-align: start;
}
.channel-list__action {
  background: transparent;
  color: inherit;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease);
}
.channel-list__action:hover { background: var(--st-bg-soft); }
.channel-list__action:focus-visible { outline: 2px solid var(--st-brand); outline-offset: -2px; }
.channel-list__row--ok { --row-tone: var(--tone-ok); }
.channel-list__row--warn { --row-tone: var(--tone-warn); }
.channel-list__row--bad { --row-tone: var(--tone-bad); }
.channel-list__main { grid-area: main; display: flex; align-items: center; gap: 9px; min-width: 0; }
.channel-list__icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: var(--st-r-sm);
}
.channel-list__action .channel-list__icon {
  color: var(--st-ink-2);
  background: var(--st-bg-soft);
}
.channel-list__name { display: grid; flex: 1 1 auto; min-width: 0; gap: 2px; }
.channel-list__name .st-row__title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.channel-list__name .st-row__meta {
  display: -webkit-box;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.channel-list__badge {
  grid-area: badge;
  justify-self: end;
  padding: 2px 8px;
  border-radius: var(--st-r-sm);
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
}
.channel-list__action .channel-list__badge {
  border: 1px solid color-mix(in srgb, var(--row-tone) 28%, transparent);
  background: color-mix(in srgb, var(--row-tone) 10%, transparent);
  color: var(--row-tone);
}
.channel-list__metrics {
  grid-area: metrics;
  display: flex;
  flex-wrap: wrap;
  gap: 5px 14px;
  font-size: 0.8rem;
  color: var(--st-ink-2);
}
.channel-list__metric { display: flex; align-items: baseline; gap: 5px; white-space: nowrap; }
.channel-list__label { font-size: 0.75rem; color: var(--st-ink-3); }
.channel-list__history { grid-area: history; display: grid; gap: 3px; min-width: 0; }
.channel-list__spark { display: flex; gap: 1px; height: 13px; }
.channel-list__spark-cell { flex: 1 1 0; min-width: 0; border-radius: 2px; background: var(--st-line); }
.channel-list__spark-cell--ok { background: var(--tone-ok); }
.channel-list__spark-cell--warn { background: var(--tone-warn); }
.channel-list__spark-cell--bad { background: var(--tone-bad); }
.channel-list__history-line {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 2px 6px;
  color: var(--st-ink-3);
  font-size: 0.7rem;
}
.channel-list__history-end { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 2px 6px; }
.channel-list__arrow { grid-area: arrow; display: grid; place-items: center; color: var(--st-ink-3); }
.channel-list__placeholder { display: block; border-radius: 5px; }
.channel-list__placeholder--name { width: min(100%, 118px); height: 18px; }
.channel-list__placeholder--meta { width: min(100%, 142px); height: 13px; }
.channel-list__placeholder--badge { width: 50px; height: 22px; }
.channel-list__placeholder--metric { width: 52px; height: 16px; }
.channel-list__placeholder--spark { width: 100%; height: 13px; }

@container channel-list (min-width: 790px) {
  .channel-list__head,
  .channel-list__row {
    display: grid;
    grid-template-columns: minmax(150px, 1.4fr) 80px 86px 94px 108px minmax(150px, 1fr) 18px;
    grid-template-areas: none;
    gap: 10px;
  }
  .channel-list__head {
    padding: 8px 14px;
    color: var(--st-ink-3);
    background: var(--st-bg-soft);
    font-size: 0.72rem;
    font-weight: 600;
  }
  .channel-list__main,
  .channel-list__badge,
  .channel-list__history,
  .channel-list__arrow { grid-area: auto; }
  .channel-list__name .st-row__meta { display: block; text-overflow: ellipsis; white-space: nowrap; }
  .channel-list__badge { justify-self: start; }
  .channel-list__metrics { display: contents; }
  .channel-list__label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .channel-list__action { transition: none; }
}
</style>
