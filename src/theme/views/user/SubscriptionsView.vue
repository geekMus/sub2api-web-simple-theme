<template>
  <UserShell>
    <section class="st-section plans-sec">
      <div class="st-shell">
        <header class="plans-head">
          <p class="st-eyebrow st-reveal">{{ c('plans.eyebrow') }}</p>
          <h1 class="st-display-2 st-reveal" style="--i: 1">{{ c('plans.title') }}</h1>
          <p class="st-lede st-reveal" style="--i: 2">{{ c('plans.lede') }}</p>
        </header>

        <div v-if="loadError" class="st-card st-card--pad error-state">
          <span class="error-state__mark"><Icon name="exclamationCircle" size="lg" /></span>
          <div class="error-state__copy">
            <h2 class="st-display-3">{{ c('plans.errorTitle') }}</h2>
            <p class="st-body">{{ c('plans.errorBody') }}</p>
          </div>
          <button type="button" class="st-btn st-btn--primary st-btn--sm" @click="loadSubscriptions">{{ c('plans.retry') }}</button>
        </div>

        <div v-else-if="!loading && subscriptions.length === 0" class="st-card st-card--pad st-card--halo empty st-reveal" style="--i: 2">
          <span class="empty__art" aria-hidden="true">
            <span class="empty__ring empty__ring--outer"></span>
            <span class="empty__ring empty__ring--inner"></span>
            <Icon name="creditCard" size="xl" class="empty__icon" />
          </span>
          <p class="st-eyebrow">{{ c('plans.eyebrow') }}</p>
          <h2 class="st-display-3">{{ c('plans.emptyTitle') }}</h2>
          <p class="st-body">{{ c('plans.emptyBody') }}</p>
          <RouterLink to="/purchase?tab=subscription" class="st-btn st-btn--primary st-btn--lg">{{ c('plans.emptyCta') }}</RouterLink>
        </div>

        <!-- 订阅列表：骨架与真实卡片共用同一个 .subs 容器，数据到达后原地替换，避免整块跳动 -->
        <div v-else class="subs" :aria-busy="showSubsSkeleton">
          <!-- 骨架：与真实 .sub 卡逐块同构（标签行 / 名称 / 描述 / 费率 / 到期行 + 三条额度行 + 进度条 / 底部按钮），
               各块尺寸按真实元素量出来，加载前后卡片高度一致 -->
          <template v-if="showSubsSkeleton">
          <article v-for="i in 2" :key="'sub-sk-' + i" class="st-card st-card--pad sub sub--skeleton" aria-hidden="true">
            <header class="sub__head">
              <div class="sub__id">
                <div class="sub__tags">
                  <span class="st-skeleton sub-sk__pill"></span>
                  <span class="st-skeleton sub-sk__pill sub-sk__pill--sm"></span>
                </div>
                <span class="st-skeleton sub-sk__name"></span>
                <span class="st-skeleton sub-sk__desc"></span>
              </div>
              <div class="sub__rate">
                <span class="st-skeleton sub-sk__rate-label"></span>
                <span class="st-skeleton sub-sk__rate-value"></span>
              </div>
            </header>
            <div class="sub__benefits">
              <p class="sub__section"><span class="st-skeleton sub-sk__eyebrow"></span></p>
              <div class="st-list sub__rows">
                <div class="st-row sub__row">
                  <span class="st-skeleton sub-sk__row-label"></span>
                  <span class="st-skeleton sub-sk__row-value"></span>
                </div>
                <div v-for="r in 3" :key="r" class="st-row sub__quota sub-sk__quota">
                  <span class="sub__quota-head">
                    <span class="st-skeleton sub-sk__row-label"></span>
                    <span class="st-skeleton sub-sk__row-meta"></span>
                  </span>
                  <span class="bar"><span class="sub-sk__bar"></span></span>
                </div>
              </div>
            </div>
            <footer class="sub__foot">
              <span class="st-skeleton sub-sk__cta"></span>
            </footer>
          </article>
          </template>

          <template v-else>
            <article
              v-for="(subscription, index) in subscriptions"
              :key="subscription.id"
              class="st-card st-card--lift sub"
              :class="{ 'st-card--halo': subscription.status === 'active', 'sub--featured': index === 0 && subscription.status === 'active' }"
            >
              <header class="sub__head">
                <div class="sub__id">
                  <div class="sub__tags">
                    <span class="st-pill">{{ platformLabel(subscription.group?.platform || '') }}</span>
                    <span
                      class="st-pill st-pill--dot"
                      :class="subscription.status === 'active' ? 'st-pill--accent' : 'sub__tag--muted'"
                    >{{ t('userSubscriptions.status.' + subscription.status) }}</span>
                    <span v-if="index === 0 && subscription.status === 'active'" class="st-pill st-pill--accent">{{ c('plans.featured') }}</span>
                  </div>
                  <h2 class="st-display-2 sub__name">
                    {{ subscription.group?.name || 'Group #' + subscription.group_id }}
                  </h2>
                  <p v-if="subscription.group?.description" class="sub__desc">{{ subscription.group.description }}</p>
                </div>
                <div class="sub__rate">
                  <span class="sub__rate-label">{{ c('plans.rate') }}</span>
                  <span class="sub__rate-value st-num">×{{ subscription.group?.rate_multiplier ?? 1 }}</span>
                  <span v-if="subscriptionHasPeakRate(subscription)" class="sub__peak">{{ subscriptionPeakRateLabel(subscription) }}</span>
                </div>
              </header>

              <div class="sub__benefits">
                <p class="sub__section"><span class="st-eyebrow">{{ c('plans.benefits') }}</span></p>
                <div class="st-list sub__rows">
                <div class="st-row sub__row">
                  <span class="st-row__title">{{ c('plans.expires') }}</span>
                  <span :class="['sub__val', getExpirationTone(subscription.expires_at)]">
                    {{ subscription.expires_at ? formatExpirationDate(subscription.expires_at) : t('userSubscriptions.noExpiration') }}
                  </span>
                </div>

                <div v-if="subscription.group?.daily_limit_usd" class="st-row sub__quota">
                  <span class="sub__quota-head">
                    <span class="st-row__title">{{ t('userSubscriptions.daily') }}</span>
                    <span class="st-row__meta">
                      ${{ (subscription.daily_usage_usd || 0).toFixed(2) }} / ${{ subscription.group.daily_limit_usd.toFixed(2) }}
                      <template v-if="subscription.daily_window_start"> · {{ formatDailyUsageWindow(subscription) }}</template>
                    </span>
                  </span>
                  <span class="bar">
                    <span
                      class="bar__fill"
                      :class="'bar--' + getProgressTone(subscription.daily_usage_usd, subscription.group.daily_limit_usd)"
                      :style="{ width: getProgressWidth(subscription.daily_usage_usd, subscription.group.daily_limit_usd) }"
                    ></span>
                  </span>
                </div>

                <div v-if="subscription.group?.weekly_limit_usd" class="st-row sub__quota">
                  <span class="sub__quota-head">
                    <span class="st-row__title">{{ t('userSubscriptions.weekly') }}</span>
                    <span class="st-row__meta">
                      ${{ (subscription.weekly_usage_usd || 0).toFixed(2) }} / ${{ subscription.group.weekly_limit_usd.toFixed(2) }}
                      <template v-if="subscription.weekly_window_start"> · {{ t('userSubscriptions.resetIn', { time: formatResetTime(subscription.weekly_window_start, 168) }) }}</template>
                    </span>
                  </span>
                  <span class="bar">
                    <span
                      class="bar__fill"
                      :class="'bar--' + getProgressTone(subscription.weekly_usage_usd, subscription.group.weekly_limit_usd)"
                      :style="{ width: getProgressWidth(subscription.weekly_usage_usd, subscription.group.weekly_limit_usd) }"
                    ></span>
                  </span>
                </div>

                <div v-if="subscription.group?.monthly_limit_usd" class="st-row sub__quota">
                  <span class="sub__quota-head">
                    <span class="st-row__title">{{ t('userSubscriptions.monthly') }}</span>
                    <span class="st-row__meta">
                      ${{ (subscription.monthly_usage_usd || 0).toFixed(2) }} / ${{ subscription.group.monthly_limit_usd.toFixed(2) }}
                      <template v-if="subscription.monthly_window_start"> · {{ t('userSubscriptions.resetIn', { time: formatResetTime(subscription.monthly_window_start, 720) }) }}</template>
                    </span>
                  </span>
                  <span class="bar">
                    <span
                      class="bar__fill"
                      :class="'bar--' + getProgressTone(subscription.monthly_usage_usd, subscription.group.monthly_limit_usd)"
                      :style="{ width: getProgressWidth(subscription.monthly_usage_usd, subscription.group.monthly_limit_usd) }"
                    ></span>
                  </span>
                </div>

                <div
                  v-if="!subscription.group?.daily_limit_usd && !subscription.group?.weekly_limit_usd && !subscription.group?.monthly_limit_usd"
                  class="sub__unlimited"
                >
                  <span class="sub__unlimited-mark">∞</span>
                  <span>
                    <span class="sub__unlimited-title">{{ t('userSubscriptions.unlimited') }}</span>
                    <span class="sub__unlimited-body">{{ c('plans.unlimitedHint') }}</span>
                  </span>
                </div>
                </div>
              </div>

              <footer v-if="subscription.status === 'active'" class="sub__foot">
                <button
                  class="st-btn st-btn--primary st-btn--lg sub__cta"
                  @click="router.push({ path: '/purchase', query: { tab: 'subscription', group: String(subscription.group_id) } })"
                >
                  <span>{{ c('plans.renew') }}</span>
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                    <path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </button>
              </footer>
            </article>
          </template>
        </div>
      </div>
    </section>
  </UserShell>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useAppStore } from '@/stores/app'
import subscriptionsAPI from '@/api/subscriptions'
import type { UserSubscription } from '@/types'
import Icon from '@/theme/components/icons/Icon.vue'
import UserShell from '@/theme/components/shell/UserShell.vue'
import { useBillingCopy } from '@/composables/copy/billing'
import { formatDateTimeToMinute } from '@/utils/format'
import { hasPeakRate, formatPeakRateWindow, serverTimezoneLabel } from '@/utils/peak-rate'
import { platformLabel } from '@/utils/platformColors'
import {
  getExpirationDateRelation,
  getRemainingDurationParts,
  isOneTimeDailyQuota,
  type RemainingDurationParts
} from '@/utils/subscriptionQuota'

const { t } = useI18n()
const { c } = useBillingCopy()
const router = useRouter()
const appStore = useAppStore()

const subscriptions = ref<UserSubscription[]>([])
const loading = ref(true)
const loadError = ref(false)

/** 只有首次加载（还没有任何订阅）才显示骨架；刷新时沿用旧卡片，不闪骨架 */
const showSubsSkeleton = computed(() => loading.value && subscriptions.value.length === 0)

function subscriptionHasPeakRate(subscription: UserSubscription): boolean {
  return hasPeakRate(subscription.group)
}

function subscriptionPeakRateLabel(subscription: UserSubscription): string {
  return formatPeakRateWindow(subscription.group, serverTimezoneLabel(appStore.cachedPublicSettings?.server_utc_offset))
}

async function loadSubscriptions() {
  try {
    loading.value = true
    loadError.value = false
    subscriptions.value = await subscriptionsAPI.getMySubscriptions()
  } catch (error) {
    console.error('Failed to load subscriptions:', error)
    loadError.value = true
    appStore.showError(t('userSubscriptions.failedToLoad'))
  } finally {
    loading.value = false
  }
}

function getExpirationTone(expiresAt: string | null | undefined): string {
  if (!expiresAt) return 'tone-muted'
  const diff = new Date(expiresAt).getTime() - Date.now()
  const days = Math.ceil(diff / 86400000)
  if (diff <= 0) return 'tone-danger'
  if (days <= 3) return 'tone-danger'
  if (days <= 7) return 'tone-warn'
  return 'tone-ok'
}

function getProgressTone(used: number | undefined, limit: number | null | undefined): string {
  if (!limit || limit === 0) return 'muted'
  const percentage = ((used || 0) / limit) * 100
  if (percentage >= 90) return 'danger'
  if (percentage >= 70) return 'warn'
  return 'ok'
}

function getProgressWidth(used: number | undefined, limit: number | null | undefined): string {
  if (!limit || limit === 0) return '0%'
  const percentage = Math.min(((used || 0) / limit) * 100, 100)
  return `${percentage}%`
}

function formatExpirationDate(expiresAt: string): string {
  const now = new Date()
  const expires = new Date(expiresAt)
  const diff = expires.getTime() - now.getTime()
  const days = Math.ceil(diff / (1000 * 60 * 60 * 24))
  const relation = getExpirationDateRelation(expires, now)

  if (relation === null) return ''

  if (relation === 'expired') {
    return t('userSubscriptions.status.expired')
  }

  const dateStr = formatDateTimeToMinute(expires)

  if (relation === 'today') {
    return `${dateStr} (${t('common.today')})`
  }
  if (relation === 'tomorrow') {
    return `${dateStr} (${t('common.tomorrow')})`
  }

  return t('userSubscriptions.daysRemaining', { days }) + ` (${dateStr})`
}

function formatDurationParts(parts: RemainingDurationParts): string {
  if (parts.days > 0) {
    return `${parts.days}d ${parts.hours}h`
  }

  if (parts.hours > 0) {
    return `${parts.hours}h ${parts.minutes}m`
  }

  return `${parts.minutes}m`
}

function formatDailyUsageWindow(subscription: UserSubscription): string {
  if (isOneTimeDailyQuota(subscription) && subscription.expires_at) {
    const parts = getRemainingDurationParts(subscription.expires_at)
    if (!parts) return t('userSubscriptions.windowNotActive')
    return t('userSubscriptions.quotaEndsIn', { time: formatDurationParts(parts) })
  }

  return t('userSubscriptions.resetIn', {
    time: formatResetTime(subscription.daily_window_start, 24)
  })
}

function formatResetTime(windowStart: string | null, windowHours: number): string {
  if (!windowStart) return t('userSubscriptions.windowNotActive')

  const start = new Date(windowStart)
  const end = new Date(start.getTime() + windowHours * 60 * 60 * 1000)
  const parts = getRemainingDurationParts(end)

  return parts ? formatDurationParts(parts) : t('userSubscriptions.windowNotActive')
}

onMounted(() => {
  loadSubscriptions()
})
</script>

<style scoped>
.plans-sec { padding-top: clamp(8px, 1vw, 12px); }
.plans-head { max-width: 62ch; margin-bottom: clamp(14px, 1.8vw, 22px); }
@media (max-width: 719px) and (max-height: 740px) {
  .plans-head .st-lede { display: none; }
  .plans-head { margin-bottom: 10px; }
  .plans-head .st-display-2 { margin-top: 0; font-size: 1.5rem; }
  .plans-empty, .plans-card { padding: 18px; }
}
.plans-head .st-display-2 { margin-top: 0; }
.plans-head .st-lede { margin-top: 14px; }

.subs { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--st-console-gap, 16px); }
.sk-card { height: 320px; border-radius: var(--st-r-lg); }

.sub { display: flex; flex-direction: column; gap: 18px; min-width: 0; }
.sub__head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 18px; }
.sub__id { display: flex; flex: 1 1 220px; flex-direction: column; gap: 8px; min-width: 0; }
.sub__name { margin: 0; overflow-wrap: anywhere; }
.sub__tags { display: flex; flex-wrap: wrap; gap: 6px; }
.sub__tag--muted { color: var(--st-ink-3); }
.sub__desc { font-size: 0.84rem; color: var(--st-ink-3); line-height: 1.6; }
.sub__rate { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex-shrink: 0; }
.sub__rate-value { font-size: clamp(2rem, 3vw, 2.6rem); color: var(--st-brand-text); }
.sub__peak { font-size: 0.74rem; color: var(--st-ink-2); text-align: right; }

.sub__rows { border-top: 1px solid var(--st-line); }
.sub__row { grid-template-columns: minmax(0, 1fr) auto; padding: 12px 2px; }
.sub__val { font-size: 0.88rem; text-align: right; color: var(--st-ink); }
.sub__val.tone-danger { color: var(--st-danger); }
.sub__val.tone-warn { color: var(--st-warn); }
.sub__val.tone-ok { color: var(--st-ok); }
.sub__val.tone-muted { color: var(--st-ink-3); }

.sub__quota { display: flex; flex-direction: column; gap: 8px; align-items: stretch; padding: 12px 2px; }
.sub__quota-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; }
.sub__quota-head .st-row__meta { min-width: 0; text-align: right; }
.bar { display: block; height: 6px; border-radius: 999px; background: var(--st-bg-soft); overflow: hidden; }
.bar__fill { display: block; height: 100%; border-radius: 999px; background: var(--st-chart-1); transition: width var(--st-t) var(--st-ease); }
.bar--ok { background: var(--st-chart-1); }
.bar--warn { background: var(--st-warn); }
.bar--danger { background: var(--st-danger); }
.bar--muted { background: var(--st-ink-3); }

.sub__unlimited { display: flex; align-items: flex-start; gap: 14px; padding: 16px 2px 4px; }
.sub__unlimited-mark { font-family: var(--st-font-display); font-size: 2rem; line-height: 1; color: var(--st-brand-text); }
.sub__unlimited-title { display: block; font-size: 0.92rem; font-weight: 600; color: var(--st-ink); }
.sub__unlimited-body { display: block; font-size: 0.8rem; color: var(--st-ink-3); line-height: 1.6; }

.sub__foot { display: flex; padding-top: 4px; }
.sub__cta { width: 100%; }

.empty { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; padding-block: clamp(48px, 6vw, 76px); }
.empty__mark { display: grid; place-items: center; width: 58px; height: 58px; border-radius: 50%; background: var(--st-brand-soft); color: var(--st-brand-text); }
.empty .st-body { max-width: 44ch; }
.empty .st-btn { margin-top: 8px; }

@media (max-width: 639px) {
  .sub__head { flex-direction: row; align-items: flex-start; gap: 12px; }
  .sub__id { flex: 1 1 0; }
  .sub__rate { flex: 0 0 auto; align-items: flex-end; }
  .sub__rate-value { font-size: 1.9rem; }
  .sub__peak { text-align: right; }
  .sub__row { grid-template-columns: minmax(0, 1fr); row-gap: 2px; }
  .sub__val { text-align: left; }
  .sub__quota-head { flex-direction: column; align-items: flex-start; }
  .sub__quota-head .st-row__meta { text-align: left; }
}
@media (min-width: 900px) {
  .subs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>

<style scoped>
.plans-sec { padding-top: clamp(14px, 2vw, 24px); }
.plans-head { display: flex; flex-direction: column; gap: 10px; max-width: 64ch; margin-bottom: clamp(28px, 4vw, 56px); }
.plans-head .st-display-2 { margin-top: 2px; }
.plans-head .st-lede { margin-top: 2px; }
.subs { gap: 18px; }
/* 订阅卡骨架：复用真实 .sub 卡的结构与内边距，只把文字换成灰条。
   尺寸量自真实卡（1500px 视口）：pill 24、名称 32、描述 22、费率值 34、
   到期行 46、额度行 64、进度条 6、CTA 44 —— 卡片总高与真实卡一致。 */
.sub--skeleton { pointer-events: none; box-shadow: var(--st-shadow-1), var(--st-edge); }
/* 额度行：真实 .sub__quota 是 63.8px（标题行 24 + 间距 8 + 进度条 6 + 上下内边距各 12.9） */
.sub--skeleton .sub-sk__quota {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: stretch;
  justify-content: center;
  min-height: 63.8px;
  padding: 11.9px 0;
}
.sub-sk__quota .sub__quota-head { min-height: 24px; align-items: center; }
/* 到期行：真实 .sub__row 是 46px（内容 22 + 上下内边距 12） */
.sub--skeleton .sub__row { min-height: 46px; align-items: center; }
.sub-sk__pill { display: block; width: 72px; height: 24px; border-radius: 999px; }
.sub-sk__pill--sm { width: 54px; }
.sub-sk__name { display: block; width: 46%; height: 32px; border-radius: var(--st-r-sm); }
.sub-sk__desc { display: block; width: 68%; height: 22px; border-radius: 999px; }
.sub-sk__rate-label { display: block; width: 34px; height: 18.5px; border-radius: 999px; }
.sub-sk__rate-value { display: block; width: 76px; height: 34px; margin-top: 1px; border-radius: var(--st-r-sm); }
.sub-sk__eyebrow { display: block; width: 52px; height: 22.5px; border-radius: 999px; }
/* 到期行：与真实 .sub__row 同高（22px 内容 + 12px 上下内边距） */
.sub-sk__row-label { display: block; width: 64px; height: 14px; border-radius: 999px; }
.sub-sk__row-value { display: block; justify-self: end; width: 148px; height: 14px; border-radius: 999px; }
.sub-sk__row-meta { display: block; width: 118px; height: 12px; border-radius: 999px; }
.sub-sk__bar { display: block; width: 38%; height: 100%; border-radius: 999px; background: var(--st-bg-sink); }
.sub-sk__cta { display: block; width: 100%; height: 44px; border-radius: 999px; }
.sub { gap: 20px; padding: clamp(22px, 2.4vw, 34px); }
.sub--featured { background: linear-gradient(158deg, var(--st-brand-soft), transparent 55%), var(--st-bg); box-shadow: var(--st-shadow-2); }
.sub__head { gap: 16px 24px; }
.sub__id { flex: 1 1 260px; gap: 9px; }
.sub__name { margin: 0; overflow-wrap: anywhere; }
.sub__desc { font-size: 0.86rem; line-height: 1.6; color: var(--st-ink-3); }
.sub__rate { align-items: flex-end; gap: 1px; }
.sub__rate-label { font-size: 0.75rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--st-ink-3); }
/* 套餐费率：与全站展示型数字同一层级（正文的 ~2.2 倍），不再单独用 4rem 巨字号 */
.sub__rate-value { font-family: var(--st-font-display); font-size: clamp(1.6rem, 2.2vw, 2rem); line-height: 1.05; font-weight: 600; letter-spacing: -0.035em; color: var(--st-brand-text); }
.sub__peak { max-width: 22ch; text-align: right; font-size: 0.75rem; }
.sub__benefits { padding-top: 18px; border-top: 1px solid var(--st-line); }
.sub__section { margin: 0 0 4px; }
.sub__row { padding: 12px 0; }
.sub__quota { padding: 13px 0; }
.sub__unlimited-mark { font-size: 1.8rem; line-height: 1; }
.sub__unlimited-title { font-size: 0.94rem; }
.sub__unlimited-body { font-size: 0.82rem; }
.sub__foot { margin-top: auto; }
.sub__cta { justify-content: space-between; }
.empty { width: 100%; max-width: 720px; margin-inline: auto; padding: clamp(36px, 5vw, 64px) clamp(24px, 4vw, 48px); }
.empty__art { position: relative; display: grid; place-items: center; width: 132px; height: 108px; margin-bottom: 4px; }
.empty__ring { position: absolute; border-radius: 50%; border: 1px solid var(--st-line); }
.empty__ring--outer { width: 108px; height: 108px; }
.empty__ring--inner { width: 68px; height: 68px; border-color: var(--st-brand-line); background: var(--st-brand-soft); }
.empty__icon { position: relative; color: var(--st-brand-text); }
.empty .st-btn { margin-top: 10px; }
.error-state { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; width: 100%; max-width: 720px; }
.error-state__mark { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 50%; background: var(--st-danger-soft); color: var(--st-danger); }
.error-state__copy { display: flex; flex-direction: column; gap: 4px; }
.error-state .st-btn { margin-top: 4px; }
@media (max-width: 639px) {
  .sub { padding: 20px; gap: 16px; }
  .sub__rate-value { font-size: 2.5rem; }
  .sub__peak { max-width: 14ch; }
  .st-btn { min-height: 44px; }
}
@media (min-width: 900px) {
  .sub--featured:only-child { grid-column: 1 / -1; max-width: 760px; margin-inline: auto; width: 100%; }
}
</style>

<style scoped>
.st-pill { font-size: 0.75rem; }
</style>
