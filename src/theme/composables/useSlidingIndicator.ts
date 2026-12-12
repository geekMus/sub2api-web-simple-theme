/**
 * useSlidingIndicator —— 胶囊滑块的测量、落位与滑动
 * -------------------------------------------------------------
 * 背景：分段控件、控制台侧栏 / 抽屉、底部 Tab、登录注册滑片各自维护过一套
 * 「读 offset → 写 transform → 首次不做动画」的逻辑，曲线与时长互不一致。
 * 这里收成一份：
 *   · 位移只走 transform（可合成），尺寸瞬时写入（过渡里带 width/height 会让胶囊
 *     每帧回主线程做 style/layout，重页面取数长任务正好压在这段窗口上）；
 *   · 首次落位、布局变化静默写一次，下一帧才开启过渡，避免从 0,0 飞过来；
 *   · 目标不可见（容器收起、抽屉关闭）时隐藏，不停在旧位置。
 *
 * 用法：
 *   const { style, moving, visible, place, reset } = useSlidingIndicator({ axis: 'x' })
 *   <span class="slider" :class="{ 'is-moving': moving }" :style="style" />
 *   place(targetEl)                     // 滑到目标
 *   place(targetEl, { layout: true })   // 布局变了：静默落位，不滑
 *   place(targetEl, { from })           // 组件重挂载：从上一处滑过来
 *
 * 过渡曲线与时长以 simple-theme.css 的 --st-slide-duration / --st-slide-ease 为准；
 * SLIDE_DURATION 供 JS 侧需要与滑行对齐的计时使用，改 CSS 时要一起改。
 */
import { computed, nextTick, onBeforeUnmount, readonly, shallowRef, type CSSProperties } from 'vue'

/** 与 --st-slide-duration 保持一致（ms）：JS 侧需要和滑行对齐的计时都用它 */
export const SLIDE_DURATION = 260

export interface IndicatorBox {
  x: number
  y: number
  width: number
  height: number
  radius?: string
}

export interface SlidingIndicatorOptions {
  /** 位移轴：侧栏 / 抽屉用 y，底部 Tab 与分段控件用 x，可换行的分段控件用 both */
  axis?: 'x' | 'y' | 'both'
  /** 写入的尺寸：侧栏 / 抽屉的宽度由 CSS 左右定位撑满，只写高度 */
  size?: 'both' | 'height'
  /** 是否把目标的 borderRadius 一起写过去（分段控件的胶囊要跟随按钮圆角） */
  radius?: boolean
}

export interface PlaceOptions {
  /** 布局变化（侧栏收放、断点切换、按钮换了一批）：本次静默落位，不播放位移 */
  layout?: boolean
  /** 组件重挂载时用：先落在这里，下一帧再滑到目标 */
  from?: IndicatorBox
}

/**
 * 读目标元素相对定位父级的布局盒。
 * 用 offset* 而不是 getBoundingClientRect：前者是布局尺寸，父级的入场 transform
 * 不会把它带偏，正好对上绝对定位胶囊的 left/top 原点。
 */
export function readIndicatorBox(el: HTMLElement, withRadius = false): IndicatorBox {
  const box: IndicatorBox = {
    x: el.offsetLeft,
    y: el.offsetTop,
    width: el.offsetWidth,
    height: el.offsetHeight,
  }
  if (withRadius) box.radius = getComputedStyle(el).borderRadius
  return box
}

function sameBox(a: IndicatorBox | null, b: IndicatorBox | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height && a.radius === b.radius
}

export function useSlidingIndicator(options: SlidingIndicatorOptions = {}) {
  const axis = options.axis ?? 'x'
  const box = shallowRef<IndicatorBox | null>(null)
  const moving = shallowRef(false)
  const placed = shallowRef(false)
  let frame = 0
  let disposed = false

  const style = computed<CSSProperties>(() => {
    const current = box.value
    if (!current) return { opacity: '0' }
    const transform = axis === 'y'
      ? `translateY(${current.y}px)`
      : axis === 'x'
        ? `translateX(${current.x}px)`
        : `translate(${current.x}px, ${current.y}px)`
    const next: CSSProperties = {
      transform,
      height: `${current.height}px`,
      opacity: '1',
    }
    if ((options.size ?? 'both') === 'both') next.width = `${current.width}px`
    if (options.radius) next.borderRadius = current.radius ?? ''
    return next
  })

  const visible = computed(() => box.value !== null)

  function cancelMotionFrame(): void {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }

  /** 位置已静默写完，隔两帧再开过渡：确保浏览器先用无过渡的状态提交一次位置。 */
  function armMotion(): void {
    cancelMotionFrame()
    void nextTick(() => {
      if (disposed) return
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (!disposed) moving.value = true
        })
      })
    })
  }

  function commit(next: IndicatorBox | null): void {
    if (sameBox(box.value, next)) return
    box.value = next
  }

  /**
   * 把胶囊放到目标上；目标为空或不可见时隐藏。
   * 返回本次读到的盒子，调用方需要记住位置时可直接复用，不必再量一次。
   */
  function place(target: HTMLElement | null, config: PlaceOptions = {}): IndicatorBox | null {
    if (!target || !target.offsetWidth) {
      placed.value = false
      moving.value = false
      cancelMotionFrame()
      commit(null)
      return null
    }
    const next = readIndicatorBox(target, options.radius)
    if (config.from) {
      // 重挂载：先静默落在上一处；下一帧打开过渡，再下一帧才换到目标，
      // 保证「过渡已生效」先于「位置变化」，滑行方向稳定。
      moving.value = false
      cancelMotionFrame()
      commit(config.from)
      placed.value = true
      void nextTick(() => {
        if (disposed) return
        frame = requestAnimationFrame(() => {
          if (disposed) return
          moving.value = true
          frame = requestAnimationFrame(() => {
            if (disposed) return
            commit(next)
          })
        })
      })
      return next
    }
    if (!placed.value || config.layout) {
      // 布局变化不播放位移：先关过渡再写位置，避免胶囊从旧位置飞过来
      moving.value = false
      cancelMotionFrame()
      commit(next)
      placed.value = true
      armMotion()
      return next
    }
    commit(next)
    return next
  }

  /** 抽屉关闭等场景：下次打开重新落位，不从上次的位置滑过来 */
  function reset(): void {
    cancelMotionFrame()
    placed.value = false
    moving.value = false
  }

  onBeforeUnmount(() => {
    disposed = true
    cancelMotionFrame()
  })

  return {
    box: readonly(box),
    style,
    moving: readonly(moving),
    visible,
    place,
    reset,
  }
}
