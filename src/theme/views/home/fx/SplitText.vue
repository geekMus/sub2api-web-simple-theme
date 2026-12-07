<template>
  <component :is="tag" ref="el" class="split" :class="{ 'split--in': shown }" aria-label="text">
    <span v-for="(ch, i) in chars" :key="i" class="split__ch" :style="{ '--i': i }" aria-hidden="true">{{ ch === ' ' ? '\u00a0' : ch }}</span>
  </component>
</template>

<script setup lang="ts">
/** 逐字升起：每个字带遮罩，从下方依次升起（vue-bits SplitText rise 效果的纯 CSS 版） */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(defineProps<{ text: string; tag?: string; delay?: number }>(), { tag: 'span', delay: 0 })
const chars = computed(() => [...props.text])
const el = ref<HTMLElement | null>(null)
const shown = ref(false)
let io: IntersectionObserver | null = null

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { shown.value = true; return }
  io = new IntersectionObserver((entries) => {
    if (entries.some(e => e.isIntersecting)) { setTimeout(() => { shown.value = true }, props.delay); io?.disconnect() }
  }, { threshold: 0.2 })
  if (el.value) io.observe(el.value)
})
onBeforeUnmount(() => io?.disconnect())
</script>

<style scoped>
.split { display: inline-block; overflow: hidden; vertical-align: bottom; }
.split__ch { display: inline-block; transform: translateY(110%) rotate(4deg); opacity: 0; transition: transform 0.9s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.6s ease; transition-delay: calc(var(--i) * 38ms); will-change: transform; }
.split--in .split__ch { transform: none; opacity: 1; }
</style>
