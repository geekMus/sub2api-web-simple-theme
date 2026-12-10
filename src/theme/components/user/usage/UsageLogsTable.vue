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
        <Icon :name="timeSort.icon" size="sm" aria-hidden="true" />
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
              :class="['ulog__th ulog__th--' + col.key, { 'st-pin-end': col.key === 'cost', 'st-pin-end--shadow': col.key === 'cost' && showPinShadow }]"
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
                <svg
                  class="ulog__sort-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path class="ulog__sort-down" d="m3 16 4 4 4-4M7 20V4" />
                  <path class="ulog__sort-up" d="m21 8-4-4-4 4M17 4v16" />
                </svg>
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
              :class="['ulog__td ulog__td--' + col.key, { 'st-pin-end st-pin-end--body': col.key === 'cost', 'st-pin-end--shadow': col.key === 'cost' && showPinShadow }]"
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
import Icon from '@/theme/components/icons/Icon.vue'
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
let pinResizeObserver: ResizeObserver | null = null

function updatePinShadow() {
  const el = scrollEl.value
  if (!el) {
    showPinShadow.value = false
    return
  }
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
    icon: ascending ? 'arrowUp' : 'arrowDown',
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

<style scoped>
.ulog { display: flex; flex-direction: column; min-width: 0; }

.ulog__tools, .ulog__card-sort { display: none; }
.ulog__tools--with-geo { display: block; }

/* 桌面的归属地工具条与表格相接。 */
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
.ulog__tools--with-geo ~ .ulog__scroll { border-start-start-radius: 0; border-start-end-radius: 0; }

.ulog__table {
  width: 100%;
  min-width: 1180px;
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
.ulog__th--cost { text-align: right; }

/* 单元格内「内容 + 明细入口」：入口靠右、垂直居中，不撑高行高 */
.ulog__cell-with-info {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}
/* 费用列：金额/标签/ⓘ 之间也留出间距 */


/* Token 列：内容左对齐、ⓘ 跟在后面但留出呼吸感。
   不要用 space-between —— 那会把 ⓘ 推到单元格最右，和数字之间拉出一大段空白。 */
.ulog__cell-with-info--tokens {
  justify-content: space-between;
  gap: 24px;
}

/* 费用列：整块贴右。有「长上下文」标签时，标签在最左、金额与 ⓘ 依次靠右；
   没有标签时金额同样贴右，视觉上始终与列右边缘对齐。 */
.ulog__cell-with-info--cost {
  justify-content: flex-end;
  gap: 12px;
}
/* 有长上下文标签时，把标签推到最左，金额与 ⓘ 留在右侧 */
.ulog__cell-with-info--cost .ulog__tag-longctx {
  margin-inline-end: auto;
}
/* 三行 Token 指标 + 居中的 ⓘ：让 ⓘ 与整块指标垂直居中对齐 */
.ulog__cell-with-info--tokens .ulog-info { align-self: center; }
/* 明细入口：无边框、无底色，只有一枚淡色信息点。
   平时几乎隐入表格，行悬停/自身悬停/展开时才提亮 —— 不与数据抢注意力。 */
/* 明细入口按钮的样式在 simple-theme.css 的 .ulog-info ——
   按钮渲染在子组件里，本组件的 scoped 属性不会加到子组件元素上，写这里匹配不到。
   这里只保留行/卡片语境下的微调。 */
.ulog__row:hover :deep(.ulog-info) { opacity: 0.7; }
/* 卡片模式：图标跟在标签文字后面，垂直居中不撑高行 */
.ulog__card-fact dt { display: inline-flex; align-items: center; gap: 4px; }
.ulog__card-fact dt :deep(.ulog-info) { opacity: 0.6; }
.ulog__info:focus-visible {
  opacity: 1;
  color: var(--st-brand-text);
  outline: 2px solid var(--st-brand);
  outline-offset: 2px;
  border-radius: 999px;
}

.ulog__sort {
  display: inline-flex; align-items: center; gap: 4px;
  color: var(--st-ink-2);
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
  cursor: pointer;
}
.ulog__sort:hover { color: var(--st-brand-text); }

/*!
 * Lucide Arrow Down Up (https://lucide.dev/icons/arrow-down-up), ISC License
 * Copyright (c) 2026 Lucide Icons and Contributors
 *
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */
.ulog__sort-icon { width: 16px; height: 16px; flex: none; stroke: var(--st-ink-2); }
/* Use the header's accessible sort state for the visual direction too. */
[aria-sort='ascending'] .ulog__sort-up,
[aria-sort='descending'] .ulog__sort-down { stroke: var(--st-brand-text); }
.ulog__sort:focus-visible { outline: 2px solid var(--st-brand-text); outline-offset: 2px; }

/* 行：分隔线 + hover 提亮，不加卡片，保持表格的密度感。
   行必须给不透明底色：固定列（费用）是 sticky + 实色背景，
   如果行本身透明、只靠容器透出底色，hover 时固定列与其它单元格
   就会出现「一块深一块浅」的割裂感。 */
.ulog__row {
  background: var(--st-bg);
  transition: background-color var(--st-t) var(--st-ease);
}
.ulog__row:hover { background: var(--st-bg-soft); }

.ulog__td {
  padding: 11px 14px;
  vertical-align: middle;
  border-top: 1px solid var(--st-line);
  color: var(--st-ink);
}
.ulog__row:first-child .ulog__td { border-top: 0; }

.ulog__td--created_at { white-space: nowrap; }
.ulog__th--created_at, .ulog__td--created_at { min-width: 78px; }
.ulog__th--api_key, .ulog__td--api_key { min-width: 118px; }
.ulog__th--model, .ulog__td--model { min-width: 160px; }
.ulog__th--reasoning_effort, .ulog__td--reasoning_effort { min-width: 106px; }
.ulog__th--ip_address, .ulog__td--ip_address { min-width: 146px; }
.ulog__th--group, .ulog__td--group { min-width: 170px; }
.ulog__th--stream, .ulog__td--stream { min-width: 76px; white-space: nowrap; }
.ulog__th--billing_mode, .ulog__td--billing_mode { min-width: 84px; }
/* Token 列：数字必须整块不换行（曾经因为列太窄把 "326,7" 折成两行）。
   宽度按「图标 + 最大 4 位带千分位数字」估算，够 6 位数也能放下。 */
.ulog__th--tokens, .ulog__td--tokens { min-width: 132px; }
.ulog__th--cost, .ulog__td--cost { min-width: 96px; }
.ulog__th--latency, .ulog__td--latency { min-width: 154px; }
.ulog__th--endpoint, .ulog__td--endpoint { min-width: 150px; }
.ulog__td--cost { text-align: right; white-space: nowrap; }

.ulog__time { display: flex; flex-direction: column; gap: 1px; line-height: 1.25; }
.ulog__time b { font-size: 0.8rem; font-weight: 600; color: var(--st-ink); }
.ulog__time span { font-size: 0.7rem; color: var(--st-ink-3); }
.ulog__key { display: block; max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.8rem; color: var(--st-ink-2); }
.ulog__model-wrap { display: inline-flex; align-items: center; gap: 7px; max-width: 230px; }
.ulog__model-dot { flex: none; width: 6px; height: 6px; border-radius: 2px; background: var(--st-brand); box-shadow: 0 0 0 3px var(--st-brand-soft); }
.ulog__model { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; color: var(--st-ink); }
.ulog__group { display: inline-block; max-width: 240px; padding: 2px 9px; border-radius: 999px; border: 1px solid var(--st-brand-line); background: var(--st-brand-soft); color: var(--st-brand-text); font-size: 0.74rem; line-height: 1.5; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ulog__badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 7px; border: 1px solid var(--st-line); background: var(--st-bg-soft); color: var(--st-ink-2); font-size: 0.72rem; line-height: 1.4; white-space: nowrap; }
.ulog__badge--stream { border-color: var(--st-brand-line); background: var(--st-brand-soft); color: var(--st-brand-text); }
.ulog__badge--sync { color: var(--st-ink-3); }
.ulog__badge--billing { background: var(--st-bg-sink); }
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

/* 推理强度标签：与分组的品牌色胶囊区分开 —— 方角、等宽大写、带 4 格等级刻度。
   扫列时看刻度就能比较强弱，不必逐个读文字。 */
.ulog__effort {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 1px 6px;
  border-radius: 5px;
  border: 1px solid var(--st-line);
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
  font-size: 0.68rem;
  line-height: 1.5;
  white-space: nowrap;
  vertical-align: middle;
}
.ulog__effort-text {
  font-family: var(--st-font-mono);
  letter-spacing: 0.02em;
  text-transform: uppercase;
}
.ulog__effort-bars {
  display: inline-flex;
  align-items: flex-end;
  gap: 1.5px;
  height: 9px;
}
.ulog__effort-bars i {
  width: 2px;
  border-radius: 1px;
  background: var(--st-line-2);
}
.ulog__effort-bars i:nth-child(1) { height: 3px; }
.ulog__effort-bars i:nth-child(2) { height: 5px; }
.ulog__effort-bars i:nth-child(3) { height: 7px; }
.ulog__effort-bars i:nth-child(4) { height: 9px; }
.ulog__effort[data-level='1'] .ulog__effort-bars i:nth-child(-n + 1),
.ulog__effort[data-level='2'] .ulog__effort-bars i:nth-child(-n + 2),
.ulog__effort[data-level='3'] .ulog__effort-bars i:nth-child(-n + 3),
.ulog__effort[data-level='4'] .ulog__effort-bars i:nth-child(-n + 4) {
  background: var(--st-ink-2);
}

.ulog__num { font-size: 0.8rem; color: var(--st-ink-2); }
/* 费用：绿色，与「这是花了多少钱」的语义一致（上游 UsageTable 也是 text-green）。
   用 .ulog__td--cost 提高权重，压过 .ulog__td 的 color: var(--st-ink)。 */
.ulog__cost {
  font-weight: 600;
  color: var(--st-ok);
}
.ulog__td--cost .ulog__cost { color: var(--st-ok); }

/* 长上下文计费标记：贴费用旁边的小琥珀色标签，hover 显示说明。
   与上游 UsageTable 的 long-context-billing-marker 同一语义。 */
.ulog__tag-longctx {
  display: inline-flex;
  align-items: center;
  flex: none;
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid var(--st-warn-line, var(--st-line));
  background: var(--st-warn-soft, var(--st-bg-sink));
  color: var(--st-warn, var(--st-ink-2));
  font-size: 0.66rem;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
  cursor: help;
}

/* ---- 移动端卡片列表：默认隐藏，窄屏替代表格 ---- */
.ulog__cards { display: none; flex-direction: column; gap: 10px; }
.ulog__card {
  display: flex; flex-direction: column; gap: 10px;
  padding: 13px 14px;
  border-radius: var(--st-r-md);
  border: 1px solid var(--st-line);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-1);
  min-width: 0;
}

.ulog__card-time { display: inline-flex; align-items: baseline; gap: 6px; font-size: 0.78rem; color: var(--st-ink-3); }
.ulog__card-time b { font-size: 0.86rem; font-weight: 600; color: var(--st-ink); }
.ulog__card-cost { flex: none; font-size: 0.95rem; font-weight: 700; color: var(--st-ink); }
.ulog__card-model {
  display: flex; align-items: center; flex-wrap: wrap; gap: 6px;
  min-width: 0; padding-bottom: 8px;
  border-bottom: 1px solid color-mix(in srgb, var(--st-line) 60%, transparent);
}
.ulog__card-model .ulog__model { min-width: 0; overflow-wrap: anywhere; }
.ulog__card-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px 14px; margin: 0; }
.ulog__card-fact { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.ulog__card-fact--wide { grid-column: 1 / -1; }
.ulog__card-fact dt { font-size: 0.68rem; color: var(--st-ink-3); }
.ulog__card-fact dd {
  margin: 0; min-width: 0;
  font-size: 0.8rem; color: var(--st-ink);
  display: flex; align-items: center; flex-wrap: wrap; gap: 6px;
  overflow-wrap: anywhere;
}
.ulog__card-fact dd .ulog__mono,
.ulog__card-fact dd .ulog__ua { max-width: 100%; font-size: 0.78rem; }

.ulog__footer { min-width: 0; background: var(--st-bg); }

@media (min-width: 720px) {
  .ulog--with-footer {
    overflow: clip;
    border: 1px solid var(--st-line);
    border-radius: var(--st-r-lg);
    background: var(--st-bg);
    box-shadow: var(--st-shadow-1);
  }
  .ulog--with-footer .ulog__geo {
    border: 0;
    border-bottom: 1px solid var(--st-line);
    border-radius: 0;
  }
  .ulog--with-footer .ulog__scroll { border: 0; border-radius: 0; box-shadow: none; }
}

@media (max-width: 719px) {
  .ulog__tools {
    display: block;
    margin-block-end: 10px;
    padding: 0 12px;
    border: 1px solid var(--st-line);
    border-radius: var(--st-r-md);
    background: var(--st-bg);
    box-shadow: var(--st-shadow-1);
  }
  .ulog__card-sort {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 44px;
    padding-block: 6px;
    text-align: start;
    font-size: 0.8rem;
  }
  .ulog__card-sort:focus-visible { outline: 2px solid var(--st-brand-text); outline-offset: -2px; }
  .ulog__card-sort svg { color: var(--st-brand-text); }
  .ulog__sort-field { color: var(--st-ink-2); }
  .ulog__sort-direction { color: var(--st-ink); font-weight: 550; }
  .ulog__tools .ulog__geo {
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 4px 10px;
    padding: 4px 0;
    border: 0;
    border-radius: 0;
    background: transparent;
  }
  .ulog__card-sort + .ulog__geo { border-top: 1px solid var(--st-line); }
  .ulog__geo .st-btn { min-height: 44px; margin-inline-start: auto; }
  .ulog__card-fact :deep(.usage-metrics--latency dd) { white-space: normal; overflow-wrap: anywhere; }
  .ulog__cards { display: flex; }
  .ulog__scroll { display: none; }
  .ulog--with-footer .ulog__card:last-child {
    border-bottom: 0;
    border-end-start-radius: 0;
    border-end-end-radius: 0;
    box-shadow: none;
  }
  .ulog__footer {
    overflow: clip;
    border: 1px solid var(--st-line);
    border-radius: var(--st-r-md);
    box-shadow: var(--st-shadow-1);
  }
  .ulog__footer--attached {
    border-top: 0;
    border-start-start-radius: 0;
    border-start-end-radius: 0;
  }
}
</style>
