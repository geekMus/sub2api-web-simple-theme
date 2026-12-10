/**
 * 图表动效配置（用户端数据图表共用）。
 *
 * 入场不做动画：首屏几张图是逐帧放行的（见 UsageView 的 chartRevealed），每张图的
 * 初始化是 60~150ms 的任务，会把前一张图刚起步的入场动画打断 —— 实测动画期帧率
 * dev 33~58fps / 生产 50~59fps，而动画一结束立刻回到 60fps（最差帧 17ms），
 * 观感就是「停一下、再跳一段」。
 *
 * 所以入场直接出图（animationDuration: 0）；换筛选、切指标这类「更新」保留 300ms
 * 过渡，操作反馈不丢。
 */
export const CHART_ENTRANCE_ANIMATION = {
  animationDuration: 0,
  animationDurationUpdate: 300,
  animationEasingUpdate: 'cubicOut',
} as const
