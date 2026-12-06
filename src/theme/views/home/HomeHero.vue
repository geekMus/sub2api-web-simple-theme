<template>
  <section class="home-hero">
    <div class="home-hero__bg" aria-hidden="true">
      <span class="home-hero__glow home-hero__glow--a"></span>
      <span class="home-hero__glow home-hero__glow--b"></span>
      <span class="home-hero__mesh"></span>
    </div>

    <div class="home-shell home-hero__grid">
      <div class="home-hero__copy">
        <h1 class="home-hero__title home-reveal">
          {{ c('home.heroTitle1') }}<br /><em>{{ c('home.heroTitle2') }}</em>
        </h1>
        <p class="home-hero__line home-reveal">{{ c('home.heroLine') }}</p>
        <div class="home-hero__cta home-reveal">
          <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">{{ primaryLabel }}</router-link>
          <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
        </div>
        <dl class="home-hero__stats home-reveal">
          <div><dt class="st-num">{{ protocols }}</dt><dd>{{ c('home.statProtocols') }}</dd></div>
          <div><dt class="st-num">0</dt><dd>{{ c('home.statCode') }}</dd></div>
          <div><dt class="st-num">{{ bills }}</dt><dd>{{ c('home.statBill') }}</dd></div>
        </dl>
        <p class="home-hero__hint home-reveal">{{ c('home.heroHint') }}</p>
      </div>

      <div class="home-hero__art home-reveal">
        <TerminalArt />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import TerminalArt from '@/theme/components/shell/art/TerminalArt.vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

defineProps<{ docUrl: string; primaryTarget: string; primaryLabel: string }>()

const { c } = useSimpleCopy()

/** 三个数字入场时滚动到目标值；减少动效时直接给最终值 */
const protocols = ref(0)
const bills = ref(0)
let frame = 0

onMounted(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) {
    protocols.value = 3
    bills.value = 1
    return
  }
  const start = performance.now()
  const duration = 900
  const tick = (now: number) => {
    const progress = Math.min(1, (now - start) / duration)
    const eased = 1 - Math.pow(1 - progress, 3)
    protocols.value = Math.round(3 * eased)
    bills.value = Math.round(1 * eased)
    if (progress < 1) frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
})
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>
