<template>
  <section id="pipeline" class="home-pipeline">
    <div class="home-pipeline__bg" aria-hidden="true">
      <img src="/home/cap-channels.webp" alt="" loading="lazy" />
    </div>

    <div class="home-pipeline__sticky">
      <div class="home-shell">
        <p class="home-eyebrow home-reveal">{{ c('home.pipelineEyebrow') }}</p>
        <h2 class="home-h2 home-reveal">{{ c('home.pipelineTitle') }}</h2>
        <p class="home-lead home-reveal">{{ c('home.pipelineLine') }}</p>

        <div class="home-pipeline__bar" aria-hidden="true">
          <div class="home-pipeline__bar-fill"></div>
        </div>

        <div class="home-pipeline__steps">
          <article v-for="(step, index) in steps" :key="index" class="home-step">
            <p class="home-step__index st-num">0{{ index + 1 }}</p>
            <h3 class="home-step__title">{{ step.title }}</h3>
            <p class="home-step__body">{{ step.body }}</p>
          </article>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

const { c } = useSimpleCopy()

const steps = computed(() => [
  { title: c('home.step1t'), body: c('home.step1b') },
  { title: c('home.step2t'), body: c('home.step2b') },
  { title: c('home.step3t'), body: c('home.step3b') },
  { title: c('home.step4t'), body: c('home.step4b') },
])
</script>
