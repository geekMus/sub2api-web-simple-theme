<template>
  <div class="gl" @pointermove="onMove" @pointerleave="onLeave">
    <slot />
    <span class="gl__band" aria-hidden="true"></span>
  </div>
</template>

<script setup lang="ts">
/** 鼠标跟随的斜向光带（vue-bits GlareHover 的 CSS 版）：只写 CSS 变量，不触发重排 */
function onMove(e: PointerEvent): void {
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  const r = el.getBoundingClientRect()
  el.style.setProperty('--gl-x', `${e.clientX - r.left}px`)
  el.style.setProperty('--gl-y', `${e.clientY - r.top}px`)
  el.style.setProperty('--gl-o', '1')
}
function onLeave(e: PointerEvent): void {
  (e.currentTarget as HTMLElement | null)?.style.setProperty('--gl-o', '0')
}
</script>

<style scoped>
.gl { position: relative; overflow: hidden; }
.gl__band {
  position: absolute; inset: -40%;
  pointer-events: none;
  opacity: var(--gl-o, 0);
  transition: opacity 0.4s var(--st-ease);
  background: radial-gradient(260px circle at var(--gl-x, 50%) var(--gl-y, 50%), color-mix(in srgb, var(--st-brand) 22%, transparent), transparent 70%);
}
</style>
