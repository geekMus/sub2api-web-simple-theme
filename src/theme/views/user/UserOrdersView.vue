<template>
  <UserShell>
    <section class="st-section--tight orders">
      <div class="st-shell orders__wrap">
        <div class="orders__bar st-reveal" style="--i: 2">
          <Select v-model="currentFilter" :options="statusFilters" class="orders__select" @change="handlePageChange(1)" />
          <div class="orders__actions">
            <button
              type="button"
              @click="fetchOrders"
              :disabled="loading"
              class="st-btn st-btn--quiet orders__refresh"
              :title="t('common.refresh')"
              :aria-label="t('common.refresh')"
            >
              <Icon name="refresh" size="md" :class="loading ? 'animate-spin' : ''" />
            </button>
            <button v-if="orders.length > 0 || !!errorMessage" class="st-btn st-btn--primary orders__cta" @click="router.push('/purchase')">{{ t('payment.result.backToRecharge') }}</button>
          </div>
        </div>

        <div v-if="errorMessage" class="st-card st-card--pad orders__state" role="alert">
          <div class="orders__mark orders__mark--bad">
            <svg width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
              <circle cx="12" cy="12" r="9" />
              <path stroke-linecap="round" d="M12 8v5m0 3.5h.01" />
            </svg>
          </div>
          <p class="st-display-3 orders__state-title">{{ c('orders.errorTitle') }}</p>
          <p class="st-body">{{ errorMessage }}</p>
          <button class="st-btn st-btn--primary orders__state-btn" @click="fetchOrders">{{ c('orders.retry') }}</button>
        </div>

        <div v-else class="orders__list">
          <LoadingOverlay :show="pagingOrders" :label="t('common.loading')" />
          <OrdersTable
            :orders="orders"
            :skeleton="showOrdersSkeleton"
            :refund-eligible-providers="refundEligibleProviderIds"
            @cancel="handleCancel"
            @refund="openRefundDialog"
            @row-context-menu="openOrderMenu"
          />
        </div>

        <Pagination
          v-if="pagination.total > 0"
          :page="pagination.page"
          :total="pagination.total"
          :page-size="pagination.page_size"
          @update:page="handlePageChange"
          @update:pageSize="handlePageSizeChange"
        />
      </div>
    </section>

    <!-- Cancel Confirm Dialog -->
    <BaseDialog :show="!!cancelTargetId" :title="t('payment.orders.cancel')" width="narrow" @close="cancelTargetId = null">
      <p class="st-body">{{ t('payment.confirmCancel') }}</p>
      <template #footer>
        <div class="orders__dialog-actions">
          <button class="st-btn st-btn--quiet st-btn--sm" @click="cancelTargetId = null">{{ t('common.cancel') }}</button>
          <button class="st-btn st-btn--primary st-btn--sm" :disabled="actionLoading" @click="confirmCancel">
            {{ actionLoading ? t('common.processing') : t('payment.orders.cancel') }}
          </button>
        </div>
      </template>
    </BaseDialog>

    <!-- Refund Dialog -->
    <BaseDialog :show="!!refundTarget" :title="t('payment.orders.requestRefund')" @close="refundTarget = null">
      <div v-if="refundTarget" class="flex flex-col gap-3.5">
        <div class="st-card st-card--soft st-card--pad flex flex-col">
          <div class="st-row orders__row">
            <span class="st-row__meta">{{ t('payment.orders.orderId') }}</span>
            <span class="orders__val orders__val--mono">#{{ refundTarget.id }}</span>
          </div>
          <div class="st-row orders__row">
            <span class="st-row__meta">{{ c('orders.payAmount') }}</span>
            <span class="orders__val">{{ '$' + refundTarget.amount.toFixed(2) }}</span>
          </div>
        </div>
        <div>
          <label class="st-label">{{ t('payment.refundReason') }}</label>
          <textarea v-model="refundReason" rows="3" class="st-input orders__textarea" :placeholder="t('payment.refundReasonPlaceholder')" />
        </div>
      </div>
      <template #footer>
        <div class="orders__dialog-actions">
          <button class="st-btn st-btn--quiet st-btn--sm" @click="refundTarget = null">{{ t('common.cancel') }}</button>
          <button class="st-btn st-btn--primary st-btn--sm" :disabled="actionLoading || !refundReason.trim()" @click="confirmRefund">
            {{ actionLoading ? t('common.processing') : t('payment.orders.requestRefund') }}
          </button>
        </div>
      </template>
    </BaseDialog>
  </UserShell>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useAppStore } from '@/stores'
import { paymentAPI } from '@/api/payment'
import { setPersistedPageSize } from '@/composables/usePersistedPageSize'
import { getUserTablePageSize } from '@/theme/utils/tablePageSize'
import { extractI18nErrorMessage } from '@/utils/apiError'
import type { PaymentOrder } from '@/types/payment'
import UserShell from '@/theme/components/shell/UserShell.vue'
import { useBillingCopy } from '@/composables/copy/billing'
import Pagination from '@/theme/components/common/Pagination.vue'
import BaseDialog from '@/theme/components/common/BaseDialog.vue'
import Select from '@/theme/components/common/Select.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import OrdersTable from '@/theme/components/payment/OrdersTable.vue'
import LoadingOverlay from '@/theme/components/common/LoadingOverlay.vue'
import { useContextMenu, type UserContextMenuItem } from '@/theme/composables/useUserContextMenu'
import { useClipboard } from '@/composables/useClipboard'

const { t, locale } = useI18n()
const lc = (zh: string, en: string) => (String(locale.value ?? '').toLowerCase().startsWith('zh') ? zh : en)
const { openMenu: openOrderContextMenu } = useContextMenu()
const { copyToClipboard } = useClipboard()
const { c } = useBillingCopy()
const router = useRouter()
const appStore = useAppStore()

const errorMessage = ref('')
const loading = ref(false)
const actionLoading = ref(false)
const orders = ref<PaymentOrder[]>([])
const refundEligibleProviders = ref<Set<string>>(new Set())
const refundEligibleProviderIds = computed(() => [...refundEligibleProviders.value])
const currentFilter = ref('')
const cancelTargetId = ref<number | null>(null)
const refundTarget = ref<PaymentOrder | null>(null)
const refundReason = ref('')
const pagination = reactive({ page: 1, page_size: getUserTablePageSize(), total: 0 })

/** 只有首次加载（还没有任何订单）才显示骨架；刷新时沿用旧卡片，不闪骨架 */
const showOrdersSkeleton = computed(() => loading.value && orders.value.length === 0)

/** 已有数据时的刷新/翻页：保留旧列表并盖一层加载遮罩，否则点了翻页毫无反馈 */
const pagingOrders = computed(() => loading.value && orders.value.length > 0)

const statusFilters = computed(() => [
  { value: '', label: t('common.all') },
  { value: 'PENDING', label: t('payment.status.pending') },
  { value: 'COMPLETED', label: t('payment.status.completed') },
  { value: 'FAILED', label: t('payment.status.failed') },
  { value: 'REFUNDED', label: t('payment.status.refunded') },
])

/** 右键单条订单：复制订单号 / 商户单号 / 金额，或刷新列表 */
function openOrderMenu(event: MouseEvent, order: PaymentOrder) {
  const items: UserContextMenuItem[] = [
    { key: 'order-no', label: lc('复制订单号', 'Copy order number'), icon: 'copy' },
    ...(order.out_trade_no
      ? [{ key: 'trade-no', label: lc('复制商户单号', 'Copy trade number'), icon: 'copy' }]
      : []),
    { key: 'amount', label: lc('复制实付金额', 'Copy amount'), icon: 'copy' },
    { key: 'row', label: lc('复制整行信息', 'Copy row'), icon: 'clipboard', separated: true },
    { key: 'refresh', label: lc('刷新列表', 'Refresh list'), icon: 'refresh', separated: true },
  ]
  const copy = (text: string) => {
    if (text) void copyToClipboard(text, lc('已复制', 'Copied'))
  }
  openOrderContextMenu(event, items, (key) => {
    switch (key) {
      case 'order-no':
        copy('#' + order.id)
        break
      case 'trade-no':
        copy(order.out_trade_no ?? '')
        break
      case 'amount':
        copy(`${order.pay_amount.toFixed(2)} ${order.currency ?? ''}`.trim())
        break
      case 'row':
        copy([
          '#' + order.id,
          order.status,
          order.pay_amount.toFixed(2) + ' ' + (order.currency ?? ''),
          order.created_at,
          order.out_trade_no ?? '',
        ].join('\t'))
        break
      case 'refresh':
        void fetchOrders()
        break
    }
  })
}

async function fetchOrders() {
  loading.value = true
  errorMessage.value = ''
  try {
    const res = await paymentAPI.getMyOrders({
      page: pagination.page,
      page_size: pagination.page_size,
      status: currentFilter.value || undefined,
    })
    orders.value = res.data.items || []
    pagination.total = res.data.total || 0
  } catch (err: unknown) {
    const message = extractI18nErrorMessage(err, t, 'payment.errors', t('common.error'))
    errorMessage.value = message
    appStore.showError(message)
  } finally {
    loading.value = false
  }
}

function handlePageChange(page: number) { pagination.page = page; fetchOrders() }
function handlePageSizeChange(size: number) {
  pagination.page_size = size
  pagination.page = 1
  setPersistedPageSize(size)
  fetchOrders()
}

function handleCancel(orderId: number) { cancelTargetId.value = orderId }

async function confirmCancel() {
  if (!cancelTargetId.value) return
  actionLoading.value = true
  try {
    await paymentAPI.cancelOrder(cancelTargetId.value)
    appStore.showSuccess(t('common.success'))
    cancelTargetId.value = null
    await fetchOrders()
  } catch (err: unknown) {
    appStore.showError(extractI18nErrorMessage(err, t, 'payment.errors', t('common.error')))
  } finally {
    actionLoading.value = false
  }
}

function openRefundDialog(order: PaymentOrder) { refundTarget.value = order; refundReason.value = '' }

async function confirmRefund() {
  if (!refundTarget.value || !refundReason.value.trim()) return
  actionLoading.value = true
  try {
    await paymentAPI.requestRefund(refundTarget.value.id, { reason: refundReason.value.trim() })
    appStore.showSuccess(t('common.success'))
    refundTarget.value = null
    refundReason.value = ''
    await fetchOrders()
  } catch (err: unknown) {
    appStore.showError(extractI18nErrorMessage(err, t, 'payment.errors', t('common.error')))
  } finally {
    actionLoading.value = false
  }
}

async function loadRefundEligibility() {
  try {
    const res = await paymentAPI.getRefundEligibleProviders()
    refundEligibleProviders.value = new Set(res.data.provider_instance_ids || [])
  } catch { /* ignore — default to hiding refund button */ }
}

onMounted(() => { fetchOrders(); loadRefundEligibility() })
</script>
<style scoped>
.orders { padding-top: clamp(8px, 1vw, 12px); }

/* 翻页/刷新遮罩的定位容器 */
.orders__list { position: relative; }

.orders__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: var(--st-console-gap, 16px);
}
.orders__select { width: 100%; max-width: 240px; }
.orders__actions { display: flex; align-items: center; gap: 8px; min-width: 0; }
.orders__refresh { width: 44px; min-width: 44px; height: 44px; padding: 0; }
.orders__cta { min-height: 44px; }

.orders__state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding-block: clamp(40px, 8vw, 80px);
  text-align: center;
  box-shadow: var(--st-shadow-2);
}
.orders__state-title { margin: 2px 0 0; }
.orders__state-btn { min-width: 180px; min-height: 44px; }
.orders__mark {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
}
.orders__mark--bad { background: var(--st-danger-soft); color: var(--st-danger); }

.orders__dialog-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.orders__dialog-actions .st-btn { min-height: 44px; }


.orders__textarea { width: 100%; min-height: 96px; resize: vertical; }

@media (max-width: 640px) {
  .orders__bar { flex-wrap: wrap; align-items: center; }
  .orders__select { flex: 1 1 220px; max-width: none; width: auto; }
  .orders__actions { flex: 0 0 auto; justify-content: flex-end; gap: 10px; margin-left: auto; }
  .orders__cta { flex: 0 1 auto; min-width: 0; }
  .orders__state-btn { width: 100%; min-height: 48px; }
}
</style>

