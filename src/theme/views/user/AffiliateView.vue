<template>
  <UserShell>
    <section class="st-section--tight aff">
      <div class="st-shell">
        <!-- 错误 -->
        <div v-if="errorMessage" class="st-card st-card--pad aff__state" role="alert">
          <div class="aff__state-mark">
            <svg width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
              <circle cx="12" cy="12" r="9" />
              <path stroke-linecap="round" d="M12 8v5m0 3.5h.01" />
            </svg>
          </div>
          <p class="st-display-3 aff__state-title">{{ c('aff.errorTitle') }}</p>
          <p class="st-body">{{ errorMessage }}</p>
          <button class="st-btn st-btn--primary aff__state-btn" @click="loadAffiliateDetail()">{{ c('aff.retry') }}</button>
        </div>

        <template v-else>
        <!-- 数据 + 转余额：一条面板，数字和动作放在一起；加载时同容器原地换骨架 -->
        <section class="st-card aff__panel" :aria-busy="showSkeleton">
          <div class="aff__stats">
            <div class="aff__stat aff__stat--accent">
              <template v-if="showSkeleton">
                <span class="st-skeleton aff__sk aff__sk--label"></span>
                <span class="st-skeleton aff__sk aff__sk--value"></span>
                <span class="aff__sk-hint">
                  <span class="st-skeleton aff__sk aff__sk--hint"></span>
                  <span class="st-skeleton aff__sk aff__sk--hint"></span>
                </span>
              </template>
              <template v-else-if="detail">
                <p class="st-stat__label">{{ t('affiliate.stats.rebateRate') }}</p>
                <p class="st-stat__value st-num">{{ formattedRebateRate }}<span class="st-stat__unit">%</span></p>
                <p class="aff__hint">{{ t('affiliate.stats.rebateRateHint') }}</p>
              </template>
            </div>
            <div class="aff__stat">
              <template v-if="showSkeleton">
                <span class="st-skeleton aff__sk aff__sk--label"></span>
                <span class="st-skeleton aff__sk aff__sk--value"></span>
              </template>
              <template v-else-if="detail">
                <p class="st-stat__label">{{ t('affiliate.stats.invitedUsers') }}</p>
                <p class="st-stat__value st-num">{{ formatCount(detail.aff_count) }}</p>
              </template>
            </div>
            <div class="aff__stat">
              <template v-if="showSkeleton">
                <span class="st-skeleton aff__sk aff__sk--label"></span>
                <span class="st-skeleton aff__sk aff__sk--value"></span>
              </template>
              <template v-else-if="detail">
                <p class="st-stat__label">{{ t('affiliate.stats.availableQuota') }}</p>
                <p class="st-stat__value st-num aff__value--accent">{{ formatCurrency(detail.aff_quota) }}</p>
              </template>
            </div>
            <div class="aff__stat">
              <template v-if="showSkeleton">
                <span class="st-skeleton aff__sk aff__sk--label"></span>
                <span class="st-skeleton aff__sk aff__sk--value"></span>
              </template>
              <template v-else-if="detail">
                <p class="st-stat__label">{{ t('affiliate.stats.totalQuota') }}</p>
                <p class="st-stat__value st-num">{{ formatCurrency(detail.aff_history_quota) }}</p>
                <p v-if="detail.aff_frozen_quota > 0" class="aff__hint aff__hint--warn">
                  {{ t('affiliate.stats.frozenQuota') }}: {{ formatCurrency(detail.aff_frozen_quota) }}
                </p>
              </template>
            </div>
          </div>

          <div class="aff__transfer">
            <div class="aff__transfer-copy" :class="{ 'aff__transfer-copy--sk': showSkeleton }">
              <template v-if="showSkeleton">
                <span class="st-skeleton aff__sk aff__sk--t-title"></span>
                <span class="st-skeleton aff__sk aff__sk--t-note"></span>
                <span class="st-skeleton aff__sk aff__sk--t-note"></span>
              </template>
              <template v-else-if="detail">
                <p class="aff__transfer-title">{{ c('aff.transferTitle') }}</p>
                <p class="aff__transfer-note">{{ t('affiliate.transfer.description') }}</p>
                <p v-if="detail.aff_quota <= 0" class="aff__hint aff__hint--warn">{{ t('affiliate.transfer.empty') }}</p>
              </template>
            </div>
            <span v-if="showSkeleton" class="st-skeleton aff__sk-btn" aria-hidden="true"></span>
            <button
              v-else-if="detail"
              class="st-btn st-btn--primary aff__transfer-btn"
              :disabled="transferring || detail.aff_quota <= 0"
              @click="transferQuota"
            >
              {{ transferring ? t('affiliate.transfer.transferring') : t('affiliate.transfer.button') }}
            </button>
          </div>
        </section>

          <!-- 邀请链接：加载时同一张卡里换骨架，卡片本身不动 -->
          <section class="st-card st-card--pad aff__card aff__card--invite" :aria-busy="showSkeleton">
            <header class="aff__card-head">
              <template v-if="showSkeleton">
                <span class="st-skeleton aff__sk aff__sk--h2"></span>
                <span class="st-skeleton aff__sk aff__sk--body"></span>
              </template>
              <template v-else-if="detail">
                <h2 class="st-display-3">{{ c('aff.inviteTitle') }}</h2>
                <p class="st-body">{{ t('affiliate.description') }}</p>
              </template>
            </header>

            <div class="aff__fields">
              <template v-if="showSkeleton">
                <div v-for="i in 2" :key="i" class="aff__field">
                  <span class="st-skeleton aff__sk aff__sk--field-label"></span>
                  <div class="aff__valuebox">
                    <span class="st-skeleton aff__sk aff__sk--code"></span>
                    <span class="st-skeleton aff__sk-btn"></span>
                  </div>
                </div>
              </template>
              <template v-else-if="detail">
              <div class="aff__field">
                <p class="st-label">{{ t('affiliate.yourCode') }}</p>
                <div class="aff__valuebox">
                  <code class="aff__code">{{ detail.aff_code }}</code>
                  <button
                    class="st-btn st-btn--quiet aff__copy"
                    :class="{ 'aff__copy--done': copiedField === 'code' }"
                    :aria-label="copiedField === 'code' ? t('affiliate.copied') : t('affiliate.copyCode')"
                    @click="copyCode"
                  >
                    <svg
                      v-if="copiedField === 'code'"
                      class="aff__copy-ico"
                      viewBox="0 0 16 16"
                      width="15"
                      height="15"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.8"
                      aria-hidden="true"
                    >
                      <path d="M3.2 8.6l3 3 6.6-7" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                    <svg
                      v-else
                      class="aff__copy-ico"
                      viewBox="0 0 16 16"
                      width="15"
                      height="15"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      aria-hidden="true"
                    >
                      <rect x="5.6" y="5.6" width="8" height="8" rx="1.5" />
                      <path d="M10.4 3.6v-.7c0-.72-.58-1.3-1.3-1.3H3.9c-.72 0-1.3.58-1.3 1.3v5.4c0 .72.58 1.3 1.3 1.3h.6" stroke-linecap="round" />
                    </svg>
                    <span>{{ copiedField === 'code' ? t('affiliate.copied') : t('affiliate.copyCode') }}</span>
                  </button>
                </div>
              </div>
              <div class="aff__field">
                <p class="st-label">{{ t('affiliate.inviteLink') }}</p>
                <div class="aff__valuebox">
                  <code class="aff__link">{{ inviteLink }}</code>
                  <button
                    class="st-btn st-btn--primary aff__copy"
                    :class="{ 'aff__copy--done': copiedField === 'link' }"
                    :aria-label="copiedField === 'link' ? t('affiliate.copied') : t('affiliate.copyLink')"
                    @click="copyInviteLink"
                  >
                    <svg
                      v-if="copiedField === 'link'"
                      class="aff__copy-ico"
                      viewBox="0 0 16 16"
                      width="15"
                      height="15"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.8"
                      aria-hidden="true"
                    >
                      <path d="M3.2 8.6l3 3 6.6-7" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                    <svg
                      v-else
                      class="aff__copy-ico"
                      viewBox="0 0 16 16"
                      width="15"
                      height="15"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      aria-hidden="true"
                    >
                      <rect x="5.6" y="5.6" width="8" height="8" rx="1.5" />
                      <path d="M10.4 3.6v-.7c0-.72-.58-1.3-1.3-1.3H3.9c-.72 0-1.3.58-1.3 1.3v5.4c0 .72.58 1.3 1.3 1.3h.6" stroke-linecap="round" />
                    </svg>
                    <span>{{ copiedField === 'link' ? t('affiliate.copied') : t('affiliate.copyLink') }}</span>
                  </button>
                </div>
              </div>
              </template>
            </div>

            <ul class="aff__tips">
              <template v-if="showSkeleton">
                <li v-for="i in 3" :key="i"><span class="st-skeleton aff__sk aff__sk--tip"></span></li>
              </template>
              <template v-else-if="detail">
                <li>01 · {{ t('affiliate.tips.line1') }}</li>
                <li>02 · {{ t('affiliate.tips.line2', { rate: `${formattedRebateRate}%` }) }}</li>
                <li>03 · {{ t('affiliate.tips.line3') }}</li>
                <li v-if="detail.aff_frozen_quota > 0">04 · {{ t('affiliate.tips.line4') }}</li>
              </template>
            </ul>
          </section>

          <!-- 邀请列表 -->
          <section class="st-card st-card--pad aff__card" :aria-busy="showSkeleton">
            <div class="flex items-center justify-between gap-3">
              <template v-if="showSkeleton">
                <span class="st-skeleton aff__sk aff__sk--h2"></span>
                <span class="st-skeleton aff__sk aff__sk--pill"></span>
              </template>
              <template v-else-if="detail">
                <h2 class="st-display-3">{{ c('aff.inviteesTitle') }}</h2>
                <span class="st-pill st-num">{{ detail.invitees.length }}</span>
              </template>
            </div>

            <div v-if="showSkeleton" class="aff__empty">
              <span class="aff__empty-mark" aria-hidden="true"></span>
              <span class="st-skeleton aff__sk aff__sk--empty-text"></span>
              <span class="st-skeleton aff__sk-btn aff__sk-btn--empty"></span>
            </div>

            <template v-else-if="detail">
            <EmptyState
              v-if="detail.invitees.length === 0"
              size="inline"
              :title="c('aff.inviteesEmpty')"
            >
              <template #icon>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6">
                  <path d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1" stroke-linecap="round" />
                  <circle cx="9.5" cy="8" r="3" />
                  <path d="M18 8v6M21 11h-6" stroke-linecap="round" />
                </svg>
              </template>
              <template #action>
                <button class="st-btn st-btn--primary st-btn--sm" @click="copyInviteLink">{{ c('aff.emptyCta') }}</button>
              </template>
            </EmptyState>

            <ul v-else class="st-list aff__invitees">
              <li v-for="item in detail.invitees" :key="item.user_id" class="st-row aff__invitee">
                <div class="aff__invitee-main">
                  <p class="st-row__title">{{ item.username || item.email || '-' }}</p>
                  <p class="st-row__meta">{{ item.email || '-' }} · {{ formatDateTime(item.created_at) || '-' }}</p>
                </div>
                <span class="aff__rebate st-num">+{{ formatCurrency(item.total_rebate) }}</span>
              </li>
            </ul>
            </template>
          </section>
        </template>
      </div>
    </section>
  </UserShell>
</template>

<script setup lang="ts">
import { useSkeleton } from '@/composables/useSkeleton'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import UserShell from '@/theme/components/shell/UserShell.vue'
import userAPI from '@/api/user'
import type { UserAffiliateDetail } from '@/types'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { useClipboard } from '@/composables/useClipboard'
import { useMiscCopy } from '@/composables/copy/misc'
import { formatCurrency, formatDateTime } from '@/utils/format'
import { extractApiErrorMessage } from '@/utils/apiError'

const { t } = useI18n()
const { c } = useMiscCopy()
const appStore = useAppStore()
const authStore = useAuthStore()
const { copyToClipboard } = useClipboard()

/** 复制成功态：只让按钮自身短暂显示「对号 + 已复制」，容器不参与任何视觉反馈 */
type CopyField = 'code' | 'link'
const copiedField = ref<CopyField | null>(null)
let copiedTimer: ReturnType<typeof setTimeout> | null = null

function flashCopied(field: CopyField): void {
  copiedField.value = field
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => {
    copiedField.value = null
    copiedTimer = null
  }, 1800)
}

const loading = ref(true)
const transferring = ref(false)
const errorMessage = ref('')
const detail = ref<UserAffiliateDetail | null>(null)

/**
 * 只有「首屏、且还没有旧数据」才铺骨架。
 * 刷新（transferQuota 之后的 silent 拉取）保留旧数字，不闪骨架。
 */
const { showSkeleton } = useSkeleton(computed(() => loading.value && !detail.value))

const inviteLink = computed(() => {
  if (!detail.value) return ''
  if (typeof window === 'undefined') return `/register?aff=${encodeURIComponent(detail.value.aff_code)}`
  return `${window.location.origin}/register?aff=${encodeURIComponent(detail.value.aff_code)}`
})

// Rebate rate is a percentage in the range [0, 100]; backend already clamps it.
// We trim trailing zeros (e.g. 20.00 → "20", 12.50 → "12.5") for a cleaner UI.
const formattedRebateRate = computed(() => {
  const v = detail.value?.effective_rebate_rate_percent ?? 0
  const rounded = Math.round(v * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : rounded.toString()
})

function formatCount(value: number): string {
  return value.toLocaleString()
}

async function loadAffiliateDetail(silent = false): Promise<void> {
  if (!silent) {
    loading.value = true
  }
  errorMessage.value = ''
  try {
    detail.value = await userAPI.getAffiliateDetail()
  } catch (error) {
    const message = extractApiErrorMessage(error, t('affiliate.loadFailed'))
    errorMessage.value = message
    appStore.showError(message)
  } finally {
    if (!silent) {
      loading.value = false
    }
  }
}

async function copyCode(): Promise<void> {
  if (!detail.value?.aff_code) return
  const ok = await copyToClipboard(detail.value.aff_code, t('affiliate.codeCopied'), { silent: true })
  if (ok) flashCopied('code')
}

async function copyInviteLink(): Promise<void> {
  if (!inviteLink.value) return
  const ok = await copyToClipboard(inviteLink.value, t('affiliate.linkCopied'), { silent: true })
  if (ok) flashCopied('link')
}

async function transferQuota(): Promise<void> {
  if (!detail.value || detail.value.aff_quota <= 0 || transferring.value) return
  transferring.value = true
  try {
    const resp = await userAPI.transferAffiliateQuota()
    appStore.showSuccess(t('affiliate.transfer.success', { amount: formatCurrency(resp.transferred_quota) }))
    await Promise.all([
      loadAffiliateDetail(true),
      authStore.refreshUser().catch(() => undefined),
    ])
  } catch (error) {
    appStore.showError(extractApiErrorMessage(error, t('affiliate.transferFailed')))
  } finally {
    transferring.value = false
  }
}

onMounted(() => {
  void loadAffiliateDetail()
})

onBeforeUnmount(() => {
  if (copiedTimer) clearTimeout(copiedTimer)
})
</script>

<style scoped>
.aff { padding-top: clamp(8px, 1vw, 12px); }
.aff__hero { max-width: 58ch; margin-bottom: clamp(24px, 3.4vw, 40px); }
.aff__title { margin-top: 14px; }
.aff__lede { margin-top: 14px; }
.aff .st-card { box-shadow: var(--st-shadow-2); }
.aff .st-pill { font-size: 0.75rem; }
.aff .st-btn { min-height: 44px; }

/* ---- 数据面板：一条卡里排四格，数字之间用细线分隔 ---- */
.aff__panel { display: flex; flex-direction: column; margin-bottom: clamp(14px, 1.8vw, 20px); overflow: hidden; }
.aff__stats { display: grid; grid-template-columns: 1fr; }
.aff__stat { display: flex; flex-direction: column; gap: 6px; padding: clamp(18px, 2vw, 24px) clamp(18px, 2.4vw, 28px); min-width: 0; }
.aff__stat + .aff__stat { border-top: 1px solid var(--st-line); }
.aff__stat .st-stat__label { font-size: 0.72rem; letter-spacing: 0.06em; text-transform: uppercase; }
.aff__stat .st-stat__value { font-size: clamp(1.5rem, 2.4vw, 2.05rem); line-height: 1.08; }
.aff__stat--accent { position: relative; }
.aff__stat--accent::before {
  content: "";
  position: absolute;
  inset: 0 auto 0 0;
  width: 2px;
  background: var(--st-brand);
}
.aff__value--accent { color: var(--st-brand-text); }
.aff__hint { font-size: 0.76rem; line-height: 1.6; color: var(--st-ink-3); }
.aff__hint--quiet { color: var(--st-ink-3); }
.aff__hint--warn { color: var(--st-warn); }

.aff__transfer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: clamp(14px, 1.8vw, 18px) clamp(18px, 2.4vw, 28px);
  border-top: 1px solid var(--st-line);
  background: var(--st-bg-soft);
}
.aff__transfer-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.aff__transfer-title { font-size: 0.9rem; font-weight: 600; color: var(--st-ink); }
.aff__transfer-note { font-size: 0.8rem; line-height: 1.6; color: var(--st-ink-3); max-width: 62ch; }
.aff__transfer-btn { flex-shrink: 0; }

/* ---- 卡片通用 ---- */
.aff__card { display: flex; flex-direction: column; gap: clamp(14px, 1.8vw, 20px); margin-bottom: var(--st-console-gap, 16px); }
.aff__card:last-child { margin-bottom: 0; }
.aff__card-head { display: flex; flex-direction: column; gap: 6px; }
.aff__card-head .st-body { font-size: 0.85rem; }

/* ---- 邀请码 / 邀请链接 ---- */
.aff__fields { display: grid; grid-template-columns: 1fr; gap: 14px; }
.aff__field { min-width: 0; }
.aff__valuebox {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 8px 8px 16px;
  border-radius: var(--st-r-md);
  border: 1px solid var(--st-line-2);
  background: var(--st-bg-soft);
  transition: border-color var(--st-t) var(--st-ease), background-color var(--st-t) var(--st-ease);
}
/* 容器本身不响应悬停/聚焦：点击反馈只发生在右侧按钮内部 */
.aff__code {
  flex: 1;
  min-width: 0;
  font-family: var(--st-font-mono);
  font-size: 1.02rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--st-ink);
  overflow-wrap: anywhere;
}
.aff__link {
  flex: 1;
  min-width: 0;
  font-family: var(--st-font-mono);
  font-size: 0.78rem;
  color: var(--st-ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.aff__valuebox .st-btn { flex-shrink: 0; }
.aff__copy {
  justify-content: center;
  min-width: 128px;
}
.aff__copy-ico { flex: none; }
.aff__copy--done,
.aff__copy--done:hover {
  background: var(--st-ok-soft);
  border-color: transparent;
  color: var(--st-ok);
  filter: none;
}

.aff__tips {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--st-line);
}
.aff__tips li {
  padding: 9px 0;
  font-size: 0.82rem;
  line-height: 1.7;
  color: var(--st-ink-3);
  font-variant-numeric: tabular-nums;
}
.aff__tips li + li { border-top: 1px dashed var(--st-line); }

/* ---- 邀请人列表 ---- */

.aff__invitees { margin-top: 2px; }
.aff__invitee { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding-inline: 8px; }
.aff__invitee-main { min-width: 0; }
.aff__invitee-main .st-row__meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aff__rebate { font-size: 0.88rem; font-weight: 600; color: var(--st-brand-text); white-space: nowrap; }

.aff__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 32px 16px;
  text-align: center;
  font-size: 0.86rem;
  color: var(--st-ink-3);
  border: 1px dashed var(--st-line-2);
  border-radius: var(--st-r-md);
}
.aff__empty-mark { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; border: 1px solid var(--st-line); color: var(--st-ink-3); }
.aff__empty-btn { min-height: 44px; min-width: 180px; margin-top: 4px; }

/* ---- 状态 ---- */
.aff__state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding-block: clamp(40px, 7vw, 72px);
  text-align: center;
}
.aff__state-mark {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: var(--st-danger-soft);
  color: var(--st-danger);
}
.aff__state-title { margin: 2px 0 0; }
.aff__state-btn { min-width: 180px; min-height: 44px; }

/* ---- 骨架：尺寸按真实元素量出来（面板 152.47 / 卡片 348.67 / 列表 283.73） ---- */
.aff__sk { display: block; flex: none; border-radius: var(--st-r-xs); }
/* 统计格：标签 18 + 数值 35 + 提示 39，与 .aff__stat 的 6px gap / 24px padding 对齐 */
.aff__sk--label { width: 46%; height: 18px; }
/* 数值骨架跟着真实字号走（clamp 会随视口变化），避免窄屏高出 9px */
.aff__sk--value { width: 62%; height: calc(clamp(1.5rem, 2.4vw, 2.05rem) * 1.08); }
.aff__sk-hint { display: flex; flex-direction: column; gap: 5px; }
.aff__sk--hint { width: 100%; height: 17px; }
.aff__sk--hint:last-child { width: 64%; }
/* 转余额：标题 23 + 说明 20 + 空态提示 20（2px gap） */
/* 骨架态没有文字撑宽，复制列要自己撑开，否则百分比宽度会塌成 0 */
.aff__transfer-copy--sk { flex: 1 1 auto; max-width: 62ch; }
.aff__sk--t-title { width: 132px; height: 23px; }
.aff__sk--t-note { width: 100%; height: 20px; }
.aff__sk--t-note + .aff__sk--t-note { width: 82%; }
.aff__sk-btn { display: block; flex: none; width: 92px; height: 44px; border-radius: 999px; }
.aff__sk-btn--empty { width: 180px; margin-top: 4px; }
/* 卡片标题 / 字段 / 小贴士 */
.aff__sk--h2 { width: 42%; height: 22px; }
.aff__sk--body { width: 68%; height: 22px; }
.aff__sk--field-label { width: 32%; height: 20px; margin-bottom: 7px; }
.aff__sk--code { width: 58%; height: 26px; }
.aff__sk--tip { width: 72%; height: 22px; }
.aff__sk--pill { width: 28px; height: 24px; border-radius: 999px; }
.aff__sk--empty-text { width: 58%; height: 22px; }
/* 骨架里的 valuebox 与真实值框同高（8px 内边距 + 44px 内容 + 1px 边框） */
.aff__valuebox .aff__sk-btn { width: 128px; }

@media (min-width: 720px) {
  .aff__stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .aff__stat:nth-child(3) { border-top: 1px solid var(--st-line); }
  .aff__stat:nth-child(odd) + .aff__stat { border-left: 1px solid var(--st-line); }
  .aff__stat:nth-child(2) { border-top: 0; }
  .aff__fields { grid-template-columns: 1fr 1fr; }
}
@media (min-width: 1080px) {
  .aff__stats { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .aff__stat + .aff__stat { border-top: 0; border-left: 1px solid var(--st-line); }
}
@media (max-width: 640px) {
  .aff__transfer { flex-direction: column; align-items: stretch; }
  .aff__transfer .st-btn { width: 100%; }
  .aff__empty-btn { width: 100%; }

  /* 窄屏：复制按钮换到下一行，避免和长链接互相挤压 */
  .aff__valuebox { flex-wrap: wrap; }
  .aff__code,
  .aff__link { flex: 1 1 100%; white-space: normal; overflow-wrap: anywhere; }
  .aff__valuebox .st-btn,
  .aff__valuebox .aff__sk-btn { width: 100%; }

  .aff__invitee { align-items: flex-start; }
  .aff__invitee-main .st-row__meta { white-space: normal; }

  /* 窄屏文案行数变少：骨架跟着减行，别把卡片撑高 */
  .aff__sk-hint { height: 19px; }
  .aff__sk-hint .aff__sk--hint:last-child { display: none; }
  /* 窄屏空态文案折成两行，骨架同步长高 */
  .aff__sk--empty-text { height: 45px; }
  .aff__tips li:nth-child(2) .aff__sk--tip { height: 44px; }
  .aff__field:nth-child(2) .aff__sk--code { height: 39px; }
}
</style>
