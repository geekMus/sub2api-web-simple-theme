<template>
  <section class="home-section">
    <div class="home-shell">
      <p class="home-eyebrow home-reveal">{{ c('home.metricsEyebrow') }}</p>
      <h2 class="home-h2 home-reveal">{{ c('home.metricsTitle') }}</h2>
      <p class="home-lead home-reveal">{{ c('home.metricsLine') }}</p>

      <div class="home-metrics__grid">
        <div class="home-metrics__chart home-reveal">
          <div class="home-metrics__chart-body">
            <VChart :option="option" autoresize role="img" :aria-label="c('home.metricsTitle')" />
          </div>
          <p class="home-metrics__caption">{{ c('home.chartCaption') }}</p>
        </div>

        <div class="home-metrics__list">
          <article v-for="(metric, index) in metrics" :key="index" class="home-metric home-reveal">
            <h3 class="home-metric__title">{{ metric.title }}</h3>
            <p class="home-metric__body">{{ metric.body }}</p>
          </article>
        </div>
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

useECharts([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

const { c } = useSimpleCopy()

const metrics = computed(() => [
  { title: c('home.metric1t'), body: c('home.metric1b') },
  { title: c('home.metric2t'), body: c('home.metric2b') },
  { title: c('home.metric3t'), body: c('home.metric3b') },
])

/** 示意数据：只表达趋势形状，不对应真实用量 */
const days = ['12-01', '12-02', '12-03', '12-04', '12-05', '12-06', '12-07']
const values = [120, 168, 152, 214, 246, 232, 288]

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

const option = computed(() => {
  const line = readToken('--st-line', '#e6e6e8')
  const ink3 = readToken('--st-ink-3', '#8a8b92')
  const brand = readToken('--st-chart-1', '#c9f24a')
  const brandSoft = readToken('--st-chart-1-soft', 'rgba(201,242,74,0.16)')
  const bg = readToken('--st-bg', '#ffffff')
  const ink = readToken('--st-ink', '#060607')
  return {
    grid: { left: 4, right: 8, top: 12, bottom: 4, containLabel: true },
    tooltip: {
      trigger: 'axis',
      backgroundColor: bg,
      borderColor: line,
      textStyle: { color: ink, fontSize: 12 },
    },
    xAxis: {
      type: 'category',
      data: days,
      axisLine: { lineStyle: { color: line } },
      axisTick: { show: false },
      axisLabel: { color: ink3, fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: line } },
      axisLabel: { color: ink3, fontSize: 11 },
    },
    series: [
      {
        type: 'line',
        smooth: true,
        symbol: 'none',
        data: values,
        lineStyle: { width: 2, color: brand },
        itemStyle: { color: brand },
        areaStyle: { color: brandSoft },
      },
    ],
  }
})
</script>
