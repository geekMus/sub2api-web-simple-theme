<template>
  <UserShell>
    <section class="st-section redeem">
      <div class="st-shell redeem__wrap">
        <!-- 左栏：主操作 + 兑换记录 -->
        <div class="redeem__main">
          <div class="st-card st-card--halo redeem__card st-reveal" style="--i: 2">
            <div class="redeem__summary">
              <div class="redeem__balance">
                <span class="st-stat__label">{{ t('redeem.currentBalance') }}</span>
                <span class="redeem__amount st-num">${{ user?.balance?.toFixed(2) || '0.00' }}</span>
              </div>
              <span class="redeem__chip">
                {{ t('redeem.concurrency') }} · <b class="st-num">{{ user?.concurrency || 0 }}</b> {{ t('redeem.requests') }}
              </span>
            </div>

            <form class="redeem__form" @submit.prevent="handleRedeem">
              <div class="redeem__row">
                <div class="redeem__field">
                  <Icon name="gift" size="md" class="redeem__icon" />
                  <input
                    id="code"
                    ref="redeemInputRef"
                    v-model="redeemCode"
                    type="text"
                    required
                    :placeholder="t('redeem.redeemCodePlaceholder')"
                    :aria-label="t('redeem.redeemCodeLabel')"
                    :disabled="submitting"
                    class="st-input redeem__input"
                  />
                </div>
                <button type="submit" :disabled="!redeemCode || submitting" class="st-btn st-btn--primary redeem__submit">
                  <span v-if="submitting" class="spin-row">
                    <span class="spin"></span>{{ t('redeem.redeeming') }}
                  </span>
                  <span v-else class="spin-row">
                    <Icon name="checkCircle" size="md" />
                    {{ t('redeem.redeemButton') }}
                  </span>
                </button>
              </div>
              <p class="redeem__hint">{{ t('redeem.redeemCodeHint') }}</p>
            </form>

            <transition name="fade">
              <div v-if="redeemResult" class="notice notice--ok">
                <span class="notice__mark"><Icon name="checkCircle" size="lg" /></span>
                <div class="notice__body">
                  <h2 class="notice__title">{{ t('redeem.redeemSuccess') }}</h2>
                  <p class="st-body">{{ redeemResult.message }}</p>
                  <div class="notice__list">
                    <div v-if="redeemResult.type === 'balance'" class="notice__row">
                      <span class="notice__label">{{ t('redeem.added') }}</span>
                      <span class="notice__val st-num">${{ redeemResult.value.toFixed(2) }}</span>
                    </div>
                    <div v-else-if="redeemResult.type === 'concurrency'" class="notice__row">
                      <span class="notice__label">{{ t('redeem.added') }}</span>
                      <span class="notice__val st-num">{{ redeemResult.value }} {{ t('redeem.concurrentRequests') }}</span>
                    </div>
                    <div v-else-if="redeemResult.type === 'subscription'" class="notice__row">
                      <span class="notice__label">{{ t('redeem.subscriptionAssigned') }}</span>
                      <span class="notice__val">
                        <template v-if="redeemResult.group_name">{{ redeemResult.group_name }}</template>
                        <template v-if="redeemResult.validity_days"> · {{ t('redeem.subscriptionDays', { days: redeemResult.validity_days }) }}</template>
                      </span>
                    </div>
                    <div v-if="redeemResult.new_balance !== undefined" class="notice__row">
                      <span class="notice__label">{{ t('redeem.newBalance') }}</span>
                      <span class="notice__val st-num">${{ redeemResult.new_balance.toFixed(2) }}</span>
                    </div>
                    <div v-if="redeemResult.new_concurrency !== undefined" class="notice__row">
                      <span class="notice__label">{{ t('redeem.newConcurrency') }}</span>
                      <span class="notice__val st-num">{{ redeemResult.new_concurrency }} {{ t('redeem.requests') }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </transition>

          </div>

          <section class="hist st-reveal" style="--i: 4">
            <div class="hist__head">
              <div class="hist__title-btn">
                <span class="hist__title-wrap">
                  <h2 class="st-display-3">{{ c('redeem.history') }}</h2>
                  <span v-if="historyTotal > 0" class="hist__count st-num">{{ historyTotal }}</span>
                </span>
              </div>
              <div class="hist__tools">
                <label class="hist__size" for="redeem-history-page-size">
                  {{ t('pagination.perPage') }}
                  <Select
                    id="redeem-history-page-size"
                    :model-value="historyPageSize"
                    :options="historyPageSizeOptions"
                    :disabled="loadingHistory || submitting"
                    class="hist__select"
                    @update:model-value="setHistoryPageSize"
                  />
                </label>
                <button class="st-btn st-btn--quiet st-btn--sm" :disabled="loadingHistory || submitting || historyPage <= 1" @click="fetchHistory(historyPage - 1)">
                  {{ t('pagination.previous') }}
                </button>
                <button class="st-btn st-btn--quiet st-btn--sm" :disabled="loadingHistory || submitting || historyPage * historyPageSize >= historyTotal" @click="fetchHistory(historyPage + 1)">
                  {{ t('pagination.next') }}
                </button>
              </div>
            </div>

            <div class="hist__body">
              <div v-if="historyError" class="hist__error">
                <Icon name="exclamationCircle" size="md" />
                <span>{{ c('redeem.historyErrorBody') }}</span>
                <button type="button" class="st-btn st-btn--quiet st-btn--sm" @click="fetchHistory(historyPage)">{{ c('redeem.retry') }}</button>
              </div>

              <div v-if="loadingHistory" class="hist__loading">
                <div v-for="i in 4" :key="i" class="st-skeleton hist__sk"></div>
              </div>

              <div v-else-if="history.length === 0 && !historyError" class="hist__empty">
                <p class="st-body">{{ c('redeem.historyEmpty') }}</p>
                <button type="button" class="st-btn st-btn--quiet st-btn--sm" @click="focusRedeemInput">{{ c('redeem.historyEmptyCta') }}</button>
              </div>

              <div v-else-if="history.length > 0" class="hist__list">
                <div
                  v-for="item in history"
                  :key="(item as any).id ?? (getHistoryItemTitle(item) + String(item.created_at))"
                  class="hist__item"
                  :class="'hist__item--' + historyKind(item.type)"
                  @contextmenu.prevent.stop="openHistoryContextMenu($event, item)"
                >
                  <span class="hist__dot" aria-hidden="true"></span>
                  <span class="hist__text">
                    <span class="hist__item-title">{{ getHistoryItemTitle(item) }}</span>
                    <span class="hist__item-time">{{ formatDateTime(item.created_at) }}</span>
                  </span>
                  <span v-if="isAdminAdjustment(item.type)" class="hist__tag">admin</span>
                  <span class="hist__val st-num">{{ formatHistoryValue(item) }}</span>
                </div>
              </div>
            </div>
          </section>
        </div>

        <aside class="redeem__side st-reveal" style="--i: 3">
          <div class="st-card st-card--pad redeem__notes">
            <p class="redeem__notes-title">{{ t('redeem.aboutCodes') }}</p>
            <ul class="redeem__notes-list">
              <li>{{ t('redeem.codeRule1') }}</li>
              <li>{{ t('redeem.codeRule2') }}</li>
            </ul>
          </div>
          <ContactChannels class="redeem__contact" stacked />
        </aside>
      </div>
    </section>
  </UserShell>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import ContactChannels from '@/theme/components/common/ContactChannels.vue'
import Select, { type SelectOption } from '@/theme/components/common/Select.vue'
import { useAuthStore } from '@/stores/auth'
import { useAppStore } from '@/stores/app'
import { useSubscriptionStore } from '@/stores/subscriptions'
import { redeemAPI, type RedeemHistoryItem } from '@/api'
import UserShell from '@/theme/components/shell/UserShell.vue'
import { useBillingCopy } from '@/composables/copy/billing'
import Icon from '@/theme/components/icons/Icon.vue'
import { formatDateTime } from '@/utils/format'
import { extractI18nErrorMessage } from '@/utils/apiError'
import { useContextMenu, type UserContextMenuItem } from '@/theme/composables/useUserContextMenu'
import { useClipboard } from '@/composables/useClipboard'

const { t, locale } = useI18n()
const lc = (zh: string, en: string) => (String(locale.value ?? '').toLowerCase().startsWith('zh') ? zh : en)
const { c } = useBillingCopy()
const { openMenu: openRedeemContextMenu } = useContextMenu()
const { copyToClipboard } = useClipboard()
const authStore = useAuthStore()
const appStore = useAppStore()
const subscriptionStore = useSubscriptionStore()

const user = computed(() => authStore.user)

const redeemCode = ref('')
const submitting = ref(false)
const redeemResult = ref<{
  message: string
  type: string
  value: number
  new_balance?: number
  new_concurrency?: number
  group_name?: string
  validity_days?: number
} | null>(null)
const redeemInputRef = ref<HTMLInputElement | null>(null)
const historyError = ref(false)

// History data
const history = ref<RedeemHistoryItem[]>([])
const loadingHistory = ref(false)
const historyPage = ref(1)
const historyPageSize = ref(20)
const historyPageSizeOptions: SelectOption[] = [20, 50, 100].map(size => ({ value: size, label: String(size) }))
const historyTotal = ref(0)
let historyRequest = 0
let loadedHistoryPageSize = 20

// Helper functions for history display
const isBalanceType = (type: string) => {
  return type === 'balance' || type === 'admin_balance'
}

const isSubscriptionType = (type: string) => {
  return type === 'subscription'
}

const isAdminAdjustment = (type: string) => {
  return type === 'admin_balance' || type === 'admin_concurrency'
}

/** 记录类型 → 颜色语义（余额/并发/订阅/管理员调整） */
const historyKind = (type: string) => {
  if (type === 'admin_balance' || type === 'admin_concurrency') return 'admin'
  if (type === 'subscription') return 'sub'
  if (type === 'concurrency') return 'concurrency'
  return 'balance'
}

const getHistoryItemTitle = (item: RedeemHistoryItem) => {
  if (item.type === 'balance') {
    return t('redeem.balanceAddedRedeem')
  } else if (item.type === 'admin_balance') {
    return item.value >= 0 ? t('redeem.balanceAddedAdmin') : t('redeem.balanceDeductedAdmin')
  } else if (item.type === 'concurrency') {
    return t('redeem.concurrencyAddedRedeem')
  } else if (item.type === 'admin_concurrency') {
    return item.value >= 0 ? t('redeem.concurrencyAddedAdmin') : t('redeem.concurrencyReducedAdmin')
  } else if (item.type === 'subscription') {
    return t('redeem.subscriptionAssigned')
  }
  return t('common.unknown')
}

const formatHistoryValue = (item: RedeemHistoryItem) => {
  if (isBalanceType(item.type)) {
    const sign = item.value >= 0 ? '+' : ''
    return `${sign}$${item.value.toFixed(2)}`
  } else if (isSubscriptionType(item.type)) {
    // 订阅类型显示有效天数和分组名称
    const days = item.validity_days || Math.round(item.value)
    const groupName = item.group?.name || ''
    return groupName ? `${days}${t('redeem.days')} - ${groupName}` : `${days}${t('redeem.days')}`
  } else {
    const sign = item.value >= 0 ? '+' : ''
    return `${sign}${item.value} ${t('redeem.requests')}`
  }
}

/** 右键单条兑换记录：复制标题/数值/时间，或刷新记录 */
function openHistoryContextMenu(event: MouseEvent, item: RedeemHistoryItem) {
  const items: UserContextMenuItem[] = [
    { key: 'title', label: lc('复制记录标题', 'Copy title'), icon: 'copy' },
    { key: 'value', label: lc('复制记录数值', 'Copy value'), icon: 'copy' },
    { key: 'time', label: lc('复制时间', 'Copy time'), icon: 'copy' },
    { key: 'row', label: lc('复制整行信息', 'Copy row'), icon: 'clipboard', separated: true },
    { key: 'refresh', label: lc('刷新记录', 'Refresh list'), icon: 'refresh', separated: true },
  ]
  const copy = (text: string) => {
    if (text) void copyToClipboard(text, lc('已复制', 'Copied'))
  }
  openRedeemContextMenu(event, items, (key) => {
    switch (key) {
      case 'title':
        copy(getHistoryItemTitle(item))
        break
      case 'value':
        copy(formatHistoryValue(item))
        break
      case 'time':
        copy(formatDateTime(item.created_at))
        break
      case 'row':
        copy([
          getHistoryItemTitle(item),
          formatHistoryValue(item),
          formatDateTime(item.created_at),
        ].join('\t'))
        break
      case 'refresh':
        void fetchHistory(historyPage.value)
        break
    }
  })
}

function setHistoryPageSize(value: string | number | boolean | null): void {
  const size = Number(value)
  if (![20, 50, 100].includes(size) || size === historyPageSize.value) return
  historyPageSize.value = size
  void fetchHistory(1)
}

const fetchHistory = async (page = 1) => {
  const request = ++historyRequest
  const pageSize = historyPageSize.value
  loadingHistory.value = true
  historyError.value = false
  try {
    const result = await redeemAPI.getHistory(page, pageSize)
    if (request !== historyRequest) return
    history.value = result.items
    historyTotal.value = result.total
    historyPage.value = page
    historyPageSize.value = pageSize
    loadedHistoryPageSize = pageSize
  } catch (error) {
    if (request !== historyRequest) return
    historyError.value = true
    historyPageSize.value = loadedHistoryPageSize
    appStore.showError(t('redeem.historyLoadFailed'))
    console.error('Failed to fetch history:', error)
  } finally {
    if (request === historyRequest) loadingHistory.value = false
  }
}

function focusRedeemInput() {
  redeemInputRef.value?.focus()
}

const handleRedeem = async () => {
  if (!redeemCode.value.trim()) {
    appStore.showError(t('redeem.pleaseEnterCode'))
    return
  }

  submitting.value = true
  redeemResult.value = null

  try {
    const result = await redeemAPI.redeem(redeemCode.value.trim())

    redeemResult.value = result

    // Refresh user data to get updated balance/concurrency
    try {
      await authStore.refreshUser()
    } catch (error) {
      console.error('Failed to refresh user after redeem:', error)
      appStore.showWarning(t('redeem.userRefreshFailed'))
    }

    // If subscription type, immediately refresh subscription status
    if (result.type === 'subscription') {
      try {
        await subscriptionStore.fetchActiveSubscriptions(true) // force refresh
      } catch (error) {
        console.error('Failed to refresh subscriptions after redeem:', error)
        appStore.showWarning(t('redeem.subscriptionRefreshFailed'))
      }
    }

    // Clear the input
    redeemCode.value = ''

    // Refresh history
    await fetchHistory()

    // Show success toast
    appStore.showSuccess(t('redeem.codeRedeemSuccess'))
  } catch (error: unknown) {
    // 失败只弹 toast 提示，不在页面上留常驻错误块
    appStore.showError(extractI18nErrorMessage(error, t, 'redeem.errors', t('redeem.failedToRedeem')))
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  fetchHistory()
})
</script>

<style scoped>
.redeem { padding-top: clamp(16px, 2vw, 24px); }

/* ---- 统一栅格：主栏 + 侧栏，所有区块同宽 ---- */
.redeem__wrap {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--st-console-gap, 16px);
  margin-inline: auto;
  align-items: start;
}
@media (min-width: 960px) {
  .redeem__wrap { grid-template-columns: minmax(0, 1fr) 300px; }
}
.redeem__main { display: flex; flex-direction: column; gap: var(--st-console-gap, 16px); min-width: 0; }

/* ---- 主卡 ---- */
.redeem__card { display: flex; flex-direction: column; gap: 18px; padding: clamp(20px, 2.4vw, 28px); box-shadow: var(--st-shadow-2); }

.redeem__summary {
  display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px;
  padding-bottom: 16px; border-bottom: 1px solid var(--st-line);
}
.redeem__balance { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.redeem__amount {
  font-family: var(--st-font-display);
  font-size: clamp(1.9rem, 3.4vw, 2.5rem);
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.03em;
  color: var(--st-ink);
}
.redeem__chip {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 5px 10px; border-radius: 999px;
  background: var(--st-bg-sink);
  font-size: 0.76rem; color: var(--st-ink-2);
}
.redeem__chip b { color: var(--st-ink); font-weight: 600; }

/* ---- 表单：输入框与按钮同行 ---- */
.redeem__form { display: flex; flex-direction: column; gap: 8px; }
.redeem__row { display: flex; flex-direction: column; gap: 10px; }
@media (min-width: 640px) {
  .redeem__row { flex-direction: row; align-items: stretch; }
}
.redeem__field { position: relative; display: flex; align-items: center; flex: 1; min-width: 0; }
.redeem__icon { position: absolute; left: 16px; color: var(--st-ink-3); pointer-events: none; }
.redeem__input {
  height: 52px;
  padding-left: 46px;
  font-family: var(--st-font-mono);
  font-size: 1rem;
  letter-spacing: 0.03em;
  width: 100%;
}
.redeem__submit { height: 52px; min-width: 132px; flex: none; }
.redeem__hint { font-size: 0.76rem; color: var(--st-ink-3); }
.spin-row { display: inline-flex; align-items: center; gap: 8px; }
.spin { width: 15px; height: 15px; border-radius: 50%; border: 2px solid currentColor; border-top-color: transparent; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

/* ---- 结果提示（不再是独立卡片，内嵌主卡） ---- */
.notice {
  display: flex; gap: 12px; align-items: flex-start;
  padding: 14px 16px;
  border-radius: var(--st-r-md);
  border: 1px solid var(--st-line);
  background: var(--st-bg-soft);
}
.notice--ok { border-color: var(--st-brand-line); background: var(--st-brand-soft); }

.notice__mark { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0; }
.notice--ok .notice__mark { background: var(--st-brand); color: var(--st-brand-ink); }

.notice__body { display: flex; flex-direction: column; gap: 6px; min-width: 0; align-items: flex-start; }
.notice__title { margin: 0; font-family: var(--st-font-display); font-size: 1rem; font-weight: 650; color: var(--st-ink); }
.notice__list { display: flex; flex-direction: column; width: 100%; margin-top: 2px; }
.notice__row {
  display: flex; align-items: baseline; justify-content: space-between; gap: 12px;
  padding: 6px 0; font-size: 0.84rem;
}
.notice__row + .notice__row { border-top: 1px solid var(--st-line); }
.notice__label { color: var(--st-ink-2); }
.notice__val { color: var(--st-ink); font-weight: 600; text-align: right; overflow-wrap: anywhere; }

/* ---- 兑换记录 ---- */
.hist { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.hist__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; }
.hist__title-btn {
  display: flex; align-items: center; gap: 10px;
  padding: 0; border: 0; background: none;
  font-family: inherit; color: inherit; text-align: left;
}
.hist__title-wrap { display: flex; align-items: baseline; gap: 8px; }
.hist__title-wrap h2 { margin: 0; }
.hist__count {
  padding: 1px 7px; border-radius: 999px;
  background: var(--st-bg-sink); color: var(--st-ink-3);
  font-size: 0.72rem; font-weight: 600;
}
.hist__tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.hist__size { display: inline-flex; align-items: center; gap: 6px; font-size: 0.76rem; color: var(--st-ink-3); }
.hist__select { width: auto; }
.hist__select :deep(.select-trigger) {
  width: auto;
  min-height: 30px;
  height: 30px;
  padding: 0 9px;
  font-size: 0.78rem;
  border-radius: var(--st-r-xs);
}

.hist__body { display: block; }
.hist__error { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; color: var(--st-danger); font-size: 0.84rem; }
.hist__error span { flex: 1; min-width: 180px; color: var(--st-ink-2); }
.hist__loading { display: flex; flex-direction: column; gap: 8px; }
.hist__sk { height: 52px; border-radius: var(--st-r-md); }
.hist__empty {
  display: flex; flex-direction: column; align-items: center; gap: 10px;
  padding: 28px 20px; text-align: center;
  border: 1px dashed var(--st-line-2); border-radius: var(--st-r-lg);
  color: var(--st-ink-3);
}

/* 真正的卡片列表：行间留白 + 圆角 + 描边 */
.hist__list { display: flex; flex-direction: column; gap: 8px; }
.hist__item {
  display: flex; align-items: center; gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  transition: border-color var(--st-t) var(--st-ease), background-color var(--st-t) var(--st-ease);
}
.hist__item:hover { border-color: var(--st-brand-line); background: var(--st-bg-soft); }
.hist__dot { width: 7px; height: 7px; border-radius: 50%; flex: none; background: var(--st-chart-1); }
.hist__item--concurrency .hist__dot { background: #3b82f6; }
.hist__item--sub .hist__dot { background: #8b5cf6; }
.hist__item--admin .hist__dot { background: var(--st-ink-3); }
.hist__text { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
.hist__item-title { font-size: 0.88rem; font-weight: 500; color: var(--st-ink); }
.hist__item-time { font-size: 0.74rem; color: var(--st-ink-3); }
.hist__tag {
  padding: 1px 6px; border-radius: 999px;
  background: var(--st-bg-sink); color: var(--st-ink-3);
  font-size: 0.68rem; letter-spacing: 0.02em;
}
.hist__val { font-size: 0.92rem; font-weight: 650; color: var(--st-ink); text-align: right; flex: none; }
.hist__item--admin .hist__val { color: var(--st-ink-2); }
.hist__item--sub .hist__val { font-weight: 550; font-size: 0.84rem; color: var(--st-ink-2); }

/* ---- 侧栏说明 ---- */
.redeem__side { display: flex; flex-direction: column; gap: var(--st-console-gap, 16px); min-width: 0; }
.redeem__contact { min-width: 0; }
.redeem__notes { display: flex; flex-direction: column; gap: 10px; }
.redeem__notes-title { margin: 0; font-size: 0.72rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--st-ink-3); }
.redeem__notes-list { display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 0; list-style: none; }
.redeem__notes-list li { position: relative; padding-left: 15px; font-size: 0.82rem; line-height: 1.6; color: var(--st-ink-2); }
.redeem__notes-list li::before { content: ""; position: absolute; left: 0; top: 0.6em; width: 5px; height: 5px; border-radius: 50%; background: var(--st-brand-line); }
.fade-enter-active, .fade-leave-active { transition: opacity var(--st-t) var(--st-ease), transform var(--st-t) var(--st-ease); }
.fade-enter-from, .fade-leave-to { opacity: 0; transform: translateY(-6px); }

@media (max-width: 959px) {
  .hist__size { display: none; }
  .hist__tools { justify-content: flex-end; }
  .hist__tools .st-btn { min-height: 40px; }
}
@media (max-width: 640px) {
  .redeem__card { padding: 18px; gap: 14px; }
  .redeem__input { height: 50px; }
  .redeem__submit { height: 50px; }
  .notice { flex-direction: column; gap: 10px; }
  .notice__mark { width: 30px; height: 30px; }
  .hist__val { font-size: 0.86rem; }
  .st-btn { min-height: 44px; }
}
</style>
