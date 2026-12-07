<template>
  <div>
    <!-- 01 密钥与限额：左文案右卡片 -->
    <section class="home-split">
      <div class="home-wrap home-split__grid">
        <div class="home-split__copy home-reveal">
          <p class="home-split__eyebrow"><i class="g"></i>{{ c('home.step2t') }}</p>
          <h2 class="home-h2">{{ c('home.ch2Title') }}</h2>
          <p class="home-split__sub">{{ c('home.step2b') }}</p>
          <div class="home-split__points">
            <div><h3>{{ c('home.pt1t') }}</h3><p>{{ c('home.pt1b') }}</p></div>
            <div><h3>{{ c('home.pt2t') }}</h3><p>{{ c('home.pt2b') }}</p></div>
          </div>
        </div>
        <div class="home-split__visual home-reveal">
          <div class="home-key">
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
            <div class="home-key__foot st-num">¥310 / ¥500</div>
          </div>
        </div>
      </div>
    </section>

    <!-- 02 自动容灾：左卡片右文案 -->
    <section class="home-split home-split--alt">
      <div class="home-wrap home-split__grid">
        <div class="home-split__copy home-reveal">
          <p class="home-split__eyebrow"><i class="y"></i>{{ c('home.step3t') }}</p>
          <h2 class="home-h2">{{ c('home.ch3Title') }}</h2>
          <p class="home-split__sub">{{ c('home.step3b') }}</p>
          <div class="home-split__points">
            <div><h3>{{ c('home.pt3t') }}</h3><p>{{ c('home.pt3b') }}</p></div>
            <div><h3>{{ c('home.pt4t') }}</h3><p>{{ c('home.pt4b') }}</p></div>
          </div>
        </div>
        <div class="home-split__visual home-reveal">
          <div class="home-chan">
            <div class="home-chan__row home-chan__row--a"><i></i><b>{{ c('home.chanA') }}</b><span>OpenAI</span><em class="st-num">128ms</em></div>
            <div class="home-chan__row home-chan__row--b"><i></i><b>{{ c('home.chanB') }}</b><span>{{ c('home.chanTimeout') }}</span><em class="st-num">—</em></div>
            <div class="home-chan__row home-chan__row--c"><i></i><b>{{ c('home.chanC') }}</b><span>{{ c('home.chanTakeover') }}</span><em class="st-num">96ms</em></div>
          </div>
        </div>
      </div>
    </section>

    <!-- 03 计量记账：左文案右图表 -->
    <section class="home-split">
      <div class="home-wrap home-split__grid">
        <div class="home-split__copy home-reveal">
          <p class="home-split__eyebrow"><i class="b"></i>{{ c('home.step4t') }}</p>
          <h2 class="home-h2">{{ c('home.ch4Title') }}</h2>
          <p class="home-split__sub">{{ c('home.step4b') }}</p>
          <div class="home-split__points">
            <div><h3>{{ c('home.pt5t') }}</h3><p>{{ c('home.pt5b') }}</p></div>
            <div><h3>{{ c('home.pt6t') }}</h3><p>{{ c('home.pt6b') }}</p></div>
          </div>
        </div>
        <div class="home-split__visual home-reveal">
          <div class="home-meter">
            <div class="home-meter__bars" aria-hidden="true">
              <i v-for="(h, i) in [34, 52, 44, 68, 58, 82, 96]" :key="i" :style="{ '--h': h + '%', '--d': i * 0.18 + 's' }"></i>
            </div>
            <div class="home-meter__total">
              <span>{{ c('home.meterMonth') }}</span>
              <strong class="st-num">1,284,392</strong>
              <span>tokens</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useSimpleCopy } from '@/composables/useSimpleCopy'

const { c } = useSimpleCopy()
</script>
