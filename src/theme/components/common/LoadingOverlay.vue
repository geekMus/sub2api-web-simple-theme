<template>
  <div v-if="show" class="st-loading-overlay" role="status" :aria-label="label">
    <span class="st-loading-overlay__spinner" aria-hidden="true"></span>
  </div>
</template>

<script setup lang="ts">
/**
 * 列表加载遮罩：已有数据时的刷新 / 翻页反馈。
 *
 * 首次加载（无数据）应该用骨架屏；这个组件只用于「保留旧内容 + 提示正在取新数据」，
 * 否则点了翻页表格毫无反应，用户会以为操作没生效。
 *
 * 父元素需要 position: relative（或直接包一层），遮罩按 inset: 0 铺满。
 */
withDefaults(
  defineProps<{
    show: boolean
    /** 无障碍朗读的加载文案 */
    label: string
  }>(),
  { show: false },
)
</script>
