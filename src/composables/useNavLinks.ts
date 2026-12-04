import { computed } from 'vue'
import { useAppStore } from '@/stores'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { FeatureFlags, resolveFeatureFlag } from '@/utils/featureFlags'
import { resolveBillingCapability } from '@/utils/siteBillingMode'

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
    // 充值入口只在计费面可用时出现；开关关掉后公开导航也不再挂死链。
    if (resolveBillingCapability(settings).showBillingCenter) {
      items.push({ to: '/topup', label: c('nav.recharge') })
    }
    if (resolveFeatureFlag(settings, FeatureFlags.modelPlaza)) items.push({ to: '/model-plaza', label: c('nav.models') })
    if (resolveFeatureFlag(settings, FeatureFlags.availableChannels)) items.push({ to: '/available-channels', label: c('nav.channels') })
    return items
  })

  const accountMenu = computed(() => {
    const settings = appStore.cachedPublicSettings
    const items = [{ to: '/profile', label: c('account.profile') }]
    items.push({ to: '/redeem', label: c('account.redeem') })
    if (resolveFeatureFlag(settings, FeatureFlags.affiliate)) items.push({ to: '/affiliate', label: c('account.affiliate') })
    return items
  })

  return { links, accountMenu }
}
