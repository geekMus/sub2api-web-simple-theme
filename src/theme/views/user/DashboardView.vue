<script setup lang="ts">
import { computed, onMounted, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useAppStore } from '@/stores/app'
import { useClipboard } from '@/composables/useClipboard'
import { useAnnouncementStore } from '@/stores/announcements'
import { usageAPI, type UserDashboardStats as UserStatsType } from '@/api/usage'
import type { UsageLog } from '@/types'
import { useUserCoreCopy } from '@/composables/copy/userCore'
import { isChannelMonitorRouteEnabled } from '@/utils/featureFlags'
import Icon from '@/theme/components/icons/Icon.vue'
import UserShell from '@/theme/components/shell/UserShell.vue'
import UserDashboardStats from '@/theme/components/user/dashboard/UserDashboardStats.vue'
import UserDashboardCharts from '@/theme/components/user/dashboard/UserDashboardCharts.vue'
import UserDashboardQuickActions from '@/theme/components/user/dashboard/UserDashboardQuickActions.vue'
import UserDashboardRecentUsage from '@/theme/components/user/dashboard/UserDashboardRecentUsage.vue'
import UserDashboardServiceStatus from '@/theme/components/user/dashboard/UserDashboardServiceStatus.vue'
import { getDashboardDateRange, useDashboardCharts } from '@/theme/components/user/dashboard/useDashboardCharts'
import AnnouncementDetailDialog from '@/theme/components/user/common/AnnouncementDetailDialog.vue'

const authStore = useAuthStore()
const appStore = useAppStore()
const announcementStore = useAnnouncementStore()
const { copied: contactCopied, copyToClipboard } = useClipboard()
const contactInfo = computed(() => appStore.contactInfo.trim())
const { c } = useUserCoreCopy()
const { t } = useI18n()
const monitorEnabled = computed(isChannelMonitorRouteEnabled)

const announcementOpen = shallowRef(false)
const latestAnnouncement = computed(() => announcementStore.announcements[0] ?? null)
const announcementExcerpt = computed(() => {
  const text = latestAnnouncement.value?.content?.replace(/\s+/g, ' ').trim() ?? ''
  return text.length > 160 ? text.slice(0, 160) + '…' : text
})

const stats = shallowRef<UserStatsType | null>(null)
const loadingStats = shallowRef(true)
const recentUsage = shallowRef<UsageLog[]>([])
const loadingUsage = shallowRef(true)
const usageFailed = shallowRef(false)
const { range, granularity, trend, models, loading: loadingCharts, failed: chartsFailed, load: loadCharts } = useDashboardCharts()

async function loadStats() {
  loadingStats.value = true
  try {
    await authStore.refreshUser()
    stats.value = await usageAPI.getDashboardStats()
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
})
</script>

<template>
  <UserShell>
    <section class="st-section dash">
      <div class="st-shell dash__inner">
        <div class="dash__notice-row" :class="{ 'dash__notice-row--with-support': contactInfo }">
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
              <span v-if="announcementExcerpt" class="dash__notice-text">{{ announcementExcerpt }}</span>
            </span>
            <Icon v-if="latestAnnouncement" class="dash__notice-arrow" name="chevronRight" size="sm" aria-hidden="true" />
          </button>
          <button
            v-if="contactInfo"
            type="button"
            class="st-card dash__contact"
            :title="contactInfo"
            :aria-label="t('common.contactSupport') + ' · ' + contactInfo + ' · ' + t('common.copy')"
            @click="copyToClipboard(contactInfo)"
          >
            <span class="dash__contact-label">{{ t('common.contactSupport') }}</span>
            <strong class="dash__contact-value">{{ contactInfo }}</strong>
            <Icon :name="contactCopied ? 'check' : 'copy'" size="sm" aria-hidden="true" />
          </button>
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
.dash__bottom { align-items: start; }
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
.dash__contact:hover { background: var(--st-bg-soft); border-color: var(--st-brand-line); }
.dash__notice:focus-visible,
.dash__contact:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.dash__contact {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  min-height: 48px;
  padding: 9px 12px;
  border-radius: var(--st-r-md);
  color: var(--st-ink-2);
  font-size: 0.8rem;
  text-align: start;
  cursor: pointer;
}
.dash__contact-label { flex: none; }
.dash__contact-value { flex: 1; min-width: 0; overflow: hidden; color: var(--st-ink); text-overflow: ellipsis; white-space: nowrap; }
.dash__contact svg { flex: none; color: var(--st-brand-text); }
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
  .dash__notice-row--with-support { grid-template-columns: minmax(0, 1fr) minmax(200px, 29%); }
}
@container (min-width: 740px) {
  .dash__bottom--with-status { grid-template-columns: minmax(0, 1.7fr) minmax(260px, 1fr); }
}
@container (max-width: 540px) {
  .dash__notice { gap: 8px; }
  .dash__notice-title { max-width: 100%; }
  .dash__notice-text { display: none; }
}
@media (prefers-reduced-motion: reduce) { .dash__notice { transition: none; } }
</style>
