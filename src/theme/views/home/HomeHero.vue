<template>
  <section class="home-hero">
    <span class="home-glow" aria-hidden="true"></span>
    <div class="home-wrap">
      <div class="home-hero__copy">
        <p class="home-hero__pill"><b>NEW</b>{{ c('home.pill') }}</p>
        <h1 class="home-display">
          {{ c('home.heroTitle1') }}<br /><em>{{ c('home.heroTitle2') }}</em>
        </h1>
        <p class="home-lead" style="max-width: 52ch">{{ c('home.heroLine') }}</p>
        <div class="home-hero__actions">
          <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">{{ primaryLabel }}</router-link>
          <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
        </div>
      </div>

      <div class="home-shot">
        <div class="home-shot__frame">
          <div class="home-shot__bar">
            <span class="home-shot__dot"></span>
            <span class="home-shot__dot"></span>
            <span class="home-shot__dot"></span>
            <span class="home-shot__url">{{ c('home.shotUrl') }}</span>
          </div>
          <img :src="dashboardShot" :alt="c('home.shotAlt')" loading="eager" />
        </div>
        <span class="home-shot__glow" aria-hidden="true"></span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import dashboardShot from './img/dashboard.webp'

defineProps<{ docUrl: string; primaryTarget: string; primaryLabel: string }>()

const { c } = useSimpleCopy()
</script>
