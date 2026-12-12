<script setup lang="ts">
/**
 * DistributionTable —— 分布表格外壳
 * -------------------------------------------------------------
 * 三张分布图的表格壳曾经各写一份，这里收成一层：
 *   · 表头与表体是两张独立的 <table>，列宽由 useDistributionTableLimit 逐列同步；
 *   · 只有表体是滚动容器，纵向滚动条不会盖到表头；
 *   · 首列吸左，横向滚过之后才在右边缘投一条渐变阴影；
 *   · 可选的行数上限（visibleRows）按行高算出表体高度。
 *
 * 行结构仍由调用方给（差异太大：端点没有展开、分组/模型带用户明细子行），
 * 表格只负责壳与列对齐，所以插槽里写 <tr> 即可。
 *
 * 用法：
 *   <DistributionTable :columns="columns" :visible-rows="visibleRows" :label="title">
 *     <tr class="distribution-row">…</tr>
 *   </DistributionTable>
 */
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useDistributionTableLimit } from './useDistributionTableLimit'

interface DistributionColumn {
  label: string
  /** 表头单元格的样式类（沿用各图原来的对齐与间距） */
  class?: string
}

const props = withDefaults(defineProps<{
  columns: DistributionColumn[]
  visibleRows?: number
  /** 表格可访问名（与所在面板标题一致） */
  label: string
}>(), { visibleRows: undefined })

/** 首列吸左时的右边缘阴影：只有横向滚过才出现 */
const pinShadow = ref(false)
const body = useDistributionTableLimit()
const wrap = ref<HTMLElement | null>(null)

function syncShadow(): void {
  const el = wrap.value?.querySelector<HTMLElement>('.distribution-table-scroll')
  pinShadow.value = !!el && el.scrollLeft > 1
}

function onScroll(event: Event): void {
  const el = event.target
  if (el instanceof HTMLElement) pinShadow.value = el.scrollLeft > 1
}

const wrapStyle = computed(() => (props.visibleRows ? { '--distribution-rows': props.visibleRows } : undefined))

onMounted(() => {
  syncShadow()
  window.addEventListener('resize', syncShadow, { passive: true })
})
onUnmounted(() => {
  window.removeEventListener('resize', syncShadow)
})
</script>

<template>
  <div ref="wrap" class="distribution-table-wrap" :class="{ 'distribution-table-wrap--limited': visibleRows }"
    :style="wrapStyle" role="region" :tabindex="visibleRows ? undefined : 0" :aria-label="label">
    <!-- 表头独立成表：只有下方表体滚动，滚动条不会伸进表头 -->
    <div class="distribution-table-head" aria-hidden="true">
      <div class="distribution-table-head-inner">
        <table class="distribution-table st-num" role="presentation">
          <thead>
            <tr class="chart-muted">
              <th v-for="(column, index) in columns" :key="index" scope="col" :class="column.class">{{ column.label }}</th>
            </tr>
          </thead>
        </table>
      </div>
    </div>
    <div class="distribution-table-scroll" :class="{ 'is-scrolled': pinShadow }" @scroll="onScroll">
      <table class="distribution-table st-num" role="table">
        <tbody ref="body" role="rowgroup" :tabindex="visibleRows ? 0 : undefined">
          <slot />
        </tbody>
      </table>
    </div>
  </div>
</template>
