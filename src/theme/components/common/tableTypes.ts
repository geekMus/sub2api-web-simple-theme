/**
 * 表格列配置类型
 * -------------------------------------------------------------
 * 结构（列、对齐、排序能力、样式类）由配置决定；
 * 单元格内容默认取 format(row)，复杂单元格用 #cell-<key> 插槽覆盖。
 */
export type TableAlign = 'start' | 'center' | 'end'

export type TableClassValue = string | string[] | Record<string, boolean>

export interface TableColumn<T = Record<string, unknown>> {
  key: string
  label: string
  align?: TableAlign
  /** 列宽（CSS 长度），不填则由内容决定 */
  width?: string
  /** 声明可排序；排序状态与方法由调用方持有，壳只负责触发 sort-change */
  sortable?: boolean
  /** 吸列：start 固定在左，end 固定在右 */
  pin?: 'start' | 'end'
  thClass?: TableClassValue
  tdClass?: TableClassValue
  /** 简单列用格式化函数；复杂列留空，改用 #cell-<key> 插槽 */
  format?: (row: T) => string
}
