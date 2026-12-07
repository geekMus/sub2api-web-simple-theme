<template>
  <section class="home-cta">
    <div class="home-wrap">
      <h2 class="home-cta__title home-reveal">{{ c('home.ctaHeadline') }}</h2>
      <p class="home-cta__sub home-reveal">{{ c('home.ctaLine') }}</p>
      <div class="home-cta__actions home-reveal">
        <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">{{ primaryLabel }}</router-link>
        <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
      </div>
    </div>
  </section>

  <!-- 页脚：镂空字标只露上半截（下半沉到页面底边之外被裁掉），版权叠在露出的部分上 -->
  <footer class="home-footer">
    <span class="home-footer__mark" aria-hidden="true">
      <span class="home-wordmark">{{ siteName }}</span>
    </span>
    <p class="home-footer__copy st-num">© {{ year }} {{ siteName }}</p>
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
