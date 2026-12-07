<template>
  <section class="home-hero">
    <span class="home-glow" aria-hidden="true"></span>
    <div class="home-wrap home-hero__in">
      <div class="home-hero__copy">
        <p class="home-hero__pill"><b>NEW</b>{{ c('home.pill') }}</p>
        <h1 class="home-hero__title">
          <span>{{ c('home.heroTitle1') }}</span>
          <em>{{ c('home.heroTitle2') }}</em>
        </h1>
        <p class="home-lead">{{ c('home.heroLine') }}</p>
        <div class="home-hero__actions">
          <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">{{ primaryLabel }}</router-link>
          <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
        </div>
      </div>

      <!-- 请求管线：真实 HTML 文本（手机上也可读），粗线条 + 行进脉冲 -->
      <div class="home-pipe" aria-hidden="true">
        <div class="home-pipe__cell">
          <span class="home-pipe__tag st-num">01</span>
          <strong>{{ c('home.pipeYou') }}</strong>
          <code>base_url → gateway</code>
        </div>
        <div class="home-pipe__link"><i></i></div>
        <div class="home-pipe__cell home-pipe__cell--gate">
          <span class="home-pipe__tag st-num">02</span>
          <strong>Sub2API</strong>
          <code>auth · route · meter</code>
        </div>
        <div class="home-pipe__link home-pipe__link--out"><i></i></div>
        <div class="home-pipe__cell">
          <span class="home-pipe__tag st-num">03</span>
          <strong>{{ c('home.pipeModels') }}</strong>
          <code>GPT · Claude · Gemini</code>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useSimpleCopy } from '@/composables/useSimpleCopy'

defineProps<{ docUrl: string; primaryTarget: string; primaryLabel: string }>()

const { c } = useSimpleCopy()
</script>
