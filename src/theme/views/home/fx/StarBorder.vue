<template>
  <div class="sb" :style="{ '--sb-dur': duration + 's' }">
    <span class="sb__track" aria-hidden="true"></span>
    <span class="sb__star" aria-hidden="true"></span>
    <div class="sb__body"><slot /></div>
  </div>
</template>

<script setup lang="ts">
/** 光点沿边框巡游（vue-bits StarBorder 的 CSS 版：conic-gradient 旋转遮罩） */
withDefaults(defineProps<{ duration?: number }>(), { duration: 6 })
</script>

<style scoped>
.sb { position: relative; isolation: isolate; border-radius: 18px; padding: 1px; }
.sb__track, .sb__star { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
.sb__track { background: var(--st-line); z-index: -1; }
.sb__star {
  z-index: -1;
  background: conic-gradient(from var(--sb-a, 0deg), transparent 0 78%, var(--st-brand) 92%, transparent 100%);
  animation: sb-spin var(--sb-dur) linear infinite;
}
@property --sb-a { syntax: '<angle>'; initial-value: 0deg; inherits: false; }
@keyframes sb-spin { to { --sb-a: 360deg; } }
@supports not (background: conic-gradient(from var(--sb-a, 0deg), red, blue)) { .sb__star { animation: none; background: var(--st-brand); opacity: 0.35; } }
.sb__body { position: relative; border-radius: 17px; background: var(--st-bg); }
</style>
