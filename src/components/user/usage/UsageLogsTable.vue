<template>
  <div class="ulog">
    <!-- 批量获取 IP 归属地 -->
    <div v-if="pendingGeoCount > 0" class="ulog__geo">
      <span class="ulog__geo-hint">{{ t('usage.ipGeo.pending', { count: pendingGeoCount }) }}</span>
      <button type="button" class="st-btn st-btn--quiet st-btn--sm" :disabled="geoLoading" @click="runGeoBatch">
        {{ geoLoading ? t('usage.ipGeo.batchFetching') : t('usage.ipGeo.batchFetch') }}
      </button>
    </div>

    <div class="ulog__scroll">
      <table class="ulog__table">
        <thead>
          <tr>
            <th v-for="col in orderedColumns" :key="col.key" :class="'ulog__th ulog__th--' + col.key">
              {{ col.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="log in logs"
            :key="log.id"
            class="ulog__row"
            :title="t('usage.detail.open')"
            @click="emit('open', log)"
          >
            <td v-for="col in orderedColumns" :key="col.key" :class="'ulog__td ulog__td--' + col.key">
              <!-- 时间：表格不再按天分组，直接带日期 -->
              <template v-if="col.key === 'created_at'">
                <span class="ulog__time st-num">{{ fmtTime(log.created_at) }}</span>
              </template>

              <!-- 模型 + 推理强度 -->
              <template v-else-if="col.key === 'model'">
                <span class="ulog__model" :title="log.model || ''">{{ log.model || '—' }}</span>
                <span v-if="log.reasoning_effort" class="ulog__tag ulog__tag--reason">
                  {{ formatReasoningEffort(log.reasoning_effort) }}
                </span>
              </template>

              <template v-else-if="col.key === 'api_key'">
                <span class="ulog__text" :title="log.api_key?.name || ''">{{ log.api_key?.name || '—' }}</span>
              </template>

              <template v-else-if="col.key === 'group'">
                <span class="ulog__text" :title="log.group?.name || ''">{{ log.group?.name || '—' }}</span>
              </template>

              <template v-else-if="col.key === 'endpoint'">
                <span class="ulog__mono" :title="log.inbound_endpoint || ''">{{ log.inbound_endpoint || '—' }}</span>
              </template>

              <!-- IP + 归属地 -->
              <template v-else-if="col.key === 'ip_address'">
                <template v-if="log.ip_address">
                  <span class="ulog__mono">{{ log.ip_address }}</span>
                  <IpGeoCell :ip="log.ip_address" />
                </template>
                <span v-else class="ulog__muted">—</span>
              </template>

              <template v-else-if="col.key === 'tokens'">
                <span class="ulog__tokens">
                  <span class="ulog__tok st-num">{{ fmtCompact(log.input_tokens) }}<i>{{ c('usage.logs.tokensIn') }}</i></span>
                  <span class="ulog__tok st-num">{{ fmtCompact(log.output_tokens) }}<i>{{ c('usage.logs.tokensOut') }}</i></span>
                  <span v-if="(log.cache_read_tokens ?? 0) > 0" class="ulog__tok ulog__tok--cache st-num">
                    {{ fmtCompact(log.cache_read_tokens) }}<i>{{ c('usage.logs.tokensCache') }}</i>
                  </span>
                </span>
              </template>

              <template v-else-if="col.key === 'latency'">
                <span class="ulog__num st-num">{{ log.duration_ms != null ? Math.round(log.duration_ms) + ' ms' : '—' }}</span>
              </template>

              <template v-else-if="col.key === 'cost'">
                <span class="ulog__cost st-num">{{ fmtMoney(log.actual_cost, 4) }}</span>
              </template>

              <template v-else-if="col.key === 'stream'">
                <span class="ulog__tag">{{ log.stream ? t('usage.stream') : t('usage.sync') }}</span>
              </template>

              <template v-else-if="col.key === 'billing_mode'">
                <span class="ulog__text">{{ log.billing_mode || '—' }}</span>
              </template>

              <template v-else-if="col.key === 'user_agent'">
                <span class="ulog__ua" :title="log.user_agent || ''">{{ log.user_agent || '—' }}</span>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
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
  /** 移动端隐藏次要列，只保留核心信息 */
  compact?: boolean
}>()

const emit = defineEmits<{
  (e: 'open', log: UsageLog): void
  (e: 'ipGeoBatchFailed'): void
}>()

const { t } = useI18n()
const { c } = useBillingCopy()

/** 表格列顺序：时间在最前，UA 最后；其余按「看数据的视线」排 */
const COLUMN_ORDER = [
  'created_at', 'model', 'api_key', 'group', 'endpoint', 'ip_address',
  'tokens', 'latency', 'cost', 'stream', 'billing_mode', 'reasoning_effort', 'user_agent',
]

const orderedColumns = computed(() =>
  props.columns
    .filter((col) => COLUMN_ORDER.includes(col.key))
    .sort((a, b) => COLUMN_ORDER.indexOf(a.key) - COLUMN_ORDER.indexOf(b.key)),
)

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
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M'
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K'
  return String(n)
}
</script>

<style scoped>
.ulog { display: flex; flex-direction: column; min-width: 0; }

/* 批量归属地工具条 */
.ulog__geo {
  display: flex; align-items: center; justify-content: flex-end; gap: 10px;
  padding: 8px 14px;
  border: 1px solid var(--st-line);
  border-bottom: 0;
  border-radius: var(--st-r-lg) var(--st-r-lg) 0 0;
  background: var(--st-bg-soft);
}
.ulog__geo-hint { font-size: 0.76rem; color: var(--st-ink-3); }

/* 表格容器 */
.ulog__scroll {
  overflow-x: auto;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-lg);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-1);
}
.ulog__geo + .ulog__scroll { border-top-left-radius: 0; border-top-right-radius: 0; }

.ulog__table {
  width: 100%;
  min-width: 980px;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 0.84rem;
}

/* 表头：吸顶 + 极小号大写，弱化成结构而非内容 */
.ulog__th {
  position: sticky;
  top: 0;
  z-index: 2;
  padding: 10px 14px;
  text-align: left;
  white-space: nowrap;
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--st-ink-3);
  background: var(--st-bg-soft);
  border-bottom: 1px solid var(--st-line);
}
.ulog__th--tokens,
.ulog__th--latency,
.ulog__th--cost { text-align: right; }

/* 行：分隔线 + hover 提亮，不加卡片，保持表格的密度感 */
.ulog__row {
  cursor: pointer;
  transition: background-color var(--st-t) var(--st-ease);
}
.ulog__row:hover { background: var(--st-bg-soft); }
.ulog__row:focus-visible { outline: 2px solid var(--st-brand); outline-offset: -2px; }

.ulog__td {
  padding: 11px 14px;
  vertical-align: top;
  border-top: 1px solid var(--st-line);
  color: var(--st-ink);
}
.ulog__row:first-child .ulog__td { border-top: 0; }

.ulog__td--created_at { white-space: nowrap; }
.ulog__th--model, .ulog__td--model { min-width: 140px; }
.ulog__th--api_key, .ulog__td--api_key { min-width: 96px; }
.ulog__th--group, .ulog__td--group { min-width: 150px; }
.ulog__th--endpoint, .ulog__td--endpoint { min-width: 150px; }
.ulog__th--ip_address, .ulog__td--ip_address { min-width: 140px; }
.ulog__td--stream { white-space: nowrap; }
.ulog__td--tokens,
.ulog__td--latency,
.ulog__td--cost { text-align: right; white-space: nowrap; }

.ulog__time { font-size: 0.78rem; color: var(--st-ink-3); }
.ulog__model { display: block; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 550; }
.ulog__text { display: block; max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--st-ink-2); }
.ulog__muted { color: var(--st-ink-3); }
.ulog__mono {
  display: block;
  font-family: var(--st-font-mono);
  font-size: 0.76rem;
  color: var(--st-ink-2);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ulog__ua {
  display: block;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.76rem;
  color: var(--st-ink-3);
}

.ulog__tag {
  display: inline-block;
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--st-bg-sink);
  font-size: 0.68rem;
  color: var(--st-ink-3);
  vertical-align: middle;
}
.ulog__tag--reason { margin-left: 6px; }

.ulog__tokens { display: inline-flex; align-items: baseline; gap: 10px; justify-content: flex-end; }
.ulog__tok { font-size: 0.8rem; color: var(--st-ink-2); }
.ulog__tok i { margin-left: 3px; font-style: normal; font-size: 0.7rem; color: var(--st-ink-3); }
.ulog__tok--cache { color: var(--st-ink-3); }

.ulog__num { font-size: 0.8rem; color: var(--st-ink-2); }
.ulog__cost { font-weight: 600; }

@media (max-width: 719px) {
  .ulog__table { min-width: 760px; }
  .ulog__th, .ulog__td { padding-left: 10px; padding-right: 10px; }
}
</style>
