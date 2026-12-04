<script setup lang="ts">
import { RouterView, useRouter, useRoute } from 'vue-router'
import { computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { ConfigProvider } from 'reka-ui'
import Toast from '@/theme/components/common/Toast.vue'
import NavigationProgress from '@/theme/components/common/NavigationProgress.vue'
import AdminComplianceDialog from '@/upstream/components/admin/AdminComplianceDialog.vue'
import { resolveRouteDocumentTitle } from '@/router/title'
import AnnouncementPopup from '@/theme/components/common/AnnouncementPopup.vue'
import { useAppStore, useAuthStore, useSubscriptionStore, useAnnouncementStore, useAdminComplianceStore, useAdminSettingsStore } from '@/stores'
import { getSetupStatus } from '@/api/setup'
import { updateFavicon } from '@/utils/branding'
import { FeatureFlags, isFeatureFlagEnabled } from '@/utils/featureFlags'
import { resolveSiteBillingMode } from '@/utils/siteBillingMode'
import ConsoleShell from '@/theme/components/shell/ConsoleShell.vue'

const router = useRouter()
const route = useRoute()
const appStore = useAppStore()
const authStore = useAuthStore()
/** 控制台：登录 + 控制台路由（含公开的模型广场）时，由 App 提供常驻外壳。
    桌面端侧栏常驻；窄屏侧栏隐藏、入口挂顶栏菜单按钮 + 抽屉（见 ConsoleShell）。 */
const CONSOLE_ROUTE_NAMES = new Set(['ModelPlaza', 'UserAvailableChannels'])

// Reka measures the gutter and locks scrolling. The user shell uses that one
// measurement in CSS for both the document and fixed navigation.
const scrollBodyConfig = computed(() => {
  const isAdminPage =
    route.meta?.requiresAdmin === true || String(route.path ?? '').startsWith('/admin')
  return isAdminPage
})

/**
 * 是否套用户端控制台外壳（ConsoleShell）。
 *
 * 管理端（requiresAdmin）页面自带 AppLayout（管理侧栏 + 顶栏），绝不能再套一层用户端外壳，
 * 否则会出现双壳：.st-root 的令牌、compat 层、body:has(.st-root) 的弹窗/滚动条规则
 * 会全部命中管理端，同时 BaseDialog 也会把管理端弹窗误判成用户端弹窗。
 */
const consoleChrome = computed(
  () =>
    !!authStore?.isAuthenticated &&
    route.meta?.requiresAdmin !== true &&
    !String(route.path ?? '').startsWith('/admin') &&
    (route.meta?.requiresAuth === true || CONSOLE_ROUTE_NAMES.has(String(route.name ?? ''))),
)

const subscriptionStore = useSubscriptionStore()
const announcementStore = useAnnouncementStore()
const adminComplianceStore = useAdminComplianceStore()
const adminSettingsStore = useAdminSettingsStore()

function updateDocumentTitle() {
  const customMenuItems = [
    ...(appStore.cachedPublicSettings?.custom_menu_items ?? []),
    ...(authStore.isAdmin ? adminSettingsStore.customMenuItems : []),
  ]
  document.title = resolveRouteDocumentTitle(route, appStore.siteName, customMenuItems, {
    billingMode: resolveSiteBillingMode(appStore.cachedPublicSettings),
  })
}

// Watch for site settings changes and update favicon/title
watch(
  () => appStore.siteLogo,
  (newLogo) => {
    if (newLogo) {
      updateFavicon(newLogo)
    }
  },
  { immediate: true }
)

watch(
  [
    () => route.fullPath,
    () => route.meta.title,
    () => route.meta.titleKey,
    () => appStore.siteName,
    () => appStore.cachedPublicSettings?.custom_menu_items,
    () => appStore.cachedPublicSettings?.subscription_enabled,
    () => appStore.cachedPublicSettings?.payment_balance_disabled,
    () => appStore.cachedPublicSettings?.purchase_subscription_enabled,
    () => authStore.isAdmin,
    () => adminSettingsStore.customMenuItems,
  ],
  updateDocumentTitle,
  { deep: true }
)

// Watch for authentication state and manage subscription data + announcements
function onVisibilityChange() {
  if (document.visibilityState === 'visible' && authStore.isAuthenticated) {
    announcementStore.fetchAnnouncements()
  }
}

function onAdminComplianceRequired(event: Event) {
  const detail = (event as CustomEvent<Record<string, string>>).detail || {}
  adminComplianceStore.requireAcknowledgement(detail)
}

// 订阅功能开关（opt-out）。关闭后不再预加载/轮询订阅接口；开关在登录后才到达时补启动，反向则清空。
const subscriptionFeatureEnabled = computed(() => isFeatureFlagEnabled(FeatureFlags.subscription))

function startSubscriptionSync() {
  subscriptionStore.fetchActiveSubscriptions().catch((error) => {
    console.error('Failed to preload subscriptions:', error)
  })
  subscriptionStore.startPolling()
}

watch(subscriptionFeatureEnabled, (enabled) => {
  if (!authStore.isAuthenticated) return
  if (enabled) {
    startSubscriptionSync()
  } else {
    subscriptionStore.clear()
  }
})

watch(
  () => authStore.isAuthenticated,
  (isAuthenticated, oldValue) => {
    if (isAuthenticated) {
      if (authStore.isAdmin) {
        adminComplianceStore.fetchStatus().catch((error) => {
          console.error('Failed to fetch admin compliance status:', error)
        })
      }

      // User logged in: preload subscriptions and start polling (skipped when the
      // subscription feature is switched off; see the flag watcher below)
      if (subscriptionFeatureEnabled.value) {
        startSubscriptionSync()
      }

      // Announcements: new login vs page refresh restore
      if (oldValue === false) {
        // New login: delay 3s then force fetch
        setTimeout(() => announcementStore.fetchAnnouncements(true), 3000)
      } else {
        // Page refresh restore (oldValue was undefined)
        announcementStore.fetchAnnouncements()
      }

      // Register visibility change listener
      document.addEventListener('visibilitychange', onVisibilityChange)
    } else {
      // User logged out: clear data and stop polling
      subscriptionStore.clear()
      announcementStore.reset()
      adminComplianceStore.reset()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  },
  { immediate: true }
)

// Route change trigger (throttled by store)
router.afterEach(() => {
  if (authStore.isAuthenticated) {
    announcementStore.fetchAnnouncements()
  }
})

// A tab hover preview can appear while the document still has window focus.
function enterPage(event: PointerEvent) {
  if (event.pointerType !== 'touch') document.documentElement.setAttribute('data-page-pointer', '')
}

function leavePage() {
  document.documentElement.removeAttribute('data-page-pointer')
}

onBeforeUnmount(() => {
  const root = document.documentElement
  root.removeEventListener('pointerenter', enterPage)
  root.removeEventListener('pointerleave', leavePage)
  window.removeEventListener('blur', leavePage)
  document.removeEventListener('visibilitychange', leavePage)
  leavePage()
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('admin-compliance-required', onAdminComplianceRequired)
})

onMounted(async () => {
  const root = document.documentElement
  root.addEventListener('pointerenter', enterPage)
  root.addEventListener('pointerleave', leavePage)
  window.addEventListener('blur', leavePage)
  document.addEventListener('visibilitychange', leavePage)
  window.addEventListener('admin-compliance-required', onAdminComplianceRequired)

  // Check if setup is needed
  try {
    const status = await getSetupStatus()
    if (status.needs_setup && route.path !== '/setup') {
      router.replace('/setup')
      return
    }
  } catch {
    // If setup endpoint fails, assume normal mode and continue
  }

  // Load public settings into appStore (will be cached for other components)
  await appStore.fetchPublicSettings()

  // Re-resolve document title now that site settings are available
  updateDocumentTitle()
})
</script>

<template>
  <ConfigProvider :scroll-body="scrollBodyConfig">
  <NavigationProgress />
  <!-- PC 控制台外壳放在路由之外：切页时导航不重挂载，滑块/过渡才能连续 -->
  <ConsoleShell v-if="consoleChrome">
    <RouterView />
  </ConsoleShell>
  <RouterView v-else />
  <Toast />
  <AnnouncementPopup />
  <AdminComplianceDialog v-if="route.meta.requiresAdmin === true" />
  </ConfigProvider>
</template>
