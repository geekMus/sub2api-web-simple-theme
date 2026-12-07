<template>
  <section class="home-steps">
    <div class="home-wrap">
      <div class="home-steps__head home-reveal">
        <p class="home-mono">{{ c('home.stepsEyebrow') }}</p>
        <h2 class="home-h2">{{ c('home.stepsTitle') }}</h2>
      </div>
      <ol class="home-steps__list">
        <li v-for="(s, i) in steps" :key="s.title" class="home-step home-reveal" :style="{ '--i': i }">
          <span class="home-step__no st-num" aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</span>
          <div class="home-step__body">
            <h3>{{ s.title }}</h3>
            <p>{{ s.body }}</p>
          </div>
          <pre v-if="s.code" class="home-step__code"><code>{{ s.code }}</code></pre>
          <div v-else-if="i === 1" class="home-key">
            <div class="home-key__head">
              <span class="home-key__dot"></span>
              <strong class="st-num">sk-sub2api-***</strong>
              <span class="home-key__env">{{ c('home.envProd') }}</span>
            </div>
            <div class="home-key__chips">
              <span>{{ c('home.chipQuota') }} <b class="st-num">¥500</b></span>
              <span>{{ c('home.chipRate') }} <b class="st-num">60/min</b></span>
              <span>{{ c('home.chipGroup') }} <b>{{ c('home.groupStd') }}</b></span>
            </div>
            <div class="home-key__quota"><i></i></div>
          </div>
          <div v-else-if="i === 2" class="home-chan">
            <div class="home-chan__row home-chan__row--a"><i></i><b>{{ c('home.chanA') }}</b><span>OpenAI</span><em class="st-num">128ms</em></div>
            <div class="home-chan__row home-chan__row--b"><i></i><b>{{ c('home.chanB') }}</b><span>{{ c('home.chanTimeout') }}</span><em class="st-num">—</em></div>
            <div class="home-chan__row home-chan__row--c"><i></i><b>{{ c('home.chanC') }}</b><span>{{ c('home.chanTakeover') }}</span><em class="st-num">96ms</em></div>
          </div>
          <div v-else class="home-meter">
            <div class="home-meter__bars" aria-hidden="true">
              <i v-for="(h, k) in [34, 52, 44, 68, 58, 82, 96]" :key="k" :style="{ '--h': h + '%', '--d': k * 0.18 + 's' }"></i>
            </div>
            <div class="home-meter__total">
              <span>{{ c('home.meterMonth') }}</span>
              <strong class="st-num">1,284,392</strong>
              <span>tokens</span>
            </div>
          </div>
        </li>
      </ol>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

const { c } = useSimpleCopy()

/** 用户视角的四步：注册拿密钥 → 改一行接入 → 调用被守护 → 账单对得上 */
const steps = computed(() => [
  { title: c('home.u1t'), body: c('home.u1b'), code: 'from openai import OpenAI\n\nclient = OpenAI(\n    base_url="https://your-gateway/v1",\n    api_key="sk-***",\n)' },
  { title: c('home.u2t'), body: c('home.u2b') },
  { title: c('home.u3t'), body: c('home.u3b') },
  { title: c('home.u4t'), body: c('home.u4b') },
])
</script>
