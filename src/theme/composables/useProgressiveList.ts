import { computed, nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'

interface ProgressiveListOptions {
  /** 首屏渲染条数 */
  initial?: number
  /** 每次追加条数 */
  step?: number
  /** 少于等于该条数时完全不介入，按全量渲染 */
  threshold?: number
}

/**
 * 渐进式（分块）渲染长列表。
 *
 * 卡片网格这类列表的条数由后端返回的数据量决定（模型广场的模型数会随渠道增长），
 * 一次性渲染上百张卡片会拉长首帧，也会让每次筛选/搜索后的重排变慢。
 *
 * 这里先渲染首屏若干条，把哨兵元素放到列表末尾：滚到接近底部时再追加一批，
 * 直到全部渲染完。条数不超过 threshold 时不介入，行为和全量渲染完全一致。
 */
export function useProgressiveList<T>(source: Ref<T[]>, options: ProgressiveListOptions = {}) {
  const threshold = options.threshold ?? 30
  const initial = options.initial ?? 24
  const step = options.step ?? 24

  const limit = ref(initial)
  const sentinel = ref<HTMLElement | null>(null)
  let observer: IntersectionObserver | null = null

  const total = computed(() => source.value.length)
  /** 是否需要分块：条数够多才接管 */
  const active = computed(() => total.value > threshold)
  const visible = computed(() => (active.value ? source.value.slice(0, limit.value) : source.value))
  const hasMore = computed(() => visible.value.length < total.value)

  function loadMore(): void {
    if (!hasMore.value) return
    limit.value = Math.min(limit.value + step, total.value)
  }

  function disconnect(): void {
    observer?.disconnect()
    observer = null
  }

  function observe(el: HTMLElement | null): void {
    disconnect()
    if (!el || typeof IntersectionObserver === 'undefined') return
    observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        loadMore()
        // 追加后哨兵可能仍然在视口里（列表还没铺满一屏）。IntersectionObserver
        // 只在「相交状态变化」时回调，状态没变就不会再触发，所以要重新观察一次。
        if (hasMore.value) {
          void nextTick(() => {
            if (sentinel.value === el) observe(el)
          })
        }
      },
      // 提前一屏左右开始补，滚动时不会看到空白
      { rootMargin: '320px 0px' },
    )
    observer.observe(el)
  }

  // 数据变了（筛选、搜索、切换分组）就回到首屏数量，避免保留上一次的展开进度。
  watch(
    source,
    () => {
      limit.value = initial
    },
    { flush: 'post' },
  )

  // 哨兵元素出现/消失时重建观察器（v-if 让它在全部渲染完后消失）。
  watch(
    sentinel,
    (el) => {
      if (hasMore.value) observe(el)
      else disconnect()
    },
    { flush: 'post' },
  )

  onBeforeUnmount(disconnect)

  return { visible, hasMore, active, total, sentinel, loadMore }
}
