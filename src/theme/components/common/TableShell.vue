<script setup lang="ts">
/**
 * TableShell —— 用户端表格壳（配置驱动）
 * -------------------------------------------------------------
 * 只负责结构与交互骨架，不持有数据、不发起请求、不管分页：
 *   · 列由 columns 配置生成（对齐、宽度、样式类、是否可排序）
 *   · 表头 / 单元格可用 #head-<key>、#cell-<key> 插槽完全接管
 *   · 空态、骨架、粘性表头、行事件、无障碍属性统一在这里处理
 *
 * 排序、分页、取数仍由页面持有（这些表的排序多走服务端），壳只把点击转成事件。
 *
 * 用法：
 *   <TableShell :columns="columns" :rows="orders" :row-key="o => o.id" label="订单"
 *     scroll-class="ordt__scroll" table-class="ordt__table" row-class="ordt__row"
 *     :loading="showSkeleton" :empty="!orders.length" @row-contextmenu="onMenu">
 *     <template #cell-actions="{ row }">…</template>
 *   </TableShell>
 */
import { computed, getCurrentInstance, nextTick, onMounted, onUnmounted, ref, useSlots, useTemplateRef, watch } from 'vue'
import type { TableClassValue, TableColumn } from './tableTypes'

/* 行的静态类型交给调用方（例如 PaymentOrder），壳内部按 any 处理：
   动态插槽名无法把泛型透传到 v-slot，这里不做无谓的类型体操。 */
type Row = any

const props = withDefaults(defineProps<{
  columns: TableColumn<Row>[]
  rows: Row[]
  rowKey: (row: Row) => string | number
  /** 表格可访问名（与所在区块标题一致） */
  label: string
  loading?: boolean
  skeletonRows?: number
  /** 不传时按 rows.length === 0 判断 */
  empty?: boolean
  emptyText?: string
  sticky?: boolean
  rootClass?: TableClassValue
  scrollClass?: TableClassValue
  tableClass?: TableClassValue
  rowClass?: string | ((row: Row) => string)
  /** 额外的行属性，例如 data-key-id */
  rowAttrs?: (row: Row) => Record<string, unknown>
  sortKey?: string
  sortOrder?: 'asc' | 'desc'
}>(), {
  loading: false,
  skeletonRows: 4,
  empty: undefined,
  emptyText: '',
  sticky: false,
  rootClass: '',
  scrollClass: '',
  tableClass: '',
  rowClass: '',
  rowAttrs: undefined,
  sortKey: '',
  sortOrder: 'asc',
})

const emit = defineEmits<{
  'sort-change': [payload: { key: string; order: 'asc' | 'desc' }]
  'row-click': [row: Row]
  'row-contextmenu': [event: MouseEvent, row: Row]
}>()

const slots = useSlots()

const rootEl = useTemplateRef<HTMLDivElement>('rootEl')
const scrollEl = useTemplateRef<HTMLDivElement>('scrollEl')
/** 表头高度、滚动条宽度这类测量需要拿到壳的节点 */
defineExpose({ rootEl, scrollEl })

/**
 * 使用方的 scoped 样式要能命中壳渲染出来的节点。
 * Vue 只给子组件根节点打父级 scopeId，壳内部的 table/th/td 拿不到，
 * 结果就是各表 `.xxx__td` 的 scoped 规则全部失效（只剩全局基础样式）。
 * 这里把「使用这个壳的组件」的 scopeId 显式带到每个节点上，与旧版
 * SegmentedControl 处理 Reka as-child 的做法一致。
 */
const instance = getCurrentInstance()
const scopeAttrs = instance?.vnode.scopeId ? { [instance.vnode.scopeId]: '' } : {}

const isEmpty = computed(() => props.empty ?? props.rows.length === 0)

/* ---- 吸列与横向滚动阴影 ---- */
const scrolledStart = ref(false)
const scrolledEnd = ref(false)

function updateScrollState(): void {
  const el = scrollEl.value
  if (!el) {
    scrolledStart.value = false
    scrolledEnd.value = false
    return
  }
  scrolledStart.value = el.scrollLeft > 1
  scrolledEnd.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
}

function onScroll(): void {
  updateScrollState()
}

function pinClasses(column: TableColumn<Row>, body: boolean): unknown {
  if (!column.pin) return undefined
  const base = column.pin === 'start' ? 'st-pin-start' : 'st-pin-end'
  const shadow = column.pin === 'start' ? scrolledStart.value : scrolledEnd.value
  return [
    base,
    body ? `${base}--body` : '',
    shadow ? `${base}--shadow` : '',
  ]
}

let scrollObserver: ResizeObserver | null = null
onMounted(() => {
  updateScrollState()
  const el = scrollEl.value
  if (typeof ResizeObserver !== 'undefined' && el) {
    scrollObserver = new ResizeObserver(updateScrollState)
    scrollObserver.observe(el)
  }
})
onUnmounted(() => {
  scrollObserver?.disconnect()
  scrollObserver = null
})
watch(() => props.rows.length, () => nextTick(updateScrollState))

function rowClassFor(row: Row): string {
  if (typeof props.rowClass === 'function') return props.rowClass(row)
  return typeof props.rowClass === 'string' ? props.rowClass : ''
}

function ariaSortFor(column: TableColumn<Row>): 'ascending' | 'descending' | 'none' | undefined {
  if (!column.sortable) return undefined
  if (props.sortKey !== column.key) return 'none'
  return props.sortOrder === 'asc' ? 'ascending' : 'descending'
}

function toggleSort(column: TableColumn<Row>): void {
  if (!column.sortable) return
  const order = props.sortKey === column.key && props.sortOrder === 'asc' ? 'desc' : 'asc'
  emit('sort-change', { key: column.key, order })
}
</script>

<template>
  <div ref="rootEl" v-bind="scopeAttrs" :class="rootClass" role="region" :aria-label="label">
    <div ref="scrollEl" v-bind="scopeAttrs" :class="scrollClass" @scroll="onScroll">
      <table v-bind="scopeAttrs" :class="tableClass">
        <thead v-bind="scopeAttrs" :class="{ 'tbl-head--sticky': sticky }">
          <tr v-bind="scopeAttrs">
            <th
              v-bind="scopeAttrs"
              v-for="column in columns"
              :key="column.key"
              scope="col"
              :class="[column.thClass, pinClasses(column, false)]"
              :style="column.width ? { width: column.width } : undefined"
              :aria-sort="ariaSortFor(column)"
            >
              <slot v-if="slots[`head-${column.key}`]" :name="`head-${column.key}`" :column="column" />
              <slot v-else name="head" :column="column">
                <button v-if="column.sortable" type="button" class="tbl-sort" @click="toggleSort(column)">
                  {{ column.label }}
                </button>
                <template v-else>{{ column.label }}</template>
              </slot>
            </th>
          </tr>
        </thead>

        <tbody v-if="loading" v-bind="scopeAttrs">
          <slot name="skeleton">
            <tr v-for="index in skeletonRows" :key="`sk-${index}`" v-bind="scopeAttrs" :class="rowClass" aria-hidden="true">
              <td v-for="column in columns" :key="column.key" v-bind="scopeAttrs" :class="[column.tdClass, pinClasses(column, true)]">
                <span class="st-skeleton tbl-skeleton" v-bind="scopeAttrs"></span>
              </td>
            </tr>
          </slot>
        </tbody>

        <tbody v-else v-bind="scopeAttrs">
          <tr v-if="isEmpty" v-bind="scopeAttrs" :class="rowClass">
            <td :colspan="columns.length" v-bind="scopeAttrs" :class="columns[0]?.tdClass">
              <slot name="empty">{{ emptyText }}</slot>
            </td>
          </tr>
          <template v-else>
            <tr
              v-for="row in rows"
              :key="rowKey(row)"
              :class="rowClassFor(row)"
              v-bind="{ ...scopeAttrs, ...(rowAttrs?.(row) ?? {}) }"
              @click="emit('row-click', row)"
              @contextmenu.prevent.stop="emit('row-contextmenu', $event, row)"
            >
              <td v-for="column in columns" :key="column.key" v-bind="scopeAttrs" :class="[column.tdClass, pinClasses(column, true)]">
                <slot :name="`cell-${column.key}`" :row="row" :column="column"
                  :value="column.format?.(row) ?? ''">
                  <slot name="cell" :row="row" :column="column" :value="column.format?.(row) ?? ''">
                    {{ column.format?.(row) ?? '' }}
                  </slot>
                </slot>
              </td>
            </tr>
            <slot name="after-rows" />
          </template>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.tbl-head--sticky { position: sticky; top: 0; z-index: 1; }
.tbl-sort {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
  cursor: pointer;
}
.tbl-skeleton { display: block; height: 12px; border-radius: 999px; }
</style>
