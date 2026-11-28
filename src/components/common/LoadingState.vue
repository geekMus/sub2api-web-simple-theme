<template>
  <div
    class="loadstate"
    :class="{ 'loadstate--inline': inline }"
    :style="minHeight ? { minHeight } : undefined"
    role="status"
    aria-live="polite"
  >
    <span class="loadstate__spinner" aria-hidden="true"></span>
    <span v-if="text" class="loadstate__text">{{ text }}</span>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ text?: string; minHeight?: string; inline?: boolean }>(), {
  text: '',
  minHeight: '',
  inline: false,
})
</script>

<style scoped>
.loadstate {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  min-height: 180px;
  padding: 24px;
  color: var(--st-ink-3);
}
.loadstate--inline { flex-direction: row; min-height: 0; padding: 8px 0; gap: 8px; }

.loadstate__spinner {
  width: 20px;
  height: 20px;
  border: 2px solid color-mix(in srgb, var(--st-ink-3) 24%, transparent);
  border-top-color: var(--st-brand);
  border-radius: 50%;
  animation: loadstate-spin 720ms linear infinite;
}
.loadstate--inline .loadstate__spinner { width: 15px; height: 15px; border-width: 1.6px; }

.loadstate__text { font-size: 0.82rem; }

@keyframes loadstate-spin { to { transform: rotate(360deg); } }

@media (prefers-reduced-motion: reduce) {
  .loadstate__spinner { animation-duration: 1600ms; }
}
</style>
