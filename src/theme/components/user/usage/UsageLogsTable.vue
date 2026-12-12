<template>
  <div class="ulog" :class="{ 'ulog--with-footer': $slots.footer }">
    <div v-if="timeSort || pendingGeoCount > 0" class="ulog__tools" :class="{ 'ulog__tools--with-geo': pendingGeoCount > 0 }">
      <button
        v-if="timeSort"
        type="button"
        class="ulog__card-sort"
        :title="timeSort.nextLabel"
        @click="emit('toggleTimeSort')"
      >
        <span class="ulog__sort-field">{{ t('usage.time') }}</span>
        <span class="ulog__sort-direction" aria-live="polite">{{ timeSort.label }}</span>
        <SortIndicator :direction="timeSort.direction" />
      </button>
      <div v-if="pendingGeoCount > 0" class="ulog__geo">
        <span class="ulog__geo-hint">{{ t('usage.ipGeo.pending', { count: pendingGeoCount }) }}</span>
        <button type="button" class="st-btn st-btn--quiet st-btn--sm" :disabled="geoLoading" @click="runGeoBatch">
          {{ geoLoading ? t('usage.ipGeo.batchFetching') : t('usage.ipGeo.batchFetch') }}
        </button>
      </div>
    </div>

    <!-- 移动端用卡片展示记录。 -->
    <div class="ulog__cards">
      <article v-for="log in logs" :key="'m-' + log.id" class="ulog__card">
        <header class="flex items-baseline justify-between gap-3 min-w-0">
          <span class="ulog__card-time st-num">
            <b>{{ fmtDate(log.created_at) }}</b>
            <span>{{ fmtClock(log.created_at) }}</span>
          </span>
          <span class="ulog__card-cost st-num">{{ fmtMoney(log.actual_cost, 4) }}</span>
        </header>

        <div class="ulog__card-model">
          <i class="ulog__model-dot" aria-hidden="true"></i>
          <span class="ulog__model">{{ log.model || '—' }}</span>
          <span
            v-if="log.reasoning_effort"
            class="ulog__effort"
            :data-level="effortLevel(log.reasoning_effort)"
            :title="formatReasoningEffort(log.reasoning_effort)"
          >
            <span class="ulog__effort-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
            <span class="ulog__effort-text">{{ formatReasoningEffort(log.reasoning_effort) }}</span>
          </span>
          <span v-if="log.stream !== undefined" class="ulog__badge" :class="log.stream ? 'ulog__badge--stream' : 'ulog__badge--sync'">
            {{ log.stream ? t('usage.stream') : t('usage.sync') }}
          </span>
        </div>

        <dl class="ulog__card-facts">
          <div v-if="isShown('api_key')" class="ulog__card-fact">
            <dt>{{ colLabel('api_key') }}</dt>
            <dd>{{ log.api_key?.name || '—' }}</dd>
          </div>
          <div v-if="isShown('group')" class="ulog__card-fact">
            <dt>{{ colLabel('group') }}</dt>
            <dd>{{ log.group?.name || '—' }}</dd>
          </div>
          <div v-if="isShown('tokens')" class="ulog__card-fact">
            <dt>
              {{ colLabel('tokens') }}
              <UsageTokenPopover :log="log" />
            </dt>
            <dd><UsageLogMetrics :log="log" kind="tokens" /></dd>
          </div>
          <div v-if="isShown('latency')" class="ulog__card-fact">
            <dt>{{ colLabel('latency') }}</dt>
            <dd><UsageLogMetrics :log="log" kind="latency" /></dd>
          </div>
          <div v-if="isShown('billing_mode')" class="ulog__card-fact">
            <dt>{{ colLabel('billing_mode') }}</dt>
            <dd>{{ billingText(log) }}</dd>
          </div>
          <div class="ulog__card-fact">
            <dt>
              {{ colLabel('cost') }}
              <UsageCostPopover :log="log" />
            </dt>
            <dd class="st-num">
              {{ fmtMoney(log.actual_cost, 4) }}
              <span
                v-if="log.long_context_billing_applied"
                class="ulog__tag-longctx"
                :title="t('admin.usage.longContextPricingTooltip')"
              >{{ t('admin.usage.longContext') }}</span>
            </dd>
          </div>
          <div v-if="isShown('ip_address')" class="ulog__card-fact">
            <dt>{{ colLabel('ip_address') }}</dt>
            <dd>
              <span v-if="log.ip_address" class="ulog__mono">{{ log.ip_address }}</span>
              <span v-else class="ulog__muted">—</span>
              <IpGeoCell v-if="log.ip_address" :ip="log.ip_address" />
            </dd>
          </div>
          <div v-if="isShown('endpoint')" class="ulog__card-fact ulog__card-fact--wide">
            <dt>{{ colLabel('endpoint') }}</dt>
            <dd class="ulog__mono">{{ log.inbound_endpoint || '—' }}</dd>
          </div>
          <div v-if="isShown('user_agent')" class="ulog__card-fact ulog__card-fact--wide">
            <dt>{{ colLabel('user_agent') }}</dt>
            <dd class="ulog__ua">{{ log.user_agent || '—' }}</dd>
          </div>
        </dl>
      </article>
    </div>

    <TableShell
      :label="c('usage.logs.title')"
      scroll-class="ulog__scroll"
      table-class="ulog__table"
      :columns="tableColumns"
      :rows="logs"
      :row-key="(log) => log.id"
      row-class="ulog__row"
      sort-key="created_at"
      :sort-order="timeSortOrder ?? 'desc'"
      @row-contextmenu="(event, log) => emit('rowContextMenu', event, log)"
    >
      <template #head-created_at="{ column }">
        <button v-if="timeSort" type="button" class="ulog__sort" :title="timeSort.nextLabel"
          @click="emit('toggleTimeSort')">
          {{ column.label }}
          <SortIndicator :direction="timeSort.direction" />
        </button>
        <template v-else>{{ column.label }}</template>
      </template>

      <template #cell="{ row: log, column }">
<template v-if="column.key === 'created_at'">
                <span class="ulog__time">
                  <b class="st-num">{{ fmtDate(log.created_at) }}</b>
                  <span class="st-num">{{ fmtClock(log.created_at) }}</span>
                </span>
              </template>

              <template v-else-if="column.key === 'api_key'">
                <span v-if="log.api_key?.name" class="ulog__key" :title="log.api_key.name">{{ log.api_key.name }}</span>
                <span v-else class="ulog__muted">—</span>
              </template>

              <template v-else-if="column.key === 'model'">
                <span class="ulog__model-wrap">
                  <i class="ulog__model-dot" aria-hidden="true"></i>
                  <span class="ulog__model" :title="log.model || ''">{{ log.model || '—' }}</span>
                </span>
              </template>

              <template v-else-if="column.key === 'reasoning_effort'">
                <span
                  v-if="log.reasoning_effort"
                  class="ulog__effort"
                  :data-level="effortLevel(log.reasoning_effort)"
                  :title="formatReasoningEffort(log.reasoning_effort)"
                >
                  <span class="ulog__effort-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
                  <span class="ulog__effort-text">{{ formatReasoningEffort(log.reasoning_effort) }}</span>
                </span>
                <span v-else class="ulog__muted">—</span>
              </template>

              <template v-else-if="column.key === 'ip_address'">
                <template v-if="log.ip_address">
                  <span class="ulog__mono">{{ log.ip_address }}</span>
                  <IpGeoCell :ip="log.ip_address" />
                </template>
                <span v-else class="ulog__muted">—</span>
              </template>

              <template v-else-if="column.key === 'group'">
                <span v-if="log.group?.name" class="ulog__group" :title="log.group.name">{{ log.group.name }}</span>
                <span v-else class="ulog__muted">—</span>
              </template>

              <template v-else-if="column.key === 'stream'">
                <span class="ulog__badge" :class="log.stream ? 'ulog__badge--stream' : 'ulog__badge--sync'">
                  <svg v-if="log.stream" viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                    <path d="M1.5 8c1.6-3 3.2-3 4.8 0s3.2 3 4.8 0 2.4-2.2 3.4-1.2" stroke-linecap="round" />
                  </svg>
                  <svg v-else viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                    <path d="M2 5h9M8.5 2.5L11 5 8.5 7.5M14 11H5M7.5 8.5L5 11l2.5 2.5" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                  {{ log.stream ? t('usage.stream') : t('usage.sync') }}
                </span>
              </template>

              <template v-else-if="column.key === 'billing_mode'">
                <span class="ulog__badge ulog__badge--billing">{{ billingText(log) }}</span>
              </template>

              <template v-else-if="column.key === 'tokens'">
                <div class="ulog__cell-with-info ulog__cell-with-info--tokens">
                  <UsageLogMetrics :log="log" kind="tokens" />
                  <UsageTokenPopover :log="log" />
                </div>
              </template>

              <template v-else-if="column.key === 'cost'">
                <div class="ulog__cell-with-info ulog__cell-with-info--cost">
                  <span
                    v-if="log.long_context_billing_applied"
                    class="ulog__tag-longctx"
                    :title="t('admin.usage.longContextPricingTooltip')"
                  >{{ t('admin.usage.longContext') }}</span>
                  <span class="ulog__cost st-num">{{ fmtMoney(log.actual_cost, 4) }}</span>
                  <UsageCostPopover :log="log" />
                </div>
              </template>

              <template v-else-if="column.key === 'latency'">
                <UsageLogMetrics :log="log" kind="latency" />
              </template>

              <template v-else-if="column.key === 'endpoint'">
                <span class="ulog__mono" :title="log.inbound_endpoint || ''">{{ log.inbound_endpoint || '—' }}</span>
              </template>

              <template v-else-if="column.key === 'user_agent'">
                <span class="ulog__ua" :title="log.user_agent || ''">{{ log.user_agent || '—' }}</span>
              </template>
            
      </template>
    </TableShell>

    <div v-if="$slots.footer" class="ulog__footer" :class="{ 'ulog__footer--attached': logs.length > 0 }">
      <slot name="footer" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { UsageLog } from '@/types'
import { useBillingCopy } from '@/composables/copy/billing'
import { BILLING_MODE_IMAGE, BILLING_MODE_PER_REQUEST, BILLING_MODE_VIDEO, getDisplayBillingMode } from '@/utils/billingMode'
import { formatReasoningEffort } from '@/utils/format'
import IpGeoCell from '@/theme/components/common/IpGeoCell.vue'
import SortIndicator from '@/theme/components/icons/SortIndicator.vue'
import UsageLogMetrics from './UsageLogMetrics.vue'
import UsageTokenPopover from './UsageTokenPopover.vue'
import UsageCostPopover from './UsageCostPopover.vue'
import TableShell from '@/theme/components/common/TableShell.vue'
import { fmtClock, fmtDate, tableColLabel, tableIsShown } from './usageTableFormat'
import { useIpGeoBatch } from './useIpGeoBatch'

/**
 * 固定列（费用）在最右侧，只有横向滚动时它左侧才有内容被压住。
 * 按主流表格组件（Element Plus / Ant Design）的做法：
 *   只有「滚动条还没到最右端」时才显示阴影 —— 滚到最右就说明没有内容被遮了。
 * 容器不需要滚动（内容没超出）时，也自然不显示。
 */

interface Column { key: string; label: string }

const props = defineProps<{
  logs: UsageLog[]
  columns: Column[]
  timeSortOrder?: 'asc' | 'desc'
  /** 移动端隐藏次要列，只保留核心信息 */
  compact?: boolean
}>()

const emit = defineEmits<{
  (e: 'ipGeoBatchFailed'): void
  (e: 'toggleTimeSort'): void
  (e: 'rowContextMenu', event: MouseEvent, log: UsageLog): void
}>()

defineSlots<{
  footer?: () => unknown
}>()

const { t } = useI18n()
const { c } = useBillingCopy()

/** 列配置：类名、吸列与可排序全部在这里声明，单元格内容走 #cell 兜底插槽 */
const tableColumns = computed(() => props.columns.map((col) => ({
  key: col.key,
  label: col.label,
  sortable: col.key === 'created_at',
  pin: col.key === 'created_at' ? 'start' as const : col.key === 'cost' ? 'end' as const : undefined,
  thClass: ['ulog__th', `ulog__th--${col.key}`],
  tdClass: ['ulog__td', `ulog__td--${col.key}`],
})))

const timeSort = computed(() => {
  if (!props.timeSortOrder) return undefined

  const ascending = props.timeSortOrder === 'asc'
  return {
    ariaSort: ascending ? 'ascending' : 'descending',
    direction: props.timeSortOrder,
    label: c(ascending ? 'usage.logs.oldest' : 'usage.logs.newest'),
    nextLabel: c(ascending ? 'usage.logs.newest' : 'usage.logs.oldest'),
  } as const
})

/** 移动端卡片里是否展示某个字段（跟随用户的列设置） */
const isShown = (key: string) => tableIsShown(props.columns, key)
/** 取列的中文/本地化标题，卡片里作为字段名 */
const colLabel = (key: string) => tableColLabel(props.columns, key)

const { pendingGeoCount, geoLoading, runGeoBatch } = useIpGeoBatch(
  () => props.logs.map((log) => log.ip_address),
  () => emit('ipGeoBatchFailed'),
)
/**
 * 计费模式文案。
 *
 * 用 getDisplayBillingMode 推导而不是直接读 billing_mode：后端这一列可能为空
 * （按 token 计费的历史记录、或只回了 image_count 的图片请求），
 * 直接读会让所有空值都落到 default 显示「按 Token」——图片请求就被误标了。
 * 上游 UsageTable 也是这么做的。
 */
function billingText(log: UsageLog): string {
  switch (getDisplayBillingMode(log)) {
    case BILLING_MODE_PER_REQUEST:
      return t('availableChannels.pricing.billingModePerRequest')
    case BILLING_MODE_IMAGE:
      return t('availableChannels.pricing.billingModeImage')
    case BILLING_MODE_VIDEO:
      return t('availableChannels.pricing.billingModeVideo')
    default:
      return t('availableChannels.pricing.billingModeToken')
  }
}

/** 推理强度 → 1–4 级，用于标签上的刻度。先判 xhigh / max，否则 high 会先命中。 */
function effortLevel(effort: string | null | undefined): number {
  const raw = (effort ?? '').toString().trim().toLowerCase()
  if (!raw) return 0
  if (raw.includes('max') || raw.includes('xhigh') || raw.includes('extra')) return 4
  if (raw.includes('high')) return 3
  if (raw.includes('medium') || raw.includes('med')) return 2
  if (raw.includes('low') || raw.includes('min')) return 1
  return 0
}

function fmtMoney(value: number | null | undefined, digits = 2): string {
  return '$' + Number(value ?? 0).toFixed(digits)
}

</script>

<style scoped src="./usage-log-table.css"></style>
