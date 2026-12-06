<template>
  <section id="caps" class="home-section">
    <div class="home-shell">
      <p class="home-eyebrow home-reveal">{{ c('home.capsEyebrow') }}</p>
      <h2 class="home-h2 home-reveal">{{ c('home.capsTitle') }}</h2>

      <div class="home-caps__list">
        <article v-for="cap in caps" :key="cap.title" class="home-cap home-reveal">
          <div class="home-cap__media">
            <img :src="cap.image" :alt="''" loading="lazy" />
          </div>
          <div class="home-cap__body">
            <h3 class="home-cap__title">{{ cap.title }}</h3>
            <p class="home-cap__text">{{ cap.text }}</p>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

const { c } = useSimpleCopy()

const caps = computed(() => [
  { title: c('home.cap1t'), text: c('home.cap1b'), image: '/home/cap-keys.webp' },
  { title: c('home.cap2t'), text: c('home.cap2b'), image: '/home/cap-quota.webp' },
  { title: c('home.cap3t'), text: c('home.cap3b'), image: '/home/cap-channels.webp' },
])
</script>
