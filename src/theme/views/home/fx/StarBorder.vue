<template>
  <div class="sb" :style="{ '--sb-dur': duration + 's' }">
    <span class="sb__track" aria-hidden="true"></span>
    <span class="sb__star" aria-hidden="true"></span>
    <div class="sb__body"><slot /></div>
  </div>
</template>

<script setup lang="ts">
/**
 * 光点沿边框巡游。
 *
 * 性能约定：不要用「动画 conic-gradient 的角度」的方式做旋转 —— 那会让浏览器
 * 每帧重算整个渐变并重绘，滚动时明显掉帧。这里改成让一个铺满的大方块带着
 * 静态 conic-gradient 做 transform: rotate()，旋转可交给合成器，零重绘。
 */
withDefaults(defineProps<{ duration?: number }>(), { duration: 6 })
</script>

<style scoped>
.sb { position: relative; isolation: isolate; border-radius: 18px; padding: 1px; }
.sb__track, .sb__star { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
.sb__track { background: var(--st-line); z-index: -1; }
.sb__star {
  z-index: -1;
  /* 裁掉旋转方块的边角，只留圆角边框这一圈 */
  overflow: hidden;
}
.sb__star::before {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  width: 220%;
  aspect-ratio: 1;
  background: conic-gradient(from 0deg, transparent 0 78%, var(--st-brand) 92%, transparent 100%);
  will-change: transform;
  animation: sb-spin var(--sb-dur) linear infinite;
}
@keyframes sb-spin {
  from { transform: translate(-50%, -50%) rotate(0deg); }
  to { transform: translate(-50%, -50%) rotate(360deg); }
}
.sb__body { position: relative; border-radius: 17px; background: var(--st-bg); }

@media (prefers-reduced-motion: reduce) {
  .sb__star::before { animation: none; }
}
</style>
