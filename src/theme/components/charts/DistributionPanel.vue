<script setup lang="ts">
/**
 * DistributionPanel —— 分布图外壳
 * -------------------------------------------------------------
 * 端点 / 模型 / 分组三张分布图的标题行、骨架、空态曾经各写一份，
 * 这里收成一层壳；真正的内容（环形图 + 表格、排行表）由默认插槽给。
 *
 * 用法：
 *   <DistributionPanel :title="…" :loading="showSkeleton" :empty="!rows.length" empty-text="…">
 *     <template #actions><SegmentedControl … /></template>
 *     …内容…
 *   </DistributionPanel>
 *
 * 约定：
 *   · 骨架行数 = skeletonWidths 长度，行宽按真实内容给，避免 nth-child 猜宽度；
 *   · emptyVariant="compact" 用于端点分布（卡片更矮、不画占位圆）。
 */
withDefaults(defineProps<{
  title: string
  loading?: boolean
  /** 骨架行宽（百分比），数组长度即行数 */
  skeletonWidths?: number[]
  empty?: boolean
  emptyText?: string
  emptyVariant?: 'default' | 'compact'
}>(), {
  loading: false,
  skeletonWidths: () => [62, 88, 74, 52],
  empty: false,
  emptyText: '',
  emptyVariant: 'default',
})
</script>

<template>
  <div class="chart-box distribution-panel">
    <div class="chart-box__head">
      <h3 class="chart-box__title">{{ title }}</h3>
      <slot name="actions" />
    </div>

    <div v-if="loading" class="chart-skeleton">
      <span v-for="(width, index) in skeletonWidths" :key="index" class="st-skeleton chart-skeleton__row"
        :style="{ width: `${width}%` }"></span>
    </div>
    <div v-else-if="empty" class="chart-empty"
      :class="{ 'chart-empty--compact': emptyVariant === 'compact' }" role="status">
      <slot name="empty">{{ emptyText }}</slot>
    </div>
    <slot v-else />
  </div>
</template>
