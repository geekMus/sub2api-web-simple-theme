<template>
  <section class="home-cta">
    <div class="home-shell">
      <h2 class="home-h2 home-reveal">{{ c('home.ctaHeadline') }}</h2>
      <p class="home-lead home-reveal home-cta__lead">{{ c('home.ctaLine') }}</p>
      <div class="home-cta__actions home-reveal">
        <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">{{ primaryLabel }}</router-link>
        <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
      </div>
    </div>
  </section>

  <footer class="home-footer">
    <div class="home-shell home-footer__inner">
      <span>{{ siteName }}</span>
      <span class="home-footer__note">{{ c('home.aiNote') }}</span>
      <span class="st-num">© {{ year }}</span>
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
