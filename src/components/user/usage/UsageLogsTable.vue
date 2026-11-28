<template>
  <div class="ulog">
    <div v-if="pendingGeoCount > 0" class="ulog__geo">
      <span class="ulog__geo-hint">{{ t('usage.ipGeo.pending', { count: pendingGeoCount }) }}</span>
      <button type="button" class="st-btn st-btn--quiet st-btn--sm" :disabled="geoLoading" @click="runGeoBatch">
        {{ geoLoading ? t('usage.ipGeo.batchFetching') : t('usage.ipGeo.batchFetch') }}
      </button>
    </div>

    <!-- 按天分组的卡片流：组间靠留白分隔，卡片内不画横线 -->
    <div class="ulog__groups">
      <section v-for="group in groups" :key="group.key" class="ulog__group">
        <header class="ulog__group-head">
          <span class="ulog__group-date">{{ group.label }}</span>
          <span class="ulog__group-meta">
            <span class="st-num">{{ group.logs.length }}</span> {{ c('usage.sum.requests') }}
            <span class="ulog__group-sep" aria-hidden="true">·</span>
            <span class="st-num">{{ fmtMoney(group.spend, 4) }}</span>
          </span>
        </header>

        <div class="ulog__cards">
          <button
            v-for="log in group.logs"
            :key="log.id"
            type="button"
            class="ulog__card"
            :title="t('usage.detail.open')"
            @click="emit('open', log)"
          >
            <span class="ulog__card-main">
              <span class="ulog__card-title">
                <span v-if="has('model')" class="ulog__model">{{ log.model || '—' }}</span>
                <span v-if="log.reasoning_effort" class="ulog__tag">{{ formatReasoningEffort(log.reasoning_effort) }}</span>
                <span v-if="has('stream')" class="ulog__tag">{{ log.stream ? t('usage.stream') : t('usage.sync') }}</span>
                <span v-if="has('billing_mode') && log.billing_mode" class="ulog__tag">{{ log.billing_mode }}</span>
              </span>
              <span class="ulog__card-meta">
                <span v-if="has('created_at')" class="ulog__item st-num">{{ fmtTime(log.created_at) }}</span>
                <span v-if="has('api_key') && log.api_key?.name" class="ulog__item">{{ log.api_key.name }}</span>
                <span v-if="has('group') && log.group?.name" class="ulog__item">{{ log.group.name }}</span>
                <span v-if="has('endpoint') && log.inbound_endpoint" class="ulog__item ulog__item--mono">{{ log.inbound_endpoint }}</span>
                <span v-if="has('ip_address') && log.ip_address" class="ulog__item ulog__item--mono">
                  {{ log.ip_address }}
                  <IpGeoCell :ip="log.ip_address" />
                </span>
                <span v-if="has('user_agent') && log.user_agent" class="ulog__item ulog__item--ua">{{ log.user_agent }}</span>
              </span>
            </span>
            <span class="ulog__card-side">
              <span v-if="has('cost')" class="ulog__cost st-num">{{ fmtMoney(log.actual_cost, 4) }}</span>
              <span v-if="has('tokens')" class="ulog__tokens st-num">
                <span class="ulog__tok">{{ fmtCompact(log.input_tokens) }}<i>{{ c('usage.logs.tokensIn') }}</i></span>
                <span class="ulog__tok">{{ fmtCompact(log.output_tokens) }}<i>{{ c('usage.logs.tokensOut') }}</i></span>
                <span v-if="(log.cache_read_tokens ?? 0) > 0" class="ulog__tok ulog__tok--cache">
                  {{ fmtCompact(log.cache_read_tokens) }}<i>{{ c('usage.logs.tokensCache') }}</i>
                </span>
              </span>
              <span v-if="has('latency')" class="ulog__latency st-num">
                {{ log.duration_ms != null ? Math.round(log.duration_ms) + ' ms' : '—' }}
              </span>
            </span>
          </button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UsageLog } from '@/types'
import { useBillingCopy } from '@/composables/copy/billing'
import { formatReasoningEffort } from '@/utils/format'
import IpGeoCell from '@/components/common/IpGeoCell.vue'
import { fetchBatch, getEntry } from '@/utils/ipGeoLookup'

interface Column { key: string; label: string }

const props = defineProps<{
  logs: UsageLog[]
  columns: Column[]
  compact?: boolean
}>()

const emit = defineEmits<{
  (e: 'open', log: UsageLog): void
  (e: 'ipGeoBatchFailed'): void
}>()

const { t } = useI18n()
const { c } = useBillingCopy()

function has(key: string): boolean {
  return props.columns.some((col) => col.key === key)
}

interface DayGroup { key: string; label: string; logs: UsageLog[]; spend: number }

const groups = computed<DayGroup[]>(() => {
  const map = new Map<string, DayGroup>()
  for (const log of props.logs) {
    const key = String(log.created_at || '').slice(0, 10) || '__unknown'
    let group = map.get(key)
    if (!group) {
      group = { key, label: fmtDayLabel(key), logs: [], spend: 0 }
      map.set(key, group)
    }
    group.logs.push(log)
    group.spend += Number(log.actual_cost ?? 0)
  }
  return Array.from(map.values())
})

function fmtDayLabel(key: string): string {
  if (!key || key === '__unknown') return '—'
  const date = new Date(key + 'T00:00:00')
  if (Number.isNaN(date.getTime())) return key
  return date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', weekday: 'short' })
}

const geoIps = computed(() =>
  Array.from(new Set(props.logs.map((log) => log.ip_address).filter((ip): ip is string => Boolean(ip)))),
)

const pendingGeoCount = computed(
  () => geoIps.value.filter((ip) => ['idle', 'error'].includes(getEntry(ip).status)).length,
)

const geoLoading = ref(false)
async function runGeoBatch() {
  geoLoading.value = true
  try {
    const ok = await fetchBatch(geoIps.value)
    if (!ok) emit('ipGeoBatchFailed')
  } finally {
    geoLoading.value = false
  }
}

function fmtTime(raw: string | null | undefined): string {
  if (!raw) return '—'
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return String(raw).slice(5, 16).replace('T', ' ')
  return date.toLocaleString(undefined, {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  })
}

function fmtMoney(value: number | null | undefined, digits = 2): string {
  return '$' + Number(value ?? 0).toFixed(digits)
}

function fmtCompact(value: number | null | undefined): string {
  const n = Number(value ?? 0)
  if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M'
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K'
  return String(n)
}
</script>

<style scoped>
.ulog { display: flex; flex-direction: column; gap: 12px; min-width: 0; }

.ulog__geo {
  display: flex; align-items: center; justify-content: flex-end; gap: 10px;
  padding: 8px 14px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-lg);
  background: var(--st-bg-soft);
}
.ulog__geo-hint { font-size: 0.76rem; color: var(--st-ink-3); }

/* 天分组：组头 + 卡片流 */
.ulog__groups { display: flex; flex-direction: column; gap: 18px; }
.ulog__group { display: flex; flex-direction: column; gap: 8px; }
.ulog__group-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 0 4px; }
.ulog__group-date { font-size: 0.82rem; font-weight: 600; color: var(--st-ink); letter-spacing: -0.01em; }
.ulog__group-meta { font-size: 0.76rem; color: var(--st-ink-3); }
.ulog__group-sep { margin-inline: 5px; }

.ulog__cards { display: flex; flex-direction: column; gap: 6px; }

/* 单条：一张轻卡片，不画横线；内容可换行 */
.ulog__card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 10px 16px;
  width: 100%;
  padding: 11px 14px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.ulog__card:hover { background: var(--st-bg-soft); border-color: var(--st-line-2); }
.ulog__card:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }

.ulog__card-main { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.ulog__card-title { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.ulog__model { font-size: 0.86rem; font-weight: 600; color: var(--st-ink); overflow-wrap: anywhere; }
.ulog__card-meta { display: flex; flex-wrap: wrap; gap: 4px 10px; min-width: 0; }
.ulog__item { font-size: 0.76rem; color: var(--st-ink-3); overflow-wrap: anywhere; min-width: 0; }
.ulog__item--mono { font-family: var(--st-font-mono); font-size: 0.72rem; }
.ulog__item--ua { flex-basis: 100%; }

.ulog__card-side { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; white-space: nowrap; }
.ulog__cost { font-size: 0.88rem; font-weight: 600; color: var(--st-ink); }
.ulog__tokens { display: inline-flex; align-items: baseline; gap: 8px; }
.ulog__tok { font-size: 0.74rem; color: var(--st-ink-3); }
.ulog__tok i { margin-left: 2px; font-style: normal; font-size: 0.66rem; color: var(--st-ink-3); opacity: 0.8; }
.ulog__tok--cache { opacity: 0.75; }
.ulog__latency { font-size: 0.74rem; color: var(--st-ink-3); }

.ulog__tag {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--st-bg-sink);
  font-size: 0.66rem;
  color: var(--st-ink-3);
  white-space: nowrap;
}

@media (max-width: 639px) {
  .ulog__card { grid-template-columns: minmax(0, 1fr); }
  .ulog__card-side { flex-direction: row; align-items: baseline; gap: 10px; }
}
</style>
