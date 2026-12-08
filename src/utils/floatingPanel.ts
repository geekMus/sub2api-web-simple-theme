export interface FloatingPanelPosition {
  top: number | null
  bottom: number | null
  left: number
  width: number
  maxHeight: number
}

export interface FloatingPanelOptions {
  viewportPadding?: number
  gap?: number
  maxWidth?: number
  maxHeightRatio?: number
  mobileBreakpoint?: number
  minComfortableHeight?: number
}

/**
 * 计算挂载到 body 的浮层位置，避免触发按钮靠近视口边缘时浮层被挤到屏幕外。
 */
export const getFloatingPanelPosition = (
  triggerRect: Pick<DOMRect, 'top' | 'right' | 'bottom'>,
  viewportWidth: number,
  viewportHeight: number,
  options: FloatingPanelOptions = {}
): FloatingPanelPosition => {
  const viewportPadding = options.viewportPadding ?? 16
  const gap = options.gap ?? 8
  const maxWidth = options.maxWidth ?? 320
  const maxHeightRatio = options.maxHeightRatio ?? 0.7
  const mobileBreakpoint = options.mobileBreakpoint ?? 768
  const minComfortableHeight = options.minComfortableHeight ?? 240

  const availableWidth = Math.max(0, viewportWidth - viewportPadding * 2)
  const width = Math.min(maxWidth, availableWidth)
  const left = viewportWidth < mobileBreakpoint
    ? viewportPadding
    : Math.max(
        viewportPadding,
        Math.min(triggerRect.right - width, viewportWidth - width - viewportPadding)
      )

  const preferredMaxHeight = Math.max(0, Math.floor(viewportHeight * maxHeightRatio))
  const spaceBelow = Math.max(0, viewportHeight - triggerRect.bottom - gap - viewportPadding)
  const spaceAbove = Math.max(0, triggerRect.top - gap - viewportPadding)
  const openAbove = spaceBelow < Math.min(minComfortableHeight, preferredMaxHeight) && spaceAbove > spaceBelow
  const maxHeight = Math.min(preferredMaxHeight, openAbove ? spaceAbove : spaceBelow)

  return {
    top: openAbove ? null : triggerRect.bottom + gap,
    bottom: openAbove ? viewportHeight - triggerRect.top + gap : null,
    left,
    width,
    maxHeight
  }
}

/** 提示气泡相对触发元素的坐标（视口坐标系，用于 position: fixed）。 */
export interface TooltipPosition {
  left: number
  top: number
}

/**
 * 计算提示气泡的落点：默认放在触发元素右侧，右侧空间不足时翻到左侧，
 * 两侧都放不下就贴视口边缘，避免气泡被裁掉。
 */
export const getTooltipPosition = (
  triggerRect: Pick<DOMRect, 'top' | 'right' | 'bottom' | 'left'>,
  tooltipSize: { width: number; height: number },
  viewportWidth: number,
  viewportHeight: number,
  preferredSide: 'right' | 'left' = 'right',
  offset = 8,
  viewportPadding = 8
): TooltipPosition => {
  const { width, height } = tooltipSize
  const fitsRight = triggerRect.right + offset + width <= viewportWidth - viewportPadding
  const fitsLeft = triggerRect.left - offset - width >= viewportPadding
  let left: number
  if (preferredSide === 'right') {
    left = fitsRight ? triggerRect.right + offset : fitsLeft ? triggerRect.left - offset - width : viewportPadding
  } else {
    left = fitsLeft ? triggerRect.left - offset - width : fitsRight ? triggerRect.right + offset : viewportPadding
  }
  left = Math.max(viewportPadding, Math.min(left, viewportWidth - width - viewportPadding))
  // 垂直方向与触发元素居中对齐，越界时贴边
  const centered = triggerRect.top + (triggerRect.bottom - triggerRect.top) / 2 - height / 2
  const top = Math.max(viewportPadding, Math.min(centered, viewportHeight - height - viewportPadding))
  return { left, top }
}
