<template>
  <div class="ordt">
    <!-- 桌面 / 平板：表格（结构与列由 TableShell 配置驱动） -->
    <TableShell
      :label="c('orders.title')"
      scroll-class="ordt__scroll"
      table-class="ordt__table"
      row-class="ordt__row"
      :columns="columns"
      :rows="orders"
      :row-key="(order) => order.id"
      :loading="showSkeleton"
      :skeleton-rows="4"
      :empty="orders.length === 0"
      @row-contextmenu="(event, order) => emit('rowContextMenu', event, order)"
    >
      <template #skeleton>
        <tr v-for="i in 4" :key="'sk-row-' + i" class="ordt__row ordt__row--sk st-skeleton-delay" aria-hidden="true">
          <td v-for="n in 8" :key="n" class="ordt__td">
            <span class="st-skeleton ordt__sk" :class="{ 'ordt__sk--wide': n === 1, 'w-12 ml-auto': n > 3 && n < 7 }"></span>
          </td>
        </tr>
      </template>

      <template #empty>
        <div class="ordt__empty-state">
          <span class="ordt__empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5">
              <path d="M6 3h9l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" stroke-linejoin="round" />
              <path d="M14 3v5h5M9 13h6M9 17h4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <span>{{ t('payment.orders.empty') }}</span>
        </div>
      </template>

      <template #cell-order_no="{ row: order }">
        <span class="ordt__no st-num" :title="order.out_trade_no || '#' + order.id">
          {{ order.out_trade_no || '#' + order.id }}
        </span>
        <span class="ordt__sub st-num">#{{ order.id }}</span>
      </template>

      <template #cell-type="{ row: order }">
        <span class="ordt__type" :class="'ordt__type--' + order.order_type">{{ orderTypeLabel(order) }}</span>
      </template>

      <template #cell-method="{ row: order }">{{ methodLabel(order) }}</template>

      <template #cell-pay="{ row: order }">
        <span class="ordt__money st-num">{{ paymentAmountSymbol(order) }}{{ order.pay_amount.toFixed(2) }}</span>
      </template>

      <template #cell-credited="{ row: order }">
        <span class="ordt__money st-num">{{ creditedAmountSymbol }}{{ order.amount.toFixed(2) }}</span>
        <span v-if="(order.bonus_amount ?? 0) > 0" class="ordt__sub st-num">
          {{ t('payment.orders.bonusIncluded', { amount: creditedAmountSymbol + (order.bonus_amount ?? 0).toFixed(2) }) }}
        </span>
        <span v-if="order.refund_amount > 0" class="ordt__sub ordt__sub--warn st-num">
          {{ c('orders.refundedAmount') }} {{ paymentAmountSymbol(order) }}{{ order.refund_amount.toFixed(2) }}
        </span>
      </template>

      <template #cell-status="{ row: order }">
        <OrderStatusBadge :status="order.status" />
      </template>

      <template #cell-created="{ row: order }">
        <span class="st-num">{{ formatDate(order.created_at) }}</span>
        <span v-if="order.completed_at" class="ordt__sub st-num">{{ c('orders.completedAt') }} {{ formatDate(order.completed_at) }}</span>
      </template>

      <template #cell-actions="{ row: order }">
        <div class="inline-flex flex-wrap justify-end gap-1.5">
          <button v-if="order.status === 'PENDING'" type="button" class="st-btn st-btn--quiet st-btn--sm" @click="emit('cancel', order.id)">
            {{ t('payment.orders.cancel') }}
          </button>
          <button v-if="canRequestRefund(order)" type="button" class="st-btn st-btn--quiet st-btn--sm" @click="emit('refund', order)">
            {{ t('payment.orders.requestRefund') }}
          </button>
          <span v-if="!hasActions(order)" class="ordt__dash" aria-hidden="true">—</span>
        </div>
      </template>
    </TableShell>

    <!-- 窄屏：卡片（表格列太多，卡片更好读） -->
    <div class="ordt__cards">
      <template v-if="showSkeleton">
        <article v-for="i in 3" :key="'sk-card-' + i" class="ordt__card ordt__card--sk st-skeleton-delay" aria-hidden="true">
          <span class="st-skeleton ordt__sk ordt__sk--wide"></span>
          <span class="st-skeleton ordt__sk"></span>
          <span class="st-skeleton ordt__sk"></span>
        </article>
      </template>
      <template v-else>
        <article v-if="orders.length === 0" class="ordt__card ordt__card--empty">
          <span class="ordt__empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5">
              <path d="M6 3h9l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" stroke-linejoin="round" />
              <path d="M14 3v5h5M9 13h6M9 17h4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <span>{{ t('payment.orders.empty') }}</span>
        </article>
        <article
          v-for="order in orders"
          :key="'m-' + order.id"
          class="ordt__card"
          @contextmenu.prevent.stop="emit('rowContextMenu', $event, order)"
        >
          <header class="flex items-center justify-between gap-2.5">
            <span class="ordt__card-amount st-num">{{ paymentAmountSymbol(order) }}{{ order.pay_amount.toFixed(2) }}</span>
            <OrderStatusBadge :status="order.status" />
          </header>
          <dl class="ordt__facts">
            <div class="ordt__fact ordt__fact--wide">
              <dt>{{ t('payment.orders.orderNo') }}</dt>
              <dd class="st-num">{{ order.out_trade_no || '#' + order.id }}</dd>
            </div>
            <div class="ordt__fact">
              <dt>{{ t('payment.orders.paymentMethod') }}</dt>
              <dd>{{ methodLabel(order) }}</dd>
            </div>
            <div class="ordt__fact">
              <dt>{{ c('orders.creditedAmount') }}</dt>
              <dd class="st-num">
                {{ creditedAmountSymbol }}{{ order.amount.toFixed(2) }}
                <span v-if="(order.bonus_amount ?? 0) > 0" class="ordt__bonus">
                  · {{ t('payment.orders.bonusIncluded', { amount: creditedAmountSymbol + (order.bonus_amount ?? 0).toFixed(2) }) }}
                </span>
                <span v-if="order.refund_amount > 0" class="ordt__bonus">
                  · {{ c('orders.refundedAmount') }} {{ paymentAmountSymbol(order) }}{{ order.refund_amount.toFixed(2) }}
                </span>
              </dd>
            </div>
            <div class="ordt__fact">
              <dt>{{ t('payment.orders.createdAt') }}</dt>
              <dd class="st-num">{{ formatDate(order.created_at) }}</dd>
            </div>
          </dl>
          <div v-if="hasActions(order)" class="ordt__card-actions">
            <button v-if="order.status === 'PENDING'" type="button" class="st-btn st-btn--quiet st-btn--sm" @click="emit('cancel', order.id)">
              {{ t('payment.orders.cancel') }}
            </button>
            <button v-if="canRequestRefund(order)" type="button" class="st-btn st-btn--quiet st-btn--sm" @click="emit('refund', order)">
              {{ t('payment.orders.requestRefund') }}
            </button>
          </div>
        </article>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useSkeleton } from '@/composables/useSkeleton'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PaymentOrder } from '@/types/payment'
import { useBillingCopy } from '@/composables/copy/billing'
import OrderStatusBadge from './OrderStatusBadge.vue'
import TableShell from '@/theme/components/common/TableShell.vue'
import type { TableColumn } from '@/theme/components/common/tableTypes'
import { currencySymbol } from './currency'

const props = defineProps<{
  orders: PaymentOrder[]
  skeleton?: boolean
  refundEligibleProviders?: string[]
}>()

const emit = defineEmits<{
  (e: 'cancel', id: number): void
  (e: 'refund', order: PaymentOrder): void
  (e: 'rowContextMenu', event: MouseEvent, order: PaymentOrder): void
}>()

const { t } = useI18n()
const { c } = useBillingCopy()
const creditedAmountSymbol = currencySymbol('USD')

const refundEligibleSet = computed(() => new Set(props.refundEligibleProviders ?? []))

/** 列配置：结构、对齐、样式类全在这里；单元格内容走 #cell-<key> 插槽 */
const columns = computed<TableColumn<PaymentOrder>[]>(() => [
  { key: 'order_no', label: t('payment.orders.orderNo'), thClass: 'ordt__th', tdClass: 'ordt__td ordt__td--order' },
  { key: 'type', label: t('payment.orders.orderType'), thClass: ['ordt__th', 'ordt__th--opt'], tdClass: ['ordt__td', 'ordt__td--opt'] },
  { key: 'method', label: t('payment.orders.paymentMethod'), thClass: ['ordt__th', 'ordt__th--opt'], tdClass: ['ordt__td', 'ordt__td--opt'] },
  { key: 'pay', label: t('payment.orders.payAmount'), thClass: ['ordt__th', 'ordt__th--num'], tdClass: ['ordt__td', 'ordt__td--num'] },
  { key: 'credited', label: c('orders.creditedAmount'), thClass: ['ordt__th', 'ordt__th--num'], tdClass: ['ordt__td', 'ordt__td--num'] },
  { key: 'status', label: t('payment.orders.status'), thClass: 'ordt__th', tdClass: 'ordt__td' },
  { key: 'created', label: t('payment.orders.createdAt'), thClass: 'ordt__th', tdClass: ['ordt__td', 'ordt__td--time'] },
  { key: 'actions', label: t('payment.orders.actions'), thClass: ['ordt__th', 'ordt__th--actions'], tdClass: ['ordt__td', 'ordt__td--actions'] },
])

function paymentAmountSymbol(order: PaymentOrder): string {
  return currencySymbol(order.currency)
}

function methodLabel(order: PaymentOrder): string {
  return t('payment.methods.' + order.payment_type, order.payment_type)
}

function orderTypeLabel(order: PaymentOrder): string {
  return order.order_type === 'subscription' ? c('orders.typeSubscription') : c('orders.typeBalance')
}

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

/**
 * 暂时隐藏「已完成」订单的「申请退款」入口。
 * 业务需要时把这里改回 true，下面的资格判断无需改动即可恢复。
 */
const SHOW_REFUND_ACTION = false

function canRequestRefund(order: PaymentOrder): boolean {
  if (!SHOW_REFUND_ACTION) return false
  if (order.status !== 'COMPLETED') return false
  if (!order.provider_instance_id) return false
  return refundEligibleSet.value.has(order.provider_instance_id)
}

function hasActions(order: PaymentOrder): boolean {
  return order.status === 'PENDING' || canRequestRefund(order)
}
const { showSkeleton } = useSkeleton(computed(() => props.skeleton ?? false))
</script>

<style scoped>
.ordt { min-width: 0; }

/* ---- 表格 ---- */
.ordt__scroll {
  display: none;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-lg);
  background: var(--st-bg);
  overflow-x: auto;
  overflow-y: hidden;
}
.ordt__table { width: 100%; min-width: 660px; border-collapse: collapse; }
.ordt__th {
  padding: 10px 14px;
  text-align: left;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--st-ink-3);
  background: var(--st-bg-soft);
  border-bottom: 1px solid var(--st-line);
}
.ordt__th--num, .ordt__td--num { text-align: right; }
.ordt__th--actions, .ordt__td--actions { text-align: right; }
.ordt__td {
  padding: 11px 14px;
  border-bottom: 1px solid var(--st-line);
  color: var(--st-ink-2);
  font-size: 0.82rem;
  vertical-align: middle;
}
.ordt__row:last-child .ordt__td { border-bottom: 0; }
.ordt__row { transition: background-color var(--st-t) var(--st-ease); }
.ordt__row:hover { background: var(--st-bg-soft); }
.ordt__row--sk { pointer-events: none; }
.ordt__no {
  display: block;
  max-width: 210px;
  overflow: hidden;
  color: var(--st-ink);
  font-weight: 550;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ordt__sub { display: block; margin-top: 2px; color: var(--st-ink-3); font-size: 0.7rem; line-height: 1.35; }
.ordt__sub--warn { color: var(--st-warn); }
.ordt__money { color: var(--st-ink); font-weight: 600; white-space: nowrap; }
.ordt__type {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border: 1px solid var(--st-line);
  border-radius: 999px;
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
  font-size: 0.68rem;
  font-weight: 600;
  white-space: nowrap;
}
.ordt__type--subscription {
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
}
.ordt__td--time { white-space: nowrap; }

.ordt__dash { color: var(--st-ink-faint, var(--st-ink-3)); }
.ordt__empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding-block: 48px;
  color: var(--st-ink-3);
  font-size: 0.85rem;
}
.ordt__empty-icon {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--st-bg-soft);
  color: var(--st-ink-3);
}
.ordt__sk { display: block; height: 12px; border-radius: 999px; }
.ordt__sk--wide { width: 140px; }


/* ---- 窄屏卡片 ---- */
.ordt__cards { display: grid; gap: 10px; }
.ordt__card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 12px 14px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
}
.ordt__card--sk { gap: 10px; }
.ordt__card--empty {
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 148px;
  color: var(--st-ink-3);
  font-size: 0.85rem;
  text-align: center;
}

.ordt__card-amount {
  color: var(--st-ink);
  font-family: var(--st-font-display);
  font-size: 1.12rem;
  font-weight: 650;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}
.ordt__facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 14px; margin: 0; }
.ordt__fact { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.ordt__fact--wide { grid-column: 1 / -1; }
.ordt__fact dt { color: var(--st-ink-3); font-size: 0.68rem; letter-spacing: 0.04em; }
.ordt__fact dd { margin: 0; color: var(--st-ink-2); font-size: 0.82rem; overflow-wrap: anywhere; }
.ordt__bonus { color: var(--st-warn); }
.ordt__card-actions { display: flex; flex-wrap: wrap; gap: 8px; padding-top: 8px; border-top: 1px solid var(--st-line); }
.ordt__card-actions .st-btn { flex: 1 1 auto; min-height: 40px; }
.ordt :deep(.st-pill) { font-size: 0.72rem; }

@media (min-width: 1024px) {
  .ordt__cards { display: none; }
  .ordt__scroll { display: block; }
}
@media (max-width: 1199px) {
  .ordt__th--opt, .ordt__td--opt { display: none; }
}
</style>
