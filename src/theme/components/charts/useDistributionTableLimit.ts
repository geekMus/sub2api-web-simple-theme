import { shallowRef } from 'vue'

/**
 * useDistributionTableLimit —— 分布表格的 <tbody> 引用
 * -------------------------------------------------------------
 * 表头与数据在同一张 <table> 里，靠 CSS 的 position: sticky 固定，
 * 列宽只有一个来源，天然对齐，不需要任何 JS 同步。
 *
 * 保留这个 composable 只是为了给模板提供稳定的 ref 名称，
 * 以及将来需要按行数裁剪时挂观察器的位置。
 *
 * 用法：
 *   const distributionBody = useDistributionTableLimit()
 *   <tbody ref="distributionBody">
 */
export function useDistributionTableLimit() {
  return shallowRef<HTMLTableSectionElement | null>(null)
}
