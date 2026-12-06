<template>
  <section class="home-cta">
    <span class="home-glow" aria-hidden="true" style="top: auto; bottom: -260px; opacity: 0.4"></span>
    <div class="home-wrap">
      <h2 class="home-display">{{ c('home.ctaHeadline') }}</h2>
      <p class="home-lead" style="margin: 18px auto 0">{{ c('home.ctaLine') }}</p>
      <div class="home-cta__actions">
        <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">{{ primaryLabel }}</router-link>
        <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
      </div>
      <p class="home-wordmark" aria-hidden="true">{{ siteName }}</p>
    </div>
  </section>

  <footer class="home-footer">
    <div class="home-wrap home-footer__inner">
      <span class="home-mono">{{ siteName }}</span>
      <span class="home-mono">{{ c('home.aiNote') }}</span>
      <span class="home-mono st-num">© {{ year }}</span>
    </div>
  </footer>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from '@/stores'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

defineProps<{ docUrl: string; primaryTarget: string; primaryLabel: string }>()

const { c } = useSimpleCopy()
const appStore = useAppStore()
const siteName = computed(() => appStore.siteName || 'Sub2API')
const year = new Date().getFullYear()
</script>
