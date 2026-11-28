import { computed } from 'vue'
import { useAppStore, useAuthStore } from '@/stores'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

/** 主导航与账户菜单：导航栏和落地页顶部栏共用 */
export function useNavLinks() {
  const appStore = useAppStore()
  const authStore = useAuthStore()
  const { c } = useSimpleCopy()

  const links = computed(() => {
    const settings = appStore.cachedPublicSettings
    const items = [
      { to: '/dashboard', label: c('nav.overview') },
      { to: '/keys', label: c('nav.passes') },
      { to: '/usage', label: c('nav.usage') },
    ]
    // 套餐入口：订阅面开着且后台允许展示「购买订阅」入口时才出现
    if (
      settings?.subscription_enabled !== false &&
      settings?.purchase_subscription_enabled !== false
    ) {
      items.push({ to: '/subscriptions', label: c('nav.plans') })
    }
    if (settings?.payment_enabled !== false) items.push({ to: '/purchase', label: c('nav.recharge') })
    if (settings?.model_plaza_enabled) items.push({ to: '/model-plaza', label: c('nav.models') })
    if (settings?.available_channels_enabled) items.push({ to: '/available-channels', label: c('nav.channels') })
    return items
  })

  const accountMenu = computed(() => {
    const settings = appStore.cachedPublicSettings
    const items = [{ to: '/profile', label: c('account.profile') }]
    if (settings?.payment_enabled !== false) items.push({ to: '/orders', label: c('account.orders') })
    items.push({ to: '/redeem', label: c('account.redeem') })
    if (settings?.affiliate_enabled) items.push({ to: '/affiliate', label: c('account.affiliate') })
    if (settings?.mcp_enabled) items.push({ to: '/settings/mcp', label: c('account.mcp') })
    if (authStore.isAdmin) items.push({ to: '/admin/dashboard', label: c('account.admin') })
    return items
  })

  return { links, accountMenu }
}
