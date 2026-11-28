import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
  size,
  type Placement,
  type ReferenceElement,
} from '@floating-ui/vue'
import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

export interface BoundaryFloatingOptions {
  /** 与触发元素的间距，默认 8px */
  offsetPx?: number
  /** 首选方向，默认 bottom-start */
  placement?: Placement
  /** 浮层与视口的最小边距，默认 12px */
  padding?: number
  /** 浮层最大高度占视口比例，默认 0.7 */
  maxHeightRatio?: number
}

/**
 * 浮层边界检测
 * ------------------------------------------------------------------
 * 用 floating-ui 统一处理「下拉框 / 菜单 / 气泡」在视口边缘的翻转与贴边：
 * - flip：下方放不下时自动翻到上方（左右同理）
 * - shift：横向越界时自动平移回视口内
 * - size：空间不足时限制最大高度，配合内部滚动
 *
 * 用法：
 *   const { floatingRef, floatingStyle } = useBoundaryFloating(triggerRef, { placement: 'bottom-end' })
 */
export function useBoundaryFloating(
  reference: Ref<ReferenceElement | null | undefined>,
  options: BoundaryFloatingOptions = {},
) {
  const {
    offsetPx = 8,
    placement = 'bottom-start',
    padding = 12,
    maxHeightRatio = 0.7,
  } = options

  const floatingRef = ref<HTMLElement | null>(null)
  const position = ref({ x: 0, y: 0 })
  const actualPlacement = ref<Placement>(placement)
  const maxHeight = ref<number | null>(null)

  let cleanup: (() => void) | null = null

  const update = async () => {
    const referenceEl = reference.value
    const floatingEl = floatingRef.value
    if (!referenceEl || !floatingEl) return

    const result = await computePosition(referenceEl, floatingEl, {
      placement,
      strategy: 'fixed',
      middleware: [
        offset(offsetPx),
        flip({ padding, fallbackAxisSideDirection: 'end' }),
        shift({ padding }),
        size({
          padding,
          apply({ availableHeight, rects }) {
            // 限制高度，保证浮层不会顶到视口外；配合浮层自身的 overflow 滚动
            const limit = Math.min(Math.floor(window.innerHeight * maxHeightRatio), Math.floor(availableHeight))
            maxHeight.value = limit > 0 ? limit : null
            floatingEl.style.maxHeight = maxHeight.value ? maxHeight.value + 'px' : ''
            floatingEl.style.width = rects.reference.width > 0 && rects.reference.width > rects.floating.width
              ? rects.reference.width + 'px'
              : ''
          },
        }),
      ],
    })

    position.value = { x: result.x, y: result.y }
    actualPlacement.value = result.placement
  }

  const stop = () => {
    cleanup?.()
    cleanup = null
  }

  watch(
    [reference, floatingRef],
    ([referenceEl, floatingEl]) => {
      stop()
      if (!referenceEl || !floatingEl) return
      cleanup = autoUpdate(referenceEl, floatingEl, update, {
        ancestorScroll: true,
        ancestorResize: true,
        elementResize: true,
        layoutShift: true,
      })
    },
    { immediate: true },
  )

  onBeforeUnmount(stop)

  return { floatingRef, position, actualPlacement, maxHeight, update }
}
