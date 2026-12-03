<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useClipboard } from '@/composables/useClipboard'
import { useAnnouncementStore } from '@/stores/announcements'
import { usageAPI, type UserDashboardStats as UserStatsType } from '@/api/usage'
import type { UsageLog } from '@/types'
import { useUserCoreCopy } from '@/composables/copy/userCore'
import { isChannelMonitorRouteEnabled } from '@/utils/featureFlags'
import { QQ_GROUP_ID, QQ_GROUP_JOIN_URL } from '@/theme/utils/qqGroup'
import Icon from '@/theme/components/icons/Icon.vue'
import UserShell from '@/theme/components/shell/UserShell.vue'
import UserDashboardStats from '@/theme/components/user/dashboard/UserDashboardStats.vue'
import UserDashboardCharts from '@/theme/components/user/dashboard/UserDashboardCharts.vue'
import UserDashboardQuickActions from '@/theme/components/user/dashboard/UserDashboardQuickActions.vue'
import UserDashboardRecentUsage from '@/theme/components/user/dashboard/UserDashboardRecentUsage.vue'
import UserDashboardServiceStatus from '@/theme/components/user/dashboard/UserDashboardServiceStatus.vue'
import { getDashboardDateRange, useDashboardCharts } from '@/theme/components/user/dashboard/useDashboardCharts'
import AnnouncementDetailDialog from '@/theme/components/user/common/AnnouncementDetailDialog.vue'
import { announcementPlainText } from '@/theme/utils/announcementMarkdown'

const authStore = useAuthStore()
const announcementStore = useAnnouncementStore()
const { copied: groupCopied, copyToClipboard } = useClipboard()
const { c } = useUserCoreCopy()
const { t, locale } = useI18n()
const lc = (zh: string, en: string) => (locale.value.startsWith('zh') ? zh : en)
const monitorEnabled = computed(isChannelMonitorRouteEnabled)

function copyGroupId() {
  void copyToClipboard(QQ_GROUP_ID, lc('已复制 QQ 群号', 'QQ group ID copied'))
}

const announcementOpen = shallowRef(false)
const latestAnnouncement = computed(() => announcementStore.announcements[0] ?? null)
const announcementText = computed(() => announcementPlainText(latestAnnouncement.value?.content))

// 公告正文超出横幅宽度时启用跑马灯，横向循环滚动展示完整内容。
const noticeTextEl = shallowRef<HTMLElement | null>(null)
const noticeScrolling = shallowRef(false)
const noticeScrollDuration = shallowRef(20)
let noticeObserver: ResizeObserver | null = null

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function measureNoticeText(): void {
  const el = noticeTextEl.value
  const seg = el?.querySelector<HTMLElement>('.dash__notice-seg')
  if (!el || !seg || prefersReducedMotion()) {
    noticeScrolling.value = false
    return
  }
  noticeScrolling.value = seg.offsetWidth > el.clientWidth + 1
  if (noticeScrolling.value) {
    // 滚完一段约按 48px/s 计速，过短的内容保底 12s，避免闪动过快。
    noticeScrollDuration.value = Math.max(12, Math.ceil((seg.offsetWidth + 48) / 48))
  }
}

watch(announcementText, () => {
  noticeScrolling.value = false
  void nextTick(measureNoticeText)
})

watch(
  noticeTextEl,
  (el, prev) => {
    if (prev) noticeObserver?.unobserve(prev)
    if (!el) return
    if (!noticeObserver && typeof ResizeObserver !== 'undefined') {
      noticeObserver = new ResizeObserver(() => measureNoticeText())
    }
    noticeObserver?.observe(el)
  },
  { flush: 'post' },
)

const stats = shallowRef<UserStatsType | null>(null)
const loadingStats = shallowRef(true)
const recentUsage = shallowRef<UsageLog[]>([])
const loadingUsage = shallowRef(true)
const usageFailed = shallowRef(false)
const { range, granularity, trend, models, loading: loadingCharts, failed: chartsFailed, load: loadCharts } = useDashboardCharts()

/**
 * 用「浏览器本地今天」重算 today_*。
 *
 * /usage/dashboard/stats 的今日字段由后端按站点时区计算，并且不读取浏览器的 timezone 参数；
 * 站点时区与用户不一致时（例如服务器在 UTC、用户在东八区），用户这边已经是新的一天、早上也用了量，
 * 后端那边「今天」却还没开始，卡片就会显示 0（累计值不受影响）。
 * 日期范围接口 /usage/stats 会按请求里的 timezone 统计，因此这里用本地今天再取一次并覆盖 today_*；
 * 取不到时退回后端原值，保证页面照常可用。
 */
async function withLocalTodayStats(base: UserStatsType): Promise<UserStatsType> {
  try {
    const { start_date, end_date } = getDashboardDateRange('today')
    const today = await usageAPI.getStatsByDateRange(start_date, end_date)
    if (!today || typeof today.total_requests !== 'number') return base
    return {
      ...base,
      today_requests: today.total_requests,
      today_input_tokens: today.total_input_tokens ?? 0,
      today_output_tokens: today.total_output_tokens ?? 0,
      today_cache_creation_tokens: today.total_cache_creation_tokens ?? 0,
      today_cache_read_tokens: today.total_cache_read_tokens ?? 0,
      today_tokens: today.total_tokens ?? 0,
      today_cost: today.total_cost ?? 0,
      today_actual_cost: today.total_actual_cost ?? 0,
    }
  } catch {
    return base
  }
}

async function loadStats() {
  loadingStats.value = true
  try {
    await authStore.refreshUser()
    const base = await usageAPI.getDashboardStats()
    stats.value = await withLocalTodayStats(base)
  } catch {
    // 缺少统计数据时由概览位置展示重试入口。
  } finally {
    loadingStats.value = false
  }
}

async function loadRecent() {
  loadingUsage.value = true
  usageFailed.value = false
  try {
    const res = await usageAPI.query({
      ...getDashboardDateRange('last7Days'),
      page: 1,
      page_size: 12,
      sort_by: 'created_at',
      sort_order: 'desc',
    })
    recentUsage.value = res.items ?? []
  } catch {
    usageFailed.value = true
  } finally {
    loadingUsage.value = false
  }
}

onMounted(() => {
  void loadStats()
  void loadRecent()
  void announcementStore.fetchAnnouncements()
  // 字体加载完成后宽度会变，补一次测量避免漏判溢出。
  if (typeof document !== 'undefined' && document.fonts) {
    document.fonts.ready.then(() => measureNoticeText()).catch(() => {})
  }
})

onBeforeUnmount(() => {
  noticeObserver?.disconnect()
  noticeObserver = null
})
</script>

<template>
  <UserShell>
    <section class="st-section dash">
      <div class="st-shell dash__inner">
        <div class="dash__notice-row dash__notice-row--with-group">
          <button
            type="button"
            class="st-card dash__notice"
            :disabled="!latestAnnouncement"
            :aria-haspopup="latestAnnouncement ? 'dialog' : undefined"
            @click="announcementOpen = true"
          >
            <span class="dash__notice-tag">
              <Icon name="bell" size="sm" aria-hidden="true" />
              {{ t('announcements.title') }}
            </span>
            <span class="dash__notice-copy">
              <strong v-if="latestAnnouncement" class="dash__notice-title">{{ latestAnnouncement.title }}</strong>
              <span v-else class="dash__notice-placeholder" role="status">{{ t(announcementStore.loading ? 'common.loading' : 'announcements.empty') }}</span>
              <span v-if="announcementText" ref="noticeTextEl" class="dash__notice-text" :class="{ 'dash__notice-text--scroll': noticeScrolling }">
                <span
                  class="dash__notice-track"
                  :style="noticeScrolling ? { animationDuration: `${noticeScrollDuration}s` } : undefined"
                >
                  <span class="dash__notice-seg">{{ announcementText }}</span>
                  <span v-if="noticeScrolling" class="dash__notice-seg" aria-hidden="true">{{ announcementText }}</span>
                </span>
              </span>
            </span>
            <Icon v-if="latestAnnouncement" class="dash__notice-arrow" name="chevronRight" size="sm" aria-hidden="true" />
          </button>
          <div class="st-card dash__group">
            <a
              class="dash__group-link"
              :href="QQ_GROUP_JOIN_URL"
              target="_blank"
              rel="noopener"
              :title="lc('点击加入 QQ 群', 'Click to join the QQ group')"
              :aria-label="lc('加入北辰官方 QQ 群', 'Join the Beichen official QQ group')"
            >
              <span class="dash__group-label">
                <Icon name="users" size="sm" aria-hidden="true" />
                {{ lc('官方 QQ 群', 'QQ Group') }}
              </span>
              <strong class="dash__group-value">
                <span class="st-num">{{ QQ_GROUP_ID }}</span>
              </strong>
            </a>
            <button
              type="button"
              class="dash__group-copy"
              :aria-label="lc('复制 QQ 群号', 'Copy QQ group ID')"
              @click="copyGroupId"
            >
              <Icon :name="groupCopied ? 'check' : 'copy'" size="sm" aria-hidden="true" />
            </button>
          </div>
        </div>
        <AnnouncementDetailDialog :show="announcementOpen" :item="latestAnnouncement" @close="announcementOpen = false" />

        <div class="dash__overview">
          <article v-if="loadingStats && !stats" class="st-card st-card--pad dash__loading" aria-busy="true" :aria-label="t('common.loading')">
            <div v-for="i in 6" :key="i" class="dash__loading-cell" aria-hidden="true">
              <span class="st-skeleton dash__loading-label"></span>
              <span class="st-skeleton dash__loading-number"></span>
            </div>
          </article>
          <UserDashboardStats v-else-if="stats" :stats="stats" :balance="authStore.user?.balance ?? 0" :is-simple="authStore.isSimpleMode" />
          <article v-else class="st-card st-card--pad dash__error" role="status">
            <h2 class="st-display-3">{{ c('usercore.errorTitle') }}</h2>
            <p class="st-body">{{ c('usercore.errorBody') }}</p>
            <button type="button" class="st-btn st-btn--quiet st-btn--sm" @click="loadStats">{{ c('usercore.retry') }}</button>
          </article>
          <UserDashboardQuickActions />
        </div>

        <UserDashboardCharts
          v-model:range="range"
          v-model:granularity="granularity"
          :loading="loadingCharts"
          :failed="chartsFailed"
          :trend="trend"
          :models="models"
          @refresh="loadCharts"
        />

        <div class="dash__bottom" :class="{ 'dash__bottom--with-status': monitorEnabled }">
          <UserDashboardRecentUsage :data="recentUsage" :loading="loadingUsage" :failed="usageFailed" @retry="loadRecent" />
          <UserDashboardServiceStatus v-if="monitorEnabled" />
        </div>
      </div>
    </section>
  </UserShell>
</template>

<style scoped>
.dash { padding-top: clamp(10px, 1vw, 16px); }
.dash__inner { display: flex; flex-direction: column; gap: var(--st-console-gap, 16px); container-type: inline-size; }
.dash__overview, .dash__bottom { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--st-console-gap, 16px); }
.dash__notice-row { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--st-console-gap, 16px); }
.dash__notice {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 48px;
  padding: 9px 12px;
  border-radius: var(--st-r-md);
  font: inherit;
  text-align: start;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.dash__notice:disabled { cursor: default; }
.dash__notice:not(:disabled):hover,
.dash__group:hover { background: var(--st-bg-soft); border-color: var(--st-brand-line); }
.dash__notice:focus-visible,
.dash__group-link:focus-visible,
.dash__group-copy:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.dash__group {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
  min-height: 48px;
  padding: 9px 8px 9px 10px;
  border-radius: var(--st-r-md);
  color: var(--st-ink-2);
  font-size: 0.8rem;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.dash__group-link {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}
.dash__group-label { display: flex; align-items: center; gap: 6px; flex: none; }
.dash__group-label svg { color: var(--st-brand-text); }
.dash__group-value {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--st-ink);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dash__group-copy {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 30px;
  height: 30px;
  padding: 0;
  border: none;
  border-radius: var(--st-r-xs);
  background: transparent;
  color: var(--st-brand-text);
  cursor: pointer;
}
.dash__group-copy:hover { background: var(--st-brand-soft); }
.dash__notice-placeholder { color: var(--st-ink-2); font-size: 0.8rem; }
.dash__notice-tag {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border-radius: var(--st-r-xs);
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
  font-size: 0.76rem;
  font-weight: 600;
  white-space: nowrap;
}
.dash__notice-copy { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
.dash__notice-title, .dash__notice-text, .dash__notice-placeholder { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dash__notice-title { flex: none; max-width: 60%; color: var(--st-ink); font-size: 0.86rem; }
.dash__notice-text, .dash__notice-arrow { color: var(--st-ink-2); }
.dash__notice-text { font-size: 0.78rem; }
.dash__notice-track { display: inline; white-space: nowrap; }
.dash__notice-text--scroll { text-overflow: clip; }
.dash__notice-text--scroll .dash__notice-track {
  display: inline-flex;
  animation: dash-notice-scroll 20s linear infinite;
  will-change: transform;
}
.dash__notice-text--scroll .dash__notice-seg { flex: none; padding-inline-end: 48px; }
.dash__notice:not(:disabled):hover .dash__notice-text--scroll .dash__notice-track { animation-play-state: paused; }
.dash__notice-text--scroll {
  mask-image: linear-gradient(to right, transparent, #000 14px, #000 calc(100% - 14px), transparent);
  -webkit-mask-image: linear-gradient(to right, transparent, #000 14px, #000 calc(100% - 14px), transparent);
}
@keyframes dash-notice-scroll {
  from { transform: translateX(0); }
  to { transform: translateX(-50%); }
}
.dash__loading {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 20px;
}
.dash__loading-cell { display: grid; align-content: center; gap: 10px; min-height: 58px; }
.dash__loading-label, .dash__loading-number { display: block; border-radius: 6px; }
.dash__loading-label { width: 50%; height: 12px; }
.dash__loading-number { width: 70%; height: 24px; }
.dash__error { display: grid; align-content: center; justify-items: start; gap: 10px; }

@container (min-width: 860px) {
  .dash__overview { grid-template-columns: minmax(0, 2.25fr) minmax(245px, 1fr); }
  .dash__loading { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@container (min-width: 680px) {
  .dash__notice-row--with-group { grid-template-columns: minmax(0, 1fr) auto; }
}
@container (min-width: 740px) {
  .dash__bottom--with-status { grid-template-columns: minmax(0, 1.7fr) minmax(260px, 1fr); }
}
@container (max-width: 540px) {
  .dash__notice { gap: 8px; }
  .dash__notice-title { max-width: 100%; }
  .dash__notice-text { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .dash__notice { transition: none; }
  .dash__notice-text--scroll .dash__notice-track { animation: none; }
}
</style>
