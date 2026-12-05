/** ECharts HTML tooltip 自适应左右侧放置，并把箭头方向写到 tooltip 根节点上。 */
export function sideTooltipPosition(
  point: number[],
  _params: unknown,
  el: unknown,
  _rect: unknown,
  size: { contentSize: [number, number]; viewSize: [number, number] },
): [number, number] {
  const [x, y] = point
  const [width, height] = size.contentSize
  const [viewWidth, viewHeight] = size.viewSize
  const side: 'left' | 'right' = x > viewWidth / 2 ? 'left' : 'right'
  const left = Math.max(4, Math.min(side === 'right' ? x + 14 : x - width - 14, Math.max(4, viewWidth - width - 4)))
  const top = Math.max(4, Math.min(y - height / 2, Math.max(4, viewHeight - height - 4)))
  const node = el as HTMLElement | null
  if (node) {
    node.dataset.arrow = side === 'left' ? 'right' : 'left'
    node.style.setProperty('--tip-arrow-y', `${Math.max(12, Math.min(y - top, Math.max(12, height - 12)))}px`)
  }
  return [left, top]
}
