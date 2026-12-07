<template>
  <canvas ref="cv" class="aurora" aria-hidden="true"></canvas>
</template>

<script setup lang="ts">
/**
 * 极光背景（Canvas 2D 版）：三层正弦波带叠加，颜色随主题。
 * 思路来自 vue-bits Aurora（WebGL 着色器）；这里用 2D 渐变实现，开销更低且无需 WebGL。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(defineProps<{ colors?: string[]; speed?: number; height?: number }>(), {
  colors: () => [],
  speed: 1,
  height: 0.55,
})

const cv = ref<HTMLCanvasElement | null>(null)
let raf = 0
let running = true

function palette(): string[] {
  if (props.colors.length) return props.colors
  const dark = document.documentElement.classList.contains('dark')
  return dark ? ['#5eead4', '#38bdf8', '#a78bfa'] : ['#14b8a6', '#3b82f6', '#8b5cf6']
}

function draw(t: number): void {
  const c = cv.value
  if (!c || !running) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const w = c.clientWidth,
    h = c.clientHeight
  if (c.width !== w * dpr || c.height !== h * dpr) { c.width = w * dpr; c.height = h * dpr }
  const ctx = c.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const cols = palette()
  const base = h * props.height
  const time = t * 0.00035 * props.speed
  ctx.globalCompositeOperation = 'lighter'
  for (let layer = 0; layer < 3; layer++) {
    const col = cols[layer % cols.length]
    const amp = h * (0.08 + layer * 0.03)
    const freq = 1.6 + layer * 0.9
    const phase = time * (1 + layer * 0.35) + layer * 2.1
    const y0 = base - layer * h * 0.07
    const grad = ctx.createLinearGradient(0, y0 - amp * 2, 0, y0 + h * 0.35)
    grad.addColorStop(0, 'transparent')
    grad.addColorStop(0.35, col + '55')
    grad.addColorStop(1, 'transparent')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.moveTo(0, h)
    for (let x = 0; x <= w; x += 8) {
      const u = x / w
      const y = y0 + Math.sin(u * freq + phase) * amp + Math.sin(u * freq * 2.3 - phase * 1.4) * amp * 0.35
      ctx.lineTo(x, y)
    }
    ctx.lineTo(w, h)
    ctx.closePath()
    ctx.filter = 'blur(18px)'
    ctx.fill()
  }
  ctx.filter = 'none'
  ctx.globalCompositeOperation = 'source-over'
  raf = requestAnimationFrame(draw)
}

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { running = true; draw(0); running = false; return }
  raf = requestAnimationFrame(draw)
})
watch(() => props.colors, () => { if (!running) { running = true; raf = requestAnimationFrame(draw); running = false } })
onBeforeUnmount(() => { running = false; cancelAnimationFrame(raf) })
</script>

<style scoped>
.aurora { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
</style>
