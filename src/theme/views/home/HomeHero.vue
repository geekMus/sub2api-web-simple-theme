<template>
  <section class="home-hero">
    <div class="home-hero__media" aria-hidden="true">
      <video
        v-if="videoReady"
        :src="videoSrc"
        :poster="posterSrc"
        autoplay
        muted
        loop
        playsinline
        preload="metadata"
      />
      <img v-else :src="posterSrc" alt="" />
      <span class="home-hero__scrim"></span>
    </div>

    <div class="home-shell home-hero__inner">
      <h1 class="home-hero__title home-reveal">
        {{ c('home.heroTitle1') }}<br /><em>{{ c('home.heroTitle2') }}</em>
      </h1>
      <p class="home-hero__line home-reveal">{{ c('home.heroLine') }}</p>
      <div class="home-hero__cta home-reveal">
        <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">{{ primaryLabel }}</router-link>
        <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

defineProps<{ docUrl: string; primaryTarget: string; primaryLabel: string }>()

const { c } = useSimpleCopy()

const videoSrc = '/home/hero.mp4'
const posterSrc = '/home/hero-poster.webp'
/** 视频不可用或系统「减少动效」时退回静帧 */
const videoReady = ref(false)

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const probe = document.createElement('video')
  probe.muted = true
  probe.preload = 'metadata'
  probe.src = videoSrc
  probe.addEventListener('loadeddata', () => { videoReady.value = true }, { once: true })
  probe.addEventListener('error', () => { videoReady.value = false }, { once: true })
})
</script>
