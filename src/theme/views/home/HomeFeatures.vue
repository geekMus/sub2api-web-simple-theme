<template>
  <section class="home-feats">
    <div class="home-wrap">
      <div class="home-feats__head home-reveal">
        <h2 class="home-h2">{{ c('home.featsTitle') }}</h2>
        <p class="home-feats__sub">{{ c('home.featsSub') }}</p>
      </div>
      <div class="home-feats__grid">
        <article v-for="(f, i) in feats" :key="f.title" class="home-feat home-reveal">
          <span class="home-feat__icon" :class="'home-feat__icon--' + i" aria-hidden="true">
            <svg v-if="i === 0" viewBox="0 0 24 24" fill="none"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg>
            <svg v-else-if="i === 1" viewBox="0 0 24 24" fill="none"><circle cx="8" cy="15" r="4" stroke="currentColor" stroke-width="1.8" /><path d="m11 12 8-8m-3 3 3 3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
            <svg v-else viewBox="0 0 24 24" fill="none"><path d="M4 20V10m6 10V4m6 16v-7m4 7H2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
          </span>
          <h3>{{ f.title }}</h3>
          <p>{{ f.body }}</p>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

const { c } = useSimpleCopy()
const feats = computed(() => [
  { title: c('home.feat1t'), body: c('home.feat1b') },
  { title: c('home.feat2t'), body: c('home.feat2b') },
  { title: c('home.feat3t'), body: c('home.feat3b') },
])
</script>
