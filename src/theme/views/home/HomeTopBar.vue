<template>
  <header class="home-top" :class="{ 'home-top--scrolled': scrolled }">
    <div class="home-shell home-top__inner">
      <BrandMark />
      <nav class="home-top__links" :aria-label="c('home.navLabel')">
        <a href="#models">{{ c('home.navModels') }}</a>
        <a href="#pipeline">{{ c('home.navPipeline') }}</a>
        <a href="#caps">{{ c('home.navCaps') }}</a>
        <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer">{{ c('home.ctaDocs') }}</a>
      </nav>
      <ThemeToggle />
      <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--sm home-top__cta">{{ primaryLabel }}</router-link>
    </div>
  </header>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import BrandMark from '@/theme/components/shell/BrandMark.vue'
import ThemeToggle from '@/theme/components/shell/ThemeToggle.vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

defineProps<{ docUrl: string; primaryTarget: string; primaryLabel: string }>()

const { c } = useSimpleCopy()

/** 滚动后给顶栏加一条分隔线（只切 class，不做测量） */
const scrolled = ref(false)
const onScroll = () => { scrolled.value = window.scrollY > 8 }
onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
</script>
