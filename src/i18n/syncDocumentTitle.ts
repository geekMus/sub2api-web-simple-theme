/**
 * 语言切换后的页签标题同步。
 *
 * 单独成模块，只被 `@/i18n` 动态 import：router 与 stores 在仓库其它地方都是静态导入，
 * 同一批模块既静态又动态导入时，Rollup 会为每个模块报一条分包警告
 * （dynamically imported ... but also statically imported ... will not move module into another chunk）。
 */
import router from '@/router'
import { resolveRouteDocumentTitle } from '@/router/title'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { useAdminSettingsStore } from '@/stores/adminSettings'

export function syncDocumentTitle(): void {
  const route = router.currentRoute.value
  const appStore = useAppStore()
  const authStore = useAuthStore()
  const adminSettingsStore = useAdminSettingsStore()
  const customMenuItems = [
    ...(appStore.cachedPublicSettings?.custom_menu_items ?? []),
    ...(authStore.isAdmin ? adminSettingsStore.customMenuItems : []),
  ]
  document.title = resolveRouteDocumentTitle(route, appStore.siteName, customMenuItems)
}
