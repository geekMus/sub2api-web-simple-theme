<template>
  <UserShell>
    <section class="st-section dash">
      <div class="st-shell dash__inner">
        <!-- 首次加载：骨架 -->
        <div v-if="loading && !stats" class="dash__skeleton">
          <div class="dash__skeleton-grid">
            <div v-for="i in 4" :key="i" class="st-card st-card--pad">
              <span class="st-skeleton dash__sk-line dash__sk-line--sm"></span>
              <span class="st-skeleton dash__sk-line dash__sk-line--hero"></span>
            </div>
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
          <UserDashboardStats
            class="st-reveal"
            :stats="stats"
            :balance="user?.balance || 0"
            :is-simple="authStore.isSimpleMode"
          />

          <div class="dash__bottom st-reveal" style="--i: 2">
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
import UserShell from '@/components/shell/UserShell.vue'
import UserDashboardStats from '@/components/user/dashboard/UserDashboardStats.vue'
import UserDashboardRecentUsage from '@/components/user/dashboard/UserDashboardRecentUsage.vue'
import UserDashboardQuickActions from '@/components/user/dashboard/UserDashboardQuickActions.vue'
import type { UsageLog } from '@/types'
import { useUserCoreCopy } from '@/composables/copy/userCore'

const authStore = useAuthStore()
const { c } = useUserCoreCopy()
const user = computed(() => authStore.user)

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
})
</script>

<style scoped>
.dash { padding-top: clamp(16px, 2vw, 24px); }
.dash__inner { display: flex; flex-direction: column; gap: 16px; }
.dash__skeleton-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.dash__sk-line { display: block; height: 12px; border-radius: 999px; }
.dash__sk-line--sm { width: 42%; }
.dash__sk-line--hero { width: 62%; height: 26px; margin-top: 10px; }

/* 最近调用为主，常用入口为辅；窄屏纵向堆叠 */
.dash__bottom { display: grid; grid-template-columns: minmax(0, 1.9fr) minmax(280px, 1fr); gap: 12px; align-items: start; }

.dash__error { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.dash__error-icon { color: var(--st-danger); }

@media (max-width: 1023px) {
  .dash__skeleton-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dash__bottom { grid-template-columns: minmax(0, 1fr); }
}
</style>
