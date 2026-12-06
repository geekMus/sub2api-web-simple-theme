<template>
  <section ref="wrapRef" class="home-tour">
    <div class="home-wrap home-tour__grid">
      <div>
        <div class="home-head" style="margin-bottom: 22px">
          <p class="home-mono">{{ c('home.indexEyebrow') }}</p>
          <h2 class="home-h2">{{ c('home.pipelineTitle') }}</h2>
        </div>
        <div class="home-tour__steps">
          <div
            v-for="(step, index) in steps"
            :key="step.title"
            class="home-tour__step"
            :class="{ 'home-tour__step--on': activeStep === index }"
          >
            <h3>{{ step.title }}</h3>
            <p>{{ step.body }}</p>
          </div>
        </div>
      </div>

      <div class="home-tour__stage">
        <div class="home-tour__stage-inner">
          <img
            v-for="(shot, index) in shots"
            :key="shot"
            :src="shot"
            alt=""
            :style="{ opacity: activeShot === index ? 1 : 0, transition: 'opacity 320ms var(--st-ease)' }"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/** 产品导览：滚动进度决定左侧步骤高亮与右侧截图，两边共用一个来源，不会错位。 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import dashboardShot from './img/dashboard.webp'
import usageShot from './img/usage.webp'
import keysShot from './img/keys.webp'

const { c } = useSimpleCopy()

const steps = computed(() => [
  { title: c('home.step1t'), body: c('home.step1b') },
  { title: c('home.step2t'), body: c('home.step2b') },
  { title: c('home.step3t'), body: c('home.step3b') },
  { title: c('home.step4t'), body: c('home.step4b') },
])

const shots = [dashboardShot, keysShot, usageShot]
const wrapRef = ref<HTMLElement | null>(null)
const activeStep = ref(0)
/** 截图数量少于步骤数，单独用一份夹取过的下标，避免 index 越界后整块空白 */
const activeShot = computed(() => Math.min(shots.length - 1, activeStep.value))
let raf = 0
let reduced = false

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
  const value = progress()
  activeStep.value = Math.min(steps.value.length - 1, Math.floor(value * steps.value.length))
}

function request(): void {
  if (raf || reduced) return
  raf = requestAnimationFrame(onFrame)
}

onMounted(() => {
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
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
