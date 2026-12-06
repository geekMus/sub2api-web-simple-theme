<template>
  <section class="home-section">
    <div class="home-wrap">
      <div class="home-head home-head--center">
        <p class="home-mono">{{ c('home.capsEyebrow') }}</p>
        <h2 class="home-h2">{{ c('home.capsTitle') }}</h2>
        <p class="home-lead" style="text-align: center">{{ c('home.capsLine') }}</p>
      </div>

      <div class="home-bento">
        <article
          v-for="cell in cells"
          :key="cell.title"
          class="home-bento__cell home-reveal"
          :class="cell.span"
          @pointermove="onPointerMove"
        >
          <span class="home-bento__label">{{ cell.label }}</span>
          <h3 class="home-bento__title">{{ cell.title }}</h3>
          <p class="home-bento__text">{{ cell.text }}</p>
          <div v-if="cell.image" class="home-bento__media" :style="{ height: cell.mediaHeight }">
            <img :src="cell.image" alt="" loading="lazy" :style="{ objectPosition: cell.focus }" />
          </div>
          <div v-else class="home-bento__chart">
            <VChart :option="chartOption" autoresize role="img" :aria-label="cell.title" />
          </div>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { use as useECharts } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import VChart from 'vue-echarts'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import keysShot from './img/keys.webp'
import usageShot from './img/usage.webp'

useECharts([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

const { c } = useSimpleCopy()

const cells = computed(() => [
  {
    span: 'home-bento__cell--4',
    label: c('home.bento1k'),
    title: c('home.bento1t'),
    text: c('home.bento1b'),
    image: keysShot,
    mediaHeight: '210px',
    focus: 'top left',
  },
  {
    span: 'home-bento__cell--2',
    label: c('home.bento2k'),
    title: c('home.bento2t'),
    text: c('home.bento2b'),
    image: '',
  },
  {
    span: 'home-bento__cell--2',
    label: c('home.bento3k'),
    title: c('home.bento3t'),
    text: c('home.bento3b'),
    image: usageShot,
    mediaHeight: '170px',
    focus: 'top right',
  },
  {
    span: 'home-bento__cell--4',
    label: c('home.bento4k'),
    title: c('home.bento4t'),
    text: c('home.bento4b'),
    image: '',
  },
])

/** hover 光斑跟随指针：写两个 CSS 变量，不触发重排 */
function onPointerMove(event: PointerEvent): void {
  const el = event.currentTarget as HTMLElement | null
  if (!el) return
  const rect = el.getBoundingClientRect()
  el.style.setProperty('--mx', `${event.clientX - rect.left}px`)
  el.style.setProperty('--my', `${event.clientY - rect.top}px`)
}

const themeTick = ref(0)
let observer: MutationObserver | null = null
onMounted(() => {
  if (typeof MutationObserver === 'undefined') return
  observer = new MutationObserver(() => { themeTick.value++ })
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
})
onUnmounted(() => observer?.disconnect())

const readToken = (name: string, fallback: string): string => {
  void themeTick.value
  if (typeof document === 'undefined') return fallback
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback
}

const chartOption = computed(() => {
  const accent = readToken('--hg-accent', '#7ee0ff')
  return {
    animation: false,
    grid: { left: 0, right: 0, top: 8, bottom: 0, containLabel: false },
    xAxis: { type: 'category', show: false, boundaryGap: false, data: ['1', '2', '3', '4', '5', '6', '7'] },
    yAxis: { type: 'value', show: false },
    series: [
      {
        type: 'line',
        smooth: true,
        symbol: 'none',
        data: [120, 168, 152, 214, 246, 232, 288],
        lineStyle: { width: 2, color: accent },
        areaStyle: { color: accent, opacity: 0.14 },
        emphasis: { scale: false },
      },
    ],
  }
})
</script>
