<template>
  <UserShell>
    <section class="st-section dash">
      <div class="st-shell dash__inner">
        <div class="dash__notice-row">
          <button
            type="button"
            class="dash__ann"
            :disabled="!latestAnnouncement"
            :aria-haspopup="latestAnnouncement ? 'dialog' : undefined"
            @click="announcementOpen = true"
          >
            <span class="dash__ann-label"><Icon name="bell" size="sm" aria-hidden="true" />{{ t('announcements.title') }}</span>
            <span class="dash__ann-dot" aria-hidden="true"></span>
            <span class="dash__ann-copy">
              <strong v-if="latestAnnouncement">{{ latestAnnouncement.title }}</strong>
              <template v-else>{{ t(announcementStore.loading ? 'common.loading' : 'announcements.empty') }}</template>
              <span v-if="announcementExcerpt">{{ announcementExcerpt }}</span>
            </span>
            <Icon v-if="latestAnnouncement" name="chevronRight" size="sm" class="dash__ann-arrow" aria-hidden="true" />
          </button>
          <QqGroupCard class="dash__qq" />
        </div>
        <AnnouncementDetailDialog :show="announcementOpen" :item="latestAnnouncement" @close="announcementOpen = false" />

        <!-- 加载态：按真实结构铺骨架（统计区 + 底部双栏），避免加载完成时整页重排 -->
        <div v-if="loading && !stats" class="dash__skeleton" aria-busy="true" aria-live="polite">
          <div class="dash__overview">
            <article class="st-card st-card--pad dash__sk-overview">
              <div class="dash__sk-stats">
                <div v-for="(count, index) in [2, 2, 4]" :key="index" class="dash__sk-column">
                  <div v-for="i in count" :key="i" class="dash__sk-stat">
                    <span class="st-skeleton dash__sk dash__sk--stat-icon"></span>
                    <div class="dash__sk-stat-copy">
                      <span class="st-skeleton dash__sk dash__sk--label"></span>
                      <span class="st-skeleton dash__sk dash__sk--value"></span>
                      <span class="st-skeleton dash__sk dash__sk--hint"></span>
                    </div>
                  </div>
                </div>
              </div>
            </article>
            <article class="st-card st-card--pad dash__sk-overview">
              <div class="dash__sk-actions">
                <span v-for="i in 6" :key="i" class="st-skeleton dash__sk dash__sk--action"></span>
              </div>
            </article>
          </div>
          <div class="dash__chart-skeleton">
            <article v-for="i in 2" :key="i" class="st-card st-card--pad dash__sk-chart">
              <span class="st-skeleton dash__sk dash__sk--title"></span>
              <span class="st-skeleton dash__sk dash__sk--panel-body"></span>
            </article>
          </div>
          <div class="dash__bottom">
            <article class="st-card st-card--pad dash__sk-panel">
              <span class="st-skeleton dash__sk dash__sk--title"></span>
              <span class="st-skeleton dash__sk dash__sk--panel-body"></span>
            </article>
            <article class="st-card st-card--pad dash__sk-overview">
              <span class="st-skeleton dash__sk dash__sk--service"></span>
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
          <div class="dash__overview st-reveal" style="--i: 2">
            <UserDashboardStats :stats="stats" :balance="user?.balance || 0" :is-simple="authStore.isSimpleMode" />
            <UserDashboardQuickActions />
          </div>

          <UserDashboardCharts
            v-model:range="chartRange"
            v-model:granularity="chartGranularity"
            class="st-reveal"
            style="--i: 3"
            :loading="loadingCharts"
            :failed="chartsFailed"
            :models="models"
            :trend="trend"
            @refresh="loadCharts"
          />

          <div class="dash__bottom st-reveal" style="--i: 4">
            <UserDashboardRecentUsage :data="recentUsage" :loading="loadingUsage" />
            <UserDashboardServiceStatus />
          </div>
        </template>
      </div>
    </section>
  </UserShell>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { usageAPI, type UserDashboardStats as UserStatsType } from '@/api/usage'
import Icon from '@/theme/components/icons/Icon.vue'
import UserShell from '@/theme/components/shell/UserShell.vue'
import UserDashboardStats from '@/theme/components/user/dashboard/UserDashboardStats.vue'
import UserDashboardServiceStatus from '@/theme/components/user/dashboard/UserDashboardServiceStatus.vue'
import UserDashboardCharts from '@/theme/components/user/dashboard/UserDashboardCharts.vue'
import UserDashboardRecentUsage from '@/theme/components/user/dashboard/UserDashboardRecentUsage.vue'
import UserDashboardQuickActions from '@/theme/components/user/dashboard/UserDashboardQuickActions.vue'
import { useAnnouncementStore } from '@/stores/announcements'
import AnnouncementDetailDialog from '@/theme/components/user/common/AnnouncementDetailDialog.vue'
import QqGroupCard from '@/theme/components/user/common/QqGroupCard.vue'
import type { ModelStat, TrendDataPoint, UsageLog } from '@/types'
import { formatDateLocalInput } from '@/utils/format'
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
const announcementExcerpt = computed(() => {
  const text = String(latestAnnouncement.value?.content || '').replace(/\s+/g, ' ').trim()
  return text.length > 160 ? text.slice(0, 160) + '…' : text
})

const stats = ref<UserStatsType | null>(null)
const loading = ref(false)
const loadingUsage = ref(false)
const loadingCharts = ref(false)
const chartsFailed = ref(false)
const error = ref(false)
const recentUsage = ref<UsageLog[]>([])
const models = ref<ModelStat[]>([])
const trend = ref<TrendDataPoint[]>([])
const chartRange = ref<'today' | 'yesterday' | 'last7Days'>('today')
const chartGranularity = ref<'day' | 'hour'>('day')
let chartRequest = 0

function getDateRange(period: typeof chartRange.value = 'last7Days') {
  const end = new Date()
  if (period === 'yesterday') end.setDate(end.getDate() - 1)
  const start = new Date(end)
  if (period === 'last7Days') start.setDate(start.getDate() - 6)
  return { start_date: formatDateLocalInput(start), end_date: formatDateLocalInput(end) }
}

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

const loadRecent = async (range: ReturnType<typeof getDateRange>) => {
  loadingUsage.value = true
  try {
    const res = await usageAPI.query({ ...range, page: 1, page_size: 50, sort_by: 'created_at', sort_order: 'desc' })
    recentUsage.value = res.items ?? []
  } catch (e) {
    console.error(e)
  } finally {
    loadingUsage.value = false
  }
}

const loadCharts = async () => {
  const request = ++chartRequest
  loadingCharts.value = true
  chartsFailed.value = false
  try {
    const snapshot = await usageAPI.getDashboardSnapshotV2({
      ...getDateRange(chartRange.value),
      granularity: chartGranularity.value,
      include_trend: true,
      include_model_stats: true,
      include_group_stats: false,
    })
    if (request !== chartRequest) return
    trend.value = snapshot.trend ?? []
    models.value = snapshot.models ?? []
  } catch (e) {
    if (request !== chartRequest) return
    console.error(e)
    chartsFailed.value = true
  } finally {
    if (request === chartRequest) loadingCharts.value = false
  }
}

const refreshAll = async () => {
  await Promise.all([loadStats(), loadCharts(), loadRecent(getDateRange())])
}

watch([chartRange, chartGranularity], loadCharts)

onMounted(() => {
  void refreshAll()
  void announcementStore.fetchAnnouncements()
})
</script>

<style scoped>
.dash { padding-top: 6px; }
.dash__inner { display: flex; flex-direction: column; gap: 16px; }
.dash__overview { display: grid; grid-template-columns: minmax(0, 2.2fr) minmax(268px, 1fr); gap: 12px; }
.dash__skeleton { display: flex; flex-direction: column; gap: 16px; }
.dash__sk-overview { display: flex; flex-direction: column; gap: 14px; min-width: 0; container-type: inline-size; }
.dash__sk-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); column-gap: clamp(14px, 2.5cqi, 28px); }
.dash__sk-column { display: grid; grid-auto-rows: 1fr; }
.dash__sk-column:last-child .dash__sk-stat { min-height: 54px; padding-inline-start: 34px; }
.dash__sk-column:last-child .dash__sk--stat-icon { inset-inline: 0 auto; }
.dash__sk-column:last-child .dash__sk--value { position: absolute; top: 12px; right: 0; width: 24%; }
.dash__sk-stat { position: relative; min-height: 96px; padding: 10px 0 12px; }
.dash__sk-stat-copy { display: flex; flex-direction: column; gap: 9px; min-width: 0; }
.dash__chart-skeleton { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.dash__sk-chart { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.dash__sk-panel { display: flex; flex-direction: column; gap: 12px; min-height: 442px; }
.dash__sk--panel-body { width: 100%; height: 240px; }
.dash__sk { display: block; border-radius: 6px; }
.dash__sk--stat-icon { position: absolute; inset: 10px 0 auto auto; width: 28px; height: 28px; border-radius: 9px; }
.dash__sk--service { width: 100%; min-height: 120px; }
.dash__sk--label { width: 64px; max-width: 100%; height: 12px; }
.dash__sk--value { width: 88px; max-width: 100%; height: 24px; }
.dash__sk--hint { width: 76px; max-width: 100%; height: 11px; }
.dash__sk--title { width: 96px; height: 14px; }
.dash__sk-actions { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 142px), 1fr)); gap: 8px; }
.dash__sk--action { height: 64px; }
@container (max-width: 620px) {
  .dash__sk-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dash__sk-column:last-child { grid-column: 1 / -1; }
}
@container (max-width: 330px) { .dash__sk-stats { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 1279px) { .dash__overview { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 1199px) { .dash__chart-skeleton { grid-template-columns: minmax(0, 1fr); } }

/* 最近使用与服务状态；窄屏纵向堆叠 */
.dash__bottom { display: grid; grid-template-columns: minmax(0, 1.9fr) minmax(280px, 1fr); gap: 12px; }

@media (min-width: 1024px) {
  /* 扣除桌面顶栏、页面上下留白，剩余空间交给底部双栏。 */
  .dash__inner { min-height: calc(100dvh - 88px); }
  .dash__inner > .dash__bottom { flex: 1 0 19rem; grid-template-rows: minmax(0, 1fr); height: 0; }
}
.dash__notice-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; }
@media (max-width: 600px) {
  .dash__notice-row { grid-template-columns: minmax(0, 1fr); }
  .dash__qq { justify-self: start; }
}
.dash__ann {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 46px;
  padding: 8px clamp(12px, 1.5vw, 22px);
  border: 1px solid var(--st-line);
  border-radius: 999px;
  background: linear-gradient(100deg, var(--st-brand-soft), transparent 240px), var(--st-bg);
  color: var(--st-brand-text);
  text-align: start;
  cursor: pointer;
}
.dash__ann:enabled:hover { border-color: var(--st-brand-line); }
.dash__ann:disabled { cursor: default; opacity: 1; }
.dash__ann:disabled .dash__ann-copy { color: var(--st-ink-2); }
.dash__ann:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.dash__ann-label { display: inline-flex; flex: none; align-items: center; gap: 7px; font-size: 0.87rem; font-weight: 600; }
.dash__ann-dot { width: 5px; height: 5px; flex: none; border-radius: 50%; background: currentColor; }
.dash__ann-copy { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.88rem; color: var(--st-ink); }
.dash__ann-copy strong { font-weight: 600; }
.dash__ann-copy span { margin-inline-start: 0.65em; color: var(--st-ink-2); }
.dash__ann-arrow { flex: none; }

.dash__error { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.dash__error-icon { color: var(--st-danger); }

@media (max-width: 1023px) {
  .dash__skeleton-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dash__bottom { grid-template-columns: minmax(0, 1fr); }
}
</style>
