<template>
  <section ref="wrapRef" class="home-seq">
    <div class="home-seq__sticky">
      <canvas ref="canvasRef" class="home-seq__canvas" aria-hidden="true"></canvas>
      <span class="home-seq__scrim" aria-hidden="true"></span>

      <div class="home-shell home-seq__copy">
        <div class="home-seq__step">
          <p class="home-eyebrow">{{ c('home.modelsEyebrow') }}</p>
          <h2 class="home-h2">{{ c('home.modelsHeadline') }}</h2>
        </div>
        <div class="home-seq__step home-seq__step--2">
          <h3 class="home-seq__title">{{ c('home.seq2t') }}</h3>
          <p class="home-lead">{{ c('home.seq2b') }}</p>
        </div>
        <div class="home-seq__step home-seq__step--3">
          <h3 class="home-seq__title">{{ c('home.seq3t') }}</h3>
          <p class="home-lead">{{ c('home.seq3b') }}</p>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 图片序列（Apple 式）：pin 一屏，滚动进度驱动 canvas 逐帧绘制；
 * 文字步骤用 CSS view-timeline 的 contain 区间淡入淡出，和帧进度同步。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

const { c } = useSimpleCopy()

const FRAME_COUNT = 97
const frameUrl = (index: number) => `/home/seq/f-${String(index + 1).padStart(3, '0')}.webp`

const wrapRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const frames: (HTMLImageElement | null)[] = new Array(FRAME_COUNT).fill(null)
let raf = 0
let reduced = false

function draw(index: number): void {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  // 取离目标最近的已加载帧，滚动时不会闪白
  let image: HTMLImageElement | null = null
  for (let offset = 0; offset < FRAME_COUNT && !image; offset += 1) {
    image = frames[index - offset] ?? frames[index + offset] ?? null
  }
  if (!image) return
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  const width = Math.round(canvas.clientWidth * ratio)
  const height = Math.round(canvas.clientHeight * ratio)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight)
  const drawWidth = image.naturalWidth * scale
  const drawHeight = image.naturalHeight * scale
  ctx.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight)
}

function progress(): number {
  const wrap = wrapRef.value
  if (!wrap) return 0
  const rect = wrap.getBoundingClientRect()
  const travel = rect.height - window.innerHeight
  if (travel <= 0) return 1
  return Math.min(1, Math.max(0, -rect.top / travel))
}

function onFrame(): void {
  raf = 0
  draw(Math.round(progress() * (FRAME_COUNT - 1)))
}

function request(): void {
  if (raf || reduced) return
  raf = requestAnimationFrame(onFrame)
}

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  for (let index = 0; index < FRAME_COUNT; index += 1) {
    const image = new Image()
    image.decoding = 'async'
    image.src = frameUrl(index)
    image.addEventListener('load', () => {
      frames[index] = image
      if (index === 0) onFrame()
    }, { once: true })
  }
  onFrame()
  if (reduced) return
  window.addEventListener('scroll', request, { passive: true })
  window.addEventListener('resize', request, { passive: true })
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('scroll', request)
  window.removeEventListener('resize', request)
})
</script>
