import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'

export interface SkeletonOptions {
  /** 与 .st-skeleton 的 CSS 揭示延迟保持一致，默认 120ms。 */
  delay?: number
  /** 骨架一旦可见，至少保留该时长，避免只出现一帧。默认 300ms。 */
  minVisible?: number
}

/**
 * 骨架屏防闪烁。
 *
 * 骨架从加载开始就挂载（占住布局、压住空状态/错误态），
 * 前 delay 由 CSS 保持不可见；加载在 delay 内结束则直接卸载，用户看不到任何闪烁。
 * 一旦可见，至少保留 minVisible，避免 120–300ms 区间出现一闪而过。
 */
export function useSkeleton(loading: Ref<boolean>, options: SkeletonOptions = {}) {
  const { delay = 120, minVisible = 300 } = options
  const mounted = ref(false)
  let hideTimer: ReturnType<typeof setTimeout> | null = null
  let startedAt = 0

  const clearHide = () => {
    if (!hideTimer) return
    clearTimeout(hideTimer)
    hideTimer = null
  }

  watch(loading, (isLoading) => {
    if (isLoading) {
      clearHide()
      if (mounted.value) return
      mounted.value = true
      startedAt = performance.now()
      return
    }

    if (!mounted.value) return
    const visibleElapsed = performance.now() - startedAt - delay
    if (visibleElapsed <= 0) {
      mounted.value = false
      return
    }
    const remain = minVisible - visibleElapsed
    if (remain <= 0) {
      mounted.value = false
      return
    }
    clearHide()
    hideTimer = setTimeout(() => {
      hideTimer = null
      mounted.value = false
    }, remain)
  }, { immediate: true })

  onBeforeUnmount(clearHide)

  return { showSkeleton: computed(() => mounted.value) }
}
