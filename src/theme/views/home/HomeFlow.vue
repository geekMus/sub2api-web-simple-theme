<template>
  <section ref="wrapRef" class="home-flow">
    <div class="home-wrap home-flow__grid">
      <div class="home-flow__copy">
        <div class="home-head" style="margin-bottom: 26px">
          <p class="home-mono">{{ c('home.indexEyebrow') }}</p>
          <h2 class="home-h2">{{ c('home.pipelineTitle') }}</h2>
        </div>
        <div class="home-flow__steps">
          <div
            v-for="(step, index) in steps"
            :key="step.title"
            class="home-flow__step"
            :class="{ 'home-flow__step--on': activeStep === index }"
          >
            <span class="home-flow__rail" aria-hidden="true">
              <span class="home-flow__rail-fill" :style="{ transform: 'scaleY(' + stepFill(index) + ')' }"></span>
            </span>
            <span class="home-flow__no st-num">{{ String(index + 1).padStart(2, '0') }}</span>
            <h3>{{ step.title }}</h3>
            <p>{{ step.body }}</p>
          </div>
        </div>
        <div class="home-flow__meter" aria-hidden="true">
          <span class="home-flow__meter-fill" :style="{ transform: 'scaleX(' + progress + ')' }"></span>
        </div>
      </div>

      <!-- 抽象场景舞台：随滚动整幅擦除切换，四个场景各自带持续动效 -->
      <div class="home-flow__stage">
        <div
          v-for="(scene, index) in 4"
          :key="scene"
          class="home-flow__scene"
          :class="{ 'home-flow__scene--on': activeStep === index }"
          :style="{ zIndex: index + 1 }"
          aria-hidden="true"
        >
          <!-- 01 统一入口：多路汇聚 -->
          <svg v-if="index === 0" class="home-scene" viewBox="0 0 800 500" fill="none">
            <path class="ln" d="M80 90 C 300 90, 320 250, 470 250" />
            <path class="ln" d="M80 190 C 300 190, 320 250, 470 250" />
            <path class="ln" d="M80 310 C 300 310, 320 250, 470 250" />
            <path class="ln" d="M80 410 C 300 410, 320 250, 470 250" />
            <path class="flow" d="M80 90 C 300 90, 320 250, 470 250" />
            <path class="flow" d="M80 190 C 300 190, 320 250, 470 250" style="animation-delay: -0.8s" />
            <path class="flow" d="M80 310 C 300 310, 320 250, 470 250" style="animation-delay: -1.6s" />
            <path class="flow" d="M80 410 C 300 410, 320 250, 470 250" style="animation-delay: -2.4s" />
            <g class="gate"><rect x="470" y="210" width="80" height="80" rx="18" /><rect class="gate__core" x="494" y="234" width="32" height="32" rx="8" /><circle class="gate__ring" cx="510" cy="250" r="58" /><circle class="gate__ring gate__ring--2" cx="510" cy="250" r="58" /></g>
            <path class="ln" d="M550 250 H 720" />
            <path class="flow flow--out" d="M550 250 H 720" />
            <g class="node"><rect x="640" y="224" width="120" height="52" rx="10" /><text x="700" y="255">base_url</text></g>
          </svg>
          <!-- 02 网关鉴权：密钥进闸，校验通过放行，不合规拒绝 -->
          <svg v-else-if="index === 1" class="home-scene" viewBox="0 0 800 500" fill="none">
            <g class="node"><rect x="60" y="224" width="120" height="52" rx="10" /><text x="120" y="255">sk-***</text></g>
            <path class="ln" d="M180 250 H 360" />
            <path class="flow" d="M180 250 H 360" />
            <g class="gate"><rect x="360" y="210" width="80" height="80" rx="18" /><rect class="gate__core" x="384" y="234" width="32" height="32" rx="8" /><circle class="gate__ring" cx="400" cy="250" r="58" /><circle class="gate__ring gate__ring--2" cx="400" cy="250" r="58" /></g>
            <path class="ln" d="M440 250 C 560 250, 580 150, 680 150" />
            <path class="flow flow--out" d="M440 250 C 560 250, 580 150, 680 150" />
            <path class="ln ln--bad" d="M440 250 C 560 250, 580 350, 680 350" />
            <g class="node"><rect x="640" y="124" width="120" height="52" rx="10" /><text x="700" y="155">200 OK</text></g>
            <g class="node node--bad"><rect x="640" y="324" width="120" height="52" rx="10" /><text x="700" y="355">401</text></g>
            <circle class="pulse" r="4"><animateMotion dur="2.6s" repeatCount="indefinite" path="M180 250 H 360" /></circle>
            <circle class="pulse" r="4"><animateMotion dur="3s" begin="-1s" repeatCount="indefinite" path="M440 250 C 560 250, 580 150, 680 150" /></circle>
          </svg>
          <!-- 03 智能路由：一条上游故障，自动改道 -->
          <svg v-else-if="index === 2" class="home-scene" viewBox="0 0 800 500" fill="none">
            <g class="gate"><rect x="90" y="210" width="80" height="80" rx="18" /><rect class="gate__core" x="114" y="234" width="32" height="32" rx="8" /></g>
            <path class="ln" d="M170 250 C 360 250, 400 100, 620 100" />
            <path class="ln ln--bad" d="M170 250 C 360 250, 400 250, 620 250" />
            <path class="ln" d="M170 250 C 360 250, 400 400, 620 400" />
            <path class="flow flow--out" d="M170 250 C 360 250, 400 100, 620 100" />
            <path class="flow flow--reroute" d="M170 250 C 360 250, 400 400, 620 400" />
            <g class="node"><rect x="620" y="74" width="120" height="52" rx="10" /><text x="680" y="105">A</text></g>
            <g class="node node--bad"><rect x="620" y="224" width="120" height="52" rx="10" /><text x="680" y="255">B</text></g>
            <g class="node"><rect x="620" y="374" width="120" height="52" rx="10" /><text x="680" y="405">C</text></g>
            <circle class="pulse" r="4"><animateMotion dur="2.8s" repeatCount="indefinite" path="M170 250 C 360 250, 400 400, 620 400" /></circle>
          </svg>
          <!-- 04 计量记账：token 流进账本，柱状生长 -->
          <svg v-else-if="index === 3" class="home-scene" viewBox="0 0 800 500" fill="none">
            <path class="ln" d="M80 250 H 380" />
            <path class="flow" d="M80 250 H 380" />
            <circle class="pulse" r="4"><animateMotion dur="2.4s" repeatCount="indefinite" path="M80 250 H 380" /></circle>
            <g class="meter">
              <rect class="meter__bar" x="420" y="330" width="36" height="60" rx="6" />
              <rect class="meter__bar" x="476" y="290" width="36" height="100" rx="6" style="animation-delay: -0.5s" />
              <rect class="meter__bar" x="532" y="240" width="36" height="150" rx="6" style="animation-delay: -1s" />
              <rect class="meter__bar" x="588" y="180" width="36" height="210" rx="6" style="animation-delay: -1.5s" />
              <rect class="meter__bar" x="644" y="120" width="36" height="270" rx="6" style="animation-delay: -2s" />
              <path class="ln" d="M400 400 H 720" />
            </g>
            <g class="node"><rect x="60" y="224" width="120" height="52" rx="10" /><text x="120" y="255">tokens</text></g>
          </svg>
          <!-- 兜底：观测曲线（正常不会渲染到） -->
          <svg v-else class="home-scene" viewBox="0 0 800 500" fill="none">
            <path class="ln" d="M80 400 H 720" />
            <path class="spark" d="M80 360 C 180 340, 220 300, 300 300 S 420 240, 480 220 S 620 150, 720 120" />
          </svg>
          <span class="home-flow__counter home-mono st-num">{{ String(index + 1).padStart(2, '0') }} / 04</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/** 滚动章节：进度驱动左侧步骤与右侧抽象场景的整幅擦除切换（参考 Fountain 的章节式叙事）。 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

const { c } = useSimpleCopy()

const steps = computed(() => [
  { title: c('home.step1t'), body: c('home.step1b') },
  { title: c('home.step2t'), body: c('home.step2b') },
  { title: c('home.step3t'), body: c('home.step3b') },
  { title: c('home.step4t'), body: c('home.step4b') },
])

const wrapRef = ref<HTMLElement | null>(null)
const progress = ref(0)
let raf = 0
let reduced = false

const activeStep = computed(() => Math.min(steps.value.length - 1, Math.floor(progress.value * steps.value.length)))

function stepFill(index: number): number {
  const value = progress.value * steps.value.length - index
  return Math.max(0, Math.min(1, value))
}

function readProgress(): number {
  const wrap = wrapRef.value
  if (!wrap) return 0
  const rect = wrap.getBoundingClientRect()
  const travel = rect.height - window.innerHeight
  if (travel <= 0) return 1
  return Math.min(1, Math.max(0, -rect.top / travel))
}

function onFrame(): void {
  raf = 0
  progress.value = readProgress()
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
