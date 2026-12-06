<template>
  <section class="home-hero">
    <span class="home-glow" aria-hidden="true"></span>
    <div class="home-wrap">
      <div class="home-hero__copy">
        <p class="home-hero__pill"><b>NEW</b>{{ c('home.pill') }}</p>
        <h1 class="home-display">
          {{ c('home.heroTitle1') }}<br /><em>{{ c('home.heroTitle2') }}</em>
        </h1>
        <p class="home-lead" style="max-width: 52ch">{{ c('home.heroLine') }}</p>
        <div class="home-hero__actions">
          <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">{{ primaryLabel }}</router-link>
          <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
        </div>
      </div>

      <!-- 抽象网关示意图：客户端 → 网关 → 模型，能量沿线路流动（纯 SVG + CSS/SMIL，无截图） -->
      <div class="home-stage" aria-hidden="true">
        <svg class="home-scene" viewBox="0 0 1200 560" fill="none">
          <!-- 线路：客户端 → 网关 -->
          <path class="ln" d="M150 130 C 360 130, 420 280, 560 280" />
          <path class="ln" d="M150 280 H 560" />
          <path class="ln" d="M150 430 C 360 430, 420 280, 560 280" />
          <!-- 线路：网关 → 模型 -->
          <path class="ln" d="M640 280 C 800 280, 840 90, 1050 90" />
          <path class="ln" d="M640 280 C 800 280, 840 220, 1050 220" />
          <path class="ln" d="M640 280 C 800 280, 840 350, 1050 350" />
          <path class="ln" d="M640 280 C 800 280, 840 480, 1050 480" />
          <!-- 流动能量：同一批线路的虚线叠层 -->
          <path class="flow" d="M150 130 C 360 130, 420 280, 560 280" />
          <path class="flow" d="M150 280 H 560" style="animation-delay: -0.7s" />
          <path class="flow" d="M150 430 C 360 430, 420 280, 560 280" style="animation-delay: -1.4s" />
          <path class="flow flow--out" d="M640 280 C 800 280, 840 90, 1050 90" style="animation-delay: -0.3s" />
          <path class="flow flow--out" d="M640 280 C 800 280, 840 220, 1050 220" style="animation-delay: -1.1s" />
          <path class="flow flow--out" d="M640 280 C 800 280, 840 350, 1050 350" style="animation-delay: -1.9s" />
          <path class="flow flow--out" d="M640 280 C 800 280, 840 480, 1050 480" style="animation-delay: -2.6s" />
          <!--  travelling pulses -->
          <circle class="pulse" r="4"><animateMotion dur="3.2s" repeatCount="indefinite" path="M150 280 H 560" /></circle>
          <circle class="pulse" r="4"><animateMotion dur="3.6s" begin="-1.2s" repeatCount="indefinite" path="M640 280 C 800 280, 840 220, 1050 220" /></circle>
          <circle class="pulse" r="4"><animateMotion dur="4s" begin="-2s" repeatCount="indefinite" path="M640 280 C 800 280, 840 350, 1050 350" /></circle>
          <!-- 客户端节点 -->
          <g class="node"><rect x="40" y="104" width="110" height="52" rx="10" /><text x="95" y="135">SDK</text></g>
          <g class="node"><rect x="40" y="254" width="110" height="52" rx="10" /><text x="95" y="285">curl</text></g>
          <g class="node"><rect x="40" y="404" width="110" height="52" rx="10" /><text x="95" y="435">App</text></g>
          <!-- 网关 -->
          <g class="gate">
            <rect x="560" y="240" width="80" height="80" rx="18" />
            <rect class="gate__core" x="584" y="264" width="32" height="32" rx="8" />
            <circle class="gate__ring" cx="600" cy="280" r="58" />
            <circle class="gate__ring gate__ring--2" cx="600" cy="280" r="58" />
          </g>
          <!-- 模型节点 -->
          <g class="node node--model"><rect x="1050" y="64" width="120" height="52" rx="10" /><text x="1110" y="95">GPT</text></g>
          <g class="node node--model"><rect x="1050" y="194" width="120" height="52" rx="10" /><text x="1110" y="225">Claude</text></g>
          <g class="node node--model"><rect x="1050" y="324" width="120" height="52" rx="10" /><text x="1110" y="355">Gemini</text></g>
          <g class="node node--model"><rect x="1050" y="454" width="120" height="52" rx="10" /><text x="1110" y="485">DeepSeek</text></g>
        </svg>
        <span class="home-stage__chip home-stage__chip--a"><i></i>{{ c('home.callKey') }}</span>
        <span class="home-stage__chip home-stage__chip--b"><i></i>{{ c('home.callFail') }}</span>
        <span class="home-stage__chip home-stage__chip--c"><i></i>{{ c('home.callMeter') }}</span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useSimpleCopy } from '@/composables/useSimpleCopy'

defineProps<{ docUrl: string; primaryTarget: string; primaryLabel: string }>()

const { c } = useSimpleCopy()
</script>
