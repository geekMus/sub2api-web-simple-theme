<template>
  <UserShell>
    <section class="st-section dash">
      <div class="st-shell dash__inner">
        <!-- 加载态：按真实结构铺骨架（统计区 + 底部双栏），避免加载完成时整页重排 -->
        <div v-if="loading && !stats" class="dash__skeleton" aria-busy="true" aria-live="polite">
          <div class="dash__sk-stats">
            <article v-for="i in 4" :key="i" class="st-card st-card--pad dash__sk-stat">
              <span class="st-skeleton dash__sk dash__sk--label"></span>
              <span class="st-skeleton dash__sk dash__sk--value"></span>
              <span class="st-skeleton dash__sk dash__sk--hint"></span>
            </article>
          </div>
          <!-- 关键指标条：真实内容里统计卡下方还有这一条 -->
          <article class="st-card st-card--pad dash__sk-metrics">
            <span class="st-skeleton dash__sk dash__sk--title"></span>
            <div class="dash__sk-metric-row">
              <div v-for="i in 4" :key="i" class="dash__sk-metric">
                <span class="st-skeleton dash__sk dash__sk--metric-icon"></span>
                <div class="dash__sk-metric-copy">
                  <span class="st-skeleton dash__sk dash__sk--metric-label"></span>
                  <span class="st-skeleton dash__sk dash__sk--metric-value"></span>
                </div>
              </div>
            </div>
          </article>
          <div class="dash__bottom">
            <article class="st-card st-card--pad dash__sk-panel">
              <span class="st-skeleton dash__sk dash__sk--title"></span>
              <span class="st-skeleton dash__sk dash__sk--panel-body"></span>
            </article>
            <article class="st-card st-card--pad dash__sk-panel">
              <span class="st-skeleton dash__sk dash__sk--title"></span>
              <span v-for="i in 4" :key="i" class="st-skeleton dash__sk dash__sk--row"></span>
            </article>
          </div>
        </div>
        <!-- 加载失败 -->
        <div v-else-if="error && !stats" class="st-card st-card--pad dash__error">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.5" class="dash__error-icon">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7.5v5M12 16.2h.01" stroke-linecap="round" />
          </svg>
          <h2 class="st-display-3">{{ c('usercore.errorTitle') }}</h2>
          <p class="st-body">{{ c('usercore.errorBody') }}</p>
          <button type="button" class="st-btn st-btn--primary st-btn--sm" @click="refreshAll">{{ c('usercore.retry') }}</button>
        </div>

        <template v-else-if="stats">
          <!-- 最新公告放第一块：进页面先看到站点在说什么，完整列表在顶栏铃铛里 -->
          <article
            v-if="latestAnnouncement"
            class="st-card st-card--pad dash__ann st-reveal"
            style="--i: 1"
            role="button"
            tabindex="0"
            @click="announcementOpen = true"
            @keydown.enter.prevent="announcementOpen = true"
            @keydown.space.prevent="announcementOpen = true"
          >
            <header class="dash__ann-head">
              <span class="dash__ann-dot" aria-hidden="true"></span>
              <span class="dash__ann-label">{{ t('announcements.title') }}</span>
              <span class="dash__ann-date st-num">{{ announcementDate }}</span>
              <span class="dash__ann-more">
                {{ t('announcements.detail') }}
                <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                  <path d="M6 3.5l5 4.5-5 4.5" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
            </header>
            <h3 class="dash__ann-title">{{ latestAnnouncement.title }}</h3>
            <p class="dash__ann-body">{{ announcementExcerpt }}</p>
          </article>

          <AnnouncementDetailDialog
            :show="announcementOpen"
            :item="latestAnnouncement"
            @close="announcementOpen = false"
          />

          <UserDashboardStats
            class="st-reveal"
            style="--i: 2"
            :stats="stats"
            :balance="user?.balance || 0"
            :is-simple="authStore.isSimpleMode"
          />

          <div class="dash__bottom st-reveal" style="--i: 3">
            <UserDashboardRecentUsage :data="recentUsage" :loading="loadingUsage" />
            <UserDashboardQuickActions />
          </div>
        </template>
      </div>
    </section>
  </UserShell>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { usageAPI, type UserDashboardStats as UserStatsType } from '@/api/usage'
import UserShell from '@/theme/components/shell/UserShell.vue'
import UserDashboardStats from '@/theme/components/user/dashboard/UserDashboardStats.vue'
import UserDashboardRecentUsage from '@/theme/components/user/dashboard/UserDashboardRecentUsage.vue'
import UserDashboardQuickActions from '@/theme/components/user/dashboard/UserDashboardQuickActions.vue'
import { useAnnouncementStore } from '@/stores/announcements'
import AnnouncementDetailDialog from '@/theme/components/user/common/AnnouncementDetailDialog.vue'
import type { UsageLog } from '@/types'
import { useI18n } from 'vue-i18n'
import { useUserCoreCopy } from '@/composables/copy/userCore'

const authStore = useAuthStore()
const announcementStore = useAnnouncementStore()
const { c } = useUserCoreCopy()
const { t } = useI18n()
const user = computed(() => authStore.user)

/* ---- 最新公告：仪表盘只放一条摘要，点击看全文 ---- */
const announcementOpen = ref(false)
const latestAnnouncement = computed(() => announcementStore.announcements[0] ?? null)
const announcementDate = computed(() => {
  const value = latestAnnouncement.value?.created_at
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(undefined, { month: '2-digit', day: '2-digit' })
})
const announcementExcerpt = computed(() => {
  const text = String(latestAnnouncement.value?.content || '').replace(/\s+/g, ' ').trim()
  return text.length > 160 ? text.slice(0, 160) + '…' : text
})

const stats = ref<UserStatsType | null>(null)
const loading = ref(false)
const loadingUsage = ref(false)
const error = ref(false)
const recentUsage = ref<UsageLog[]>([])

const loadStats = async () => {
  loading.value = true
  error.value = false
  try {
    await authStore.refreshUser()
    stats.value = await usageAPI.getDashboardStats()
  } catch (e) {
    console.error(e)
    error.value = true
  } finally {
    loading.value = false
  }
}

const loadRecent = async () => {
  loadingUsage.value = true
  try {
    const res = await usageAPI.list(1, 12)
    recentUsage.value = res.items ?? []
  } catch (e) {
    console.error(e)
  } finally {
    loadingUsage.value = false
  }
}

const refreshAll = async () => {
  await Promise.all([loadStats(), loadRecent()])
}

onMounted(() => {
  void refreshAll()
  void announcementStore.fetchAnnouncements()
})
</script>

<style scoped>
.dash { padding-top: clamp(16px, 2vw, 24px); }
.dash__inner { display: flex; flex-direction: column; gap: 16px; }
/* 加载态：一个居中的转圈卡片，不再铺满骨架 */
.dash__skeleton { display: flex; flex-direction: column; gap: 16px; }
.dash__sk-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.dash__sk-stat { display: flex; flex-direction: column; gap: 8px; min-height: 118px; }
.dash__sk-panel { display: flex; flex-direction: column; gap: 12px; min-height: 442px; }
.dash__sk-metrics { display: flex; flex-direction: column; gap: 14px; }
.dash__sk-metric-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
.dash__sk-metric { display: flex; align-items: center; gap: 12px; padding-inline: 22px; border-left: 1px solid var(--st-line); }
.dash__sk-metric:first-child { padding-left: 0; border-left: 0; }
.dash__sk-metric-copy { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.dash__sk--metric-icon { width: 34px; height: 34px; border-radius: 11px; flex: none; }
.dash__sk--metric-label { width: 58px; height: 11px; }
.dash__sk--metric-value { width: 76px; height: 18px; }
.dash__sk--panel-body { width: 100%; height: 240px; }
.dash__sk { display: block; border-radius: 6px; }
.dash__sk--label { width: 64px; height: 12px; }
.dash__sk--value { width: 112px; height: 30px; }
.dash__sk--hint { width: 88px; height: 11px; margin-top: auto; }
.dash__sk--title { width: 96px; height: 14px; }
.dash__sk--row { width: 100%; height: 38px; }
@media (max-width: 1023px) {
  .dash__sk-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

/* 最近调用为主，常用入口为辅；窄屏纵向堆叠 */
.dash__bottom { display: grid; grid-template-columns: minmax(0, 1.9fr) minmax(280px, 1fr); gap: 12px; align-items: start; }

/* 最新公告：一条摘要卡，不抢指标卡的视觉重量 */
.dash__ann {
  display: flex; flex-direction: column; gap: 6px;
  border-color: var(--st-brand-line);
  cursor: pointer;
  transition: background-color var(--st-t) var(--st-ease), border-color var(--st-t) var(--st-ease), transform var(--st-t-fast) var(--st-ease);
}
.dash__ann:hover { background: var(--st-bg-soft); border-color: var(--st-brand); }
.dash__ann:active { transform: scale(0.997); }
.dash__ann:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.dash__ann-more {
  display: inline-flex; align-items: center; gap: 3px; margin-left: 10px;
  font-size: 0.7rem; color: var(--st-ink-3);
  transition: color var(--st-t-fast) var(--st-ease);
}
.dash__ann:hover .dash__ann-more { color: var(--st-brand-text); }
.dash__ann-head { display: flex; align-items: center; gap: 7px; }
.dash__ann-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--st-brand); box-shadow: 0 0 0 3px var(--st-brand-soft); }
.dash__ann-label { font-size: 0.72rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--st-ink-3); }
.dash__ann-date { margin-left: auto; font-size: 0.7rem; color: var(--st-ink-3); }
.dash__ann-title { margin: 0; font-size: 0.92rem; font-weight: 600; color: var(--st-ink); letter-spacing: -0.01em; }
.dash__ann-body { margin: 0; font-size: 0.8rem; line-height: 1.6; color: var(--st-ink-3); }

.dash__error { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.dash__error-icon { color: var(--st-danger); }

@media (max-width: 1023px) {
  .dash__skeleton-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dash__bottom { grid-template-columns: minmax(0, 1fr); }
}
</style>
