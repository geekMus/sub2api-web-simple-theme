/** ECharts HTML tooltip 自适应左右侧放置：点在右半区放左侧，反之放右侧，并夹在图表可视区内。 */
export function sideTooltipPosition(
  point: number[],
  _params: unknown,
  _el: unknown,
  _rect: unknown,
  size: { contentSize: [number, number]; viewSize: [number, number] },
): [number, number] {
  const [x, y] = point
  const [width, height] = size.contentSize
  const [viewWidth, viewHeight] = size.viewSize
  const onRight = x <= viewWidth / 2
  const left = Math.max(4, Math.min(onRight ? x + 14 : x - width - 14, Math.max(4, viewWidth - width - 4)))
  const top = Math.max(4, Math.min(y - height / 2, Math.max(4, viewHeight - height - 4)))
  return [left, top]
}
