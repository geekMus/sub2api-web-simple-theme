<template>
  <section id="caps" class="home-section">
    <div class="home-shell">
      <p class="home-eyebrow home-reveal">{{ c('home.capsEyebrow') }}</p>
      <h2 class="home-h2 home-reveal">{{ c('home.capsTitle') }}</h2>

      <div class="home-caps__list">
        <article v-for="(cap, index) in caps" :key="index" class="home-cap home-reveal" :style="{ '--i': index }">
          <h3 class="home-cap__title">{{ cap.title }}</h3>
          <p class="home-cap__body">{{ cap.body }}</p>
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
  { title: c('home.cap1t'), body: c('home.cap1b') },
  { title: c('home.cap2t'), body: c('home.cap2b') },
  { title: c('home.cap3t'), body: c('home.cap3b') },
  { title: c('home.cap4t'), body: c('home.cap4b') },
  { title: c('home.cap5t'), body: c('home.cap5b') },
])
</script>
