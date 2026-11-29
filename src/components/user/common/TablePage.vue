<template>
  <div class="tpl" :class="{ 'tpl--mobile': isMobile }">
    <div v-if="$slots.actions" class="tpl__fixed">
      <slot name="actions" />
    </div>

    <div v-if="$slots.filters" class="tpl__fixed">
      <slot name="filters" />
    </div>

    <div class="tpl__scroll">
      <div class="tpl__card">
        <slot name="table" />
      </div>
    </div>

    <div v-if="$slots.pagination" class="tpl__fixed">
      <slot name="pagination" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

/**
 * 用户端表格页骨架。
 *
 * 管理端有 layout/TablePageLayout（锁视口高度、表格内部滚动），那套是为管理端
 * 密集表格设计的。用户端页面随内容高度、卡片外观走 .st-* 设计语言，两者不该共用
 * 一个带 variant 的组件（方案第 6 节已指出这种双形态会让归属无法判断）。
 */
const isMobile = ref(false)

const checkMobile = () => {
  isMobile.value = window.innerWidth < 1024
}

onMounted(() => {
  checkMobile()
  window.addEventListener('resize', checkMobile)
})

onUnmounted(() => {
  window.removeEventListener('resize', checkMobile)
})
</script>

<style scoped>
.tpl {
  display: flex;
  flex-direction: column;
  gap: clamp(16px, 2vw, 22px);
}

.tpl__fixed { flex-shrink: 0; }

.tpl__scroll { min-height: 0; }

.tpl__card {
  border: 1px solid var(--st-line);
  background: var(--st-bg);
  border-radius: var(--st-r-lg);
  box-shadow: var(--st-shadow-1);
  overflow: hidden;
  margin-bottom: 8px;
}

.tpl__card :deep(thead) { background: var(--st-bg-soft); }
.tpl__card :deep(th) {
  color: var(--st-ink-2);
  border-bottom: 1px solid var(--st-line);
}
.tpl__card :deep(td) {
  color: var(--st-ink-2);
  border-bottom: 1px solid var(--st-line);
}
.tpl__card :deep(tbody tr:hover) { background: var(--st-bg-soft); }

/* 表格需要横向滚动时由内容撑开，不做固定视口高度 */
.tpl__card :deep(table) { width: 100%; min-width: max-content; }
.tpl__card :deep(.table-wrapper) {
  overflow-x: auto;
  overflow-y: visible;
  scrollbar-gutter: stable;
}

@media (max-width: 1023px) {
  .tpl__card { border: 0; background: transparent; box-shadow: none; }
  .tpl__card :deep(table) { min-width: 100%; }
}
</style>
