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

    <div ref="scrollEl" class="ulog__scroll">
      <table class="ulog__table">
        <thead>
          <tr>
            <th
              v-for="col in columns"
              :key="col.key"
              scope="col"
              :class="['ulog__th ulog__th--' + col.key, { 'st-pin-start': col.key === 'created_at', 'st-pin-start--shadow': col.key === 'created_at' && showStartPinShadow, 'st-pin-end': col.key === 'cost', 'st-pin-end--shadow': col.key === 'cost' && showPinShadow }]"
              :aria-sort="col.key === 'created_at' ? timeSort?.ariaSort : undefined"
            >
              <button
                v-if="col.key === 'created_at' && timeSort"
                type="button"
                class="ulog__sort"
                :title="timeSort.nextLabel"
                @click="emit('toggleTimeSort')"
              >
                {{ col.label }}
                <SortIndicator :direction="timeSort.direction" />
              </button>
              <template v-else>{{ col.label }}</template>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="log in logs" :key="log.id" class="ulog__row" @contextmenu.prevent.stop="emit('rowContextMenu', $event, log)">
            <td
              v-for="col in columns"
              :key="col.key"
              :class="['ulog__td ulog__td--' + col.key, { 'st-pin-start': col.key === 'created_at', 'st-pin-start--body': col.key === 'created_at', 'st-pin-start--shadow': col.key === 'created_at' && showStartPinShadow, 'st-pin-end': col.key === 'cost', 'st-pin-end--body': col.key === 'cost', 'st-pin-end--shadow': col.key === 'cost' && showPinShadow }]"
            >
              <template v-if="col.key === 'created_at'">
                <span class="ulog__time">
                  <b class="st-num">{{ fmtDate(log.created_at) }}</b>
                  <span class="st-num">{{ fmtClock(log.created_at) }}</span>
                </span>
              </template>

              <template v-else-if="col.key === 'api_key'">
                <span v-if="log.api_key?.name" class="ulog__key" :title="log.api_key.name">{{ log.api_key.name }}</span>
                <span v-else class="ulog__muted">—</span>
              </template>

              <template v-else-if="col.key === 'model'">
                <span class="ulog__model-wrap">
                  <i class="ulog__model-dot" aria-hidden="true"></i>
                  <span class="ulog__model" :title="log.model || ''">{{ log.model || '—' }}</span>
                </span>
              </template>

              <template v-else-if="col.key === 'reasoning_effort'">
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

              <template v-else-if="col.key === 'ip_address'">
                <template v-if="log.ip_address">
                  <span class="ulog__mono">{{ log.ip_address }}</span>
                  <IpGeoCell :ip="log.ip_address" />
                </template>
                <span v-else class="ulog__muted">—</span>
              </template>

              <template v-else-if="col.key === 'group'">
                <span v-if="log.group?.name" class="ulog__group" :title="log.group.name">{{ log.group.name }}</span>
                <span v-else class="ulog__muted">—</span>
              </template>

              <template v-else-if="col.key === 'stream'">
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

              <template v-else-if="col.key === 'billing_mode'">
                <span class="ulog__badge ulog__badge--billing">{{ billingText(log) }}</span>
              </template>

              <template v-else-if="col.key === 'tokens'">
                <div class="ulog__cell-with-info ulog__cell-with-info--tokens">
                  <UsageLogMetrics :log="log" kind="tokens" />
                  <UsageTokenPopover :log="log" />
                </div>
              </template>

              <template v-else-if="col.key === 'cost'">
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

              <template v-else-if="col.key === 'latency'">
                <UsageLogMetrics :log="log" kind="latency" />
              </template>

              <template v-else-if="col.key === 'endpoint'">
                <span class="ulog__mono" :title="log.inbound_endpoint || ''">{{ log.inbound_endpoint || '—' }}</span>
              </template>

              <template v-else-if="col.key === 'user_agent'">
                <span class="ulog__ua" :title="log.user_agent || ''">{{ log.user_agent || '—' }}</span>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="$slots.footer" class="ulog__footer" :class="{ 'ulog__footer--attached': logs.length > 0 }">
      <slot name="footer" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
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
import { fetchBatch, getEntry } from '@/utils/ipGeoLookup'

/**
 * 固定列（费用）在最右侧，只有横向滚动时它左侧才有内容被压住。
 * 按主流表格组件（Element Plus / Ant Design）的做法：
 *   只有「滚动条还没到最右端」时才显示阴影 —— 滚到最右就说明没有内容被遮了。
 * 容器不需要滚动（内容没超出）时，也自然不显示。
 */
const scrollEl = ref<HTMLElement | null>(null)
const showPinShadow = ref(false)
const showStartPinShadow = ref(false)
let pinResizeObserver: ResizeObserver | null = null

function updatePinShadow() {
  const el = scrollEl.value
  if (!el) {
    showPinShadow.value = false
    showStartPinShadow.value = false
    return
  }
  showStartPinShadow.value = el.scrollLeft > 0
  // 允许 1px 误差：缩放比例下 scrollLeft + clientWidth 常与 scrollWidth 差零点几像素
  const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
  showPinShadow.value = !atEnd
}

onMounted(() => {
  updatePinShadow()
  scrollEl.value?.addEventListener('scroll', updatePinShadow, { passive: true })
  /**
   * 容器宽度变了也要重算。
   *
   * 侧栏收起/展开会改变内容区宽度，但**既不触发 window.resize 也不触发 scroll**：
   * 只监听这两个事件时，表格从「溢出」变成「放得下」之后阴影会一直留着
   * （实测 clientWidth 1526 = scrollWidth 1526，阴影却还在）。
   * 监听容器自身就把侧栏收放、窗口缩放、内容增减一并覆盖了。
   */
  if (typeof ResizeObserver !== 'undefined' && scrollEl.value) {
    pinResizeObserver = new ResizeObserver(updatePinShadow)
    pinResizeObserver.observe(scrollEl.value)
  } else {
    // 降级：不支持 ResizeObserver 时退回 window resize
    window.addEventListener('resize', updatePinShadow, { passive: true })
  }
})

onBeforeUnmount(() => {
  scrollEl.value?.removeEventListener('scroll', updatePinShadow)
  window.removeEventListener('resize', updatePinShadow)
  pinResizeObserver?.disconnect()
  pinResizeObserver = null
})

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
function isShown(key: string): boolean {
  return props.columns.some((col) => col.key === key)
}

/** 取列的中文/本地化标题，卡片里作为字段名 */
function colLabel(key: string): string {
  return props.columns.find((col) => col.key === key)?.label ?? key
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

function toDate(raw: string | null | undefined): Date | null {
  if (!raw) return null
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? null : date
}
function fmtDate(raw: string | null | undefined): string {
  const date = toDate(raw)
  if (!date) return String(raw ?? '—').slice(5, 10)
  return date.toLocaleDateString(undefined, { month: '2-digit', day: '2-digit' })
}
function fmtClock(raw: string | null | undefined): string {
  const date = toDate(raw)
  if (!date) return String(raw ?? '').slice(11, 16)
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}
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
