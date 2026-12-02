import { computed } from 'vue'
import { useAppStore } from '@/stores'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

/** 主导航与账户菜单：导航栏和落地页顶部栏共用 */
export function useNavLinks() {
  const appStore = useAppStore()
  const { c } = useSimpleCopy()

  const links = computed(() => {
    const settings = appStore.cachedPublicSettings
    const items = [
      { to: '/dashboard', label: c('nav.overview') },
      { to: '/keys', label: c('nav.passes') },
      { to: '/usage', label: c('nav.usage') },
    ]
    items.push({ to: '/topup', label: c('nav.recharge') })
    if (settings?.model_plaza_enabled) items.push({ to: '/model-plaza', label: c('nav.models') })
    if (settings?.available_channels_enabled) items.push({ to: '/available-channels', label: c('nav.channels') })
    return items
  })

  const accountMenu = computed(() => {
    const settings = appStore.cachedPublicSettings
    const items = [{ to: '/profile', label: c('account.profile') }]
    items.push({ to: '/redeem', label: c('account.redeem') })
    if (settings?.affiliate_enabled) items.push({ to: '/affiliate', label: c('account.affiliate') })
    if (settings?.mcp_enabled) items.push({ to: '/settings/mcp', label: c('account.mcp') })
    return items
  })

  return { links, accountMenu }
}
