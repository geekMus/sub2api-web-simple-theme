<template>
  <section class="home-hero">
    <div class="home-wrap home-hero__grid">
      <div class="home-hero__copy">
        <h1 class="home-hero__title">
          {{ c('home.heroTitle1') }}
          <span class="home-hero__grad">{{ c('home.heroTitle2') }}</span>
        </h1>
        <p class="home-hero__sub">{{ c('home.heroLine') }}</p>
        <div class="home-hero__actions">
          <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">{{ primaryLabel }}</router-link>
          <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="home-hero__ghost">
            {{ c('home.ctaDocs') }} <span aria-hidden="true">→</span>
          </a>
        </div>
        <ul class="home-hero__trust">
          <li v-for="t in trust" :key="t">{{ t }}</li>
        </ul>
      </div>

      <!-- 产品预览：骨架窗口 + 彩色光晕 -->
      <div class="home-hero__preview home-reveal">
        <span class="home-hero__blur" aria-hidden="true"></span>
        <div class="home-win">
          <div class="home-win__bar"><i class="r"></i><i class="y"></i><i class="g"></i></div>
          <div class="home-win__head"><b></b><s></s></div>
          <div class="home-win__rows">
            <div v-for="(row, i) in rows" :key="i" class="home-win__row" :style="{ '--d': i * 0.4 + 's' }">
              <i :class="row.dot"></i><b :style="{ width: row.w }"></b><em class="st-num">{{ row.ms }}</em>
            </div>
          </div>
          <div class="home-win__foot"><b></b><s></s><s class="short"></s></div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

defineProps<{ docUrl: string; primaryTarget: string; primaryLabel: string }>()

const { c } = useSimpleCopy()

const trust = computed(() => [c('home.trust1'), c('home.trust2'), c('home.trust3')])
const rows = [
  { dot: 'b', w: '58%', ms: 'gpt-4.1' },
  { dot: 'g', w: '44%', ms: 'claude' },
  { dot: 'o', w: '52%', ms: 'gemini' },
  { dot: 'p', w: '38%', ms: 'deepseek' },
]
</script>
