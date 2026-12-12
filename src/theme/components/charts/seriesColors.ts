/**
 * 分布图系列配色 —— 固定 12 色，按数据顺序取
 * -------------------------------------------------------------
 * 与上游（原版）一致的做法：调色板是有顺序的，第 N 个数据取第 N 个颜色，
 * 超过 12 个从头循环。原版见 upstream/components/charts/ModelDistributionChart.vue
 * 的 chartColors 数组 + chartColors.slice(0, n)。
 *
 * 不使用「按名称哈希」：哈希会让颜色与排名无关，第一名可能拿到红色，
 * 同一张图里也会出现语义色（成功绿 / 危险红）被当成普通数据色的问题。
 *
 * 顺序按「相邻互相可辨、前几个最常用」排：蓝 → 绿 → 琥珀 → 红 → 紫 → 粉 →
 * 青绿 → 橙 → 靛 → 黄绿 → 青 → 紫罗兰。明暗主题共用同一套。
 */
export const SERIES_COLORS = [
  '#3b82f6', // 1 蓝
  '#10b981', // 2 绿
  '#f59e0b', // 3 琥珀
  '#ef4444', // 4 红
  '#8b5cf6', // 5 紫
  '#ec4899', // 6 粉
  '#14b8a6', // 7 青绿
  '#f97316', // 8 橙
  '#6366f1', // 9 靛
  '#84cc16', // 10 黄绿
  '#06b6d4', // 11 青
  '#a855f7', // 12 紫罗兰
] as const

/**
 * 按传入顺序分配系列色。
 * 调用方传入的通常是已按指标排序好的名称列表，所以第 1 名永远拿蓝色。
 */
export function createSeriesColorMap(names: string[]): Map<string, string> {
  const map = new Map<string, string>()
  names.forEach((name, index) => {
    map.set(name, SERIES_COLORS[index % SERIES_COLORS.length])
  })
  return map
}
