<template>
  <div class="home-chapters">
    <section v-for="(ch, index) in chapters" :key="ch.title" class="home-chapter">
      <div class="home-wrap home-chapter__in">
        <div class="home-chapter__copy home-reveal">
          <span class="home-chapter__no st-num" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
          <p class="home-mono">{{ ch.kicker }}</p>
          <h2 class="home-chapter__title">{{ ch.title }}</h2>
          <p class="home-lead">{{ ch.body }}</p>
        </div>

        <div class="home-chapter__visual home-reveal">
          <!-- 01 统一入口：终端卡片，代码逐行亮起 + 光标闪烁 -->
          <div v-if="index === 0" class="home-term">
            <div class="home-term__bar"><i></i><i></i><i></i><span>python</span></div>
            <pre class="home-term__code"><code><span class="home-term__ln" style="--i:0"><em>from</em> openai <em>import</em> OpenAI</span><span class="home-term__ln" style="--i:1">client = OpenAI(</span><span class="home-term__ln" style="--i:2">    base_url=<b>"https://your-gateway/v1"</b>,</span><span class="home-term__ln" style="--i:3">    api_key=<b>"sk-***"</b>)</span><span class="home-term__ln home-term__ln--cursor" style="--i:4">▍</span></code></pre>
            <span class="home-term__ok st-num">200 OK</span>
          </div>

          <!-- 02 密钥与限额：密钥卡 + 额度条 -->
          <div v-else-if="index === 1" class="home-key">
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

          <!-- 03 自动容灾：渠道列表，B 故障、C 接管（循环演示） -->
          <div v-else-if="index === 2" class="home-chan">
            <div class="home-chan__row home-chan__row--a">
              <i></i><b>{{ c('home.chanA') }}</b><span>OpenAI</span><em class="st-num">128ms</em>
            </div>
            <div class="home-chan__row home-chan__row--b">
              <i></i><b>{{ c('home.chanB') }}</b><span>{{ c('home.chanTimeout') }}</span><em class="st-num">—</em>
            </div>
            <div class="home-chan__row home-chan__row--c">
              <i></i><b>{{ c('home.chanC') }}</b><span>{{ c('home.chanTakeover') }}</span><em class="st-num">96ms</em>
            </div>
          </div>

          <!-- 04 计量记账：柱状图 + 大数字 -->
          <div v-else class="home-meter">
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
/** 四个整屏章节：每章一个大编号 + 一个粗线条 HTML 视觉，进入视口时揭示，内部持续微动效。 */
import { computed } from 'vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

const { c } = useSimpleCopy()

const chapters = computed(() => [
  { kicker: c('home.step1t'), title: c('home.ch1Title'), body: c('home.step1b') },
  { kicker: c('home.step2t'), title: c('home.ch2Title'), body: c('home.step2b') },
  { kicker: c('home.step3t'), title: c('home.ch3Title'), body: c('home.step3b') },
  { kicker: c('home.step4t'), title: c('home.ch4Title'), body: c('home.step4b') },
])
</script>
