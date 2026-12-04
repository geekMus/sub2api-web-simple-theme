import { computed } from 'vue'
import { useAppStore } from '@/stores/app'
import { FeatureFlags, resolveFeatureFlag } from '@/utils/featureFlags'
import { resolveBillingCapability } from '@/utils/siteBillingMode'

/**
 * 用户控制台「功能是否可见」的单一来源。
 *
 * 侧栏、快捷入口、用户卡片、顶栏导航、底部 Tab 都读这里：
 * 功能开关关掉时入口直接消失，开关打开才出现，避免同一条目在不同入口表现不一致。
 */
export function useConsoleCapabilities() {
  const appStore = useAppStore()
  const settings = computed(() => appStore.cachedPublicSettings)

  return {
    settings,
    billing: computed(() => resolveBillingCapability(settings.value)),
    modelPlaza: computed(() => resolveFeatureFlag(settings.value, FeatureFlags.modelPlaza)),
    availableChannels: computed(() => resolveFeatureFlag(settings.value, FeatureFlags.availableChannels)),
    channelMonitor: computed(() => resolveFeatureFlag(settings.value, FeatureFlags.channelMonitor)),
    affiliate: computed(() => resolveFeatureFlag(settings.value, FeatureFlags.affiliate)),
  }
}
