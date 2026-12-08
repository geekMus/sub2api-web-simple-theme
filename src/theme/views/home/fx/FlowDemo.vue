<template>
  <div class="flow">
    <svg class="flow__svg" viewBox="0 0 600 380" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="flow-edge" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="var(--st-brand)" stop-opacity="0.15" />
          <stop offset="100%" stop-color="var(--st-brand)" stop-opacity="0.55" />
        </linearGradient>
        <filter id="flow-glow" x="-120%" y="-120%" width="340%" height="340%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      <!-- 连线：Vue Flow 的 animated 边做法（dasharray + 位移动画） -->
      <g class="flow__edges">
        <path class="flow__edge" d="M128 190 H248" />
        <path class="flow__edge" d="M368 165 C 430 165, 440 96, 486 96" />
        <path class="flow__edge" d="M368 190 H 486" />
        <path class="flow__edge" d="M368 215 C 430 215, 440 284, 486 284" />
      </g>

      <!-- 去程光点：用户 → 网关 → 上游 -->
      <g v-if="!reduce" class="flow__packets">
        <circle v-for="(p, i) in outbound" :key="'o' + i" r="3.5" class="flow__packet" filter="url(#flow-glow)">
          <animateMotion :dur="p.dur" :begin="p.begin" repeatCount="indefinite" :path="p.path" />
        </circle>
        <circle v-for="(p, i) in inbound" :key="'i' + i" r="3" class="flow__packet flow__packet--back">
          <animateMotion :dur="p.dur" :begin="p.begin" repeatCount="indefinite" :path="p.path" />
        </circle>
      </g>

      <!-- 用户节点 -->
      <g class="flow__node">
        <rect x="24" y="150" width="104" height="80" rx="16" />
        <rect x="48" y="168" width="56" height="36" rx="6" class="flow__node-ico" />
        <path d="M56 176h28M56 184h20M56 192h24" class="flow__node-glyph" />
        <text x="76" y="252" class="flow__label">{{ userLabel }}</text>
      </g>

      <!-- 网关节点（中心）：呼吸光环 + 核心 -->
      <g class="flow__gate">
        <circle cx="308" cy="190" r="76" class="flow__ring flow__ring--1" />
        <circle cx="308" cy="190" r="76" class="flow__ring flow__ring--2" />
        <rect x="248" y="130" width="120" height="120" rx="26" class="flow__gate-box" />
        <rect x="286" y="168" width="44" height="44" rx="12" class="flow__gate-core" />
        <text x="308" y="278" class="flow__label flow__label--strong">{{ siteName }}</text>
      </g>

      <!-- 上游节点（三路） -->
      <g v-for="(u, i) in upstreams" :key="'u' + i" class="flow__node flow__node--up">
        <circle :cx="512" :cy="u.cy" r="22" />
        <circle :cx="512" :cy="u.cy" r="7" class="flow__up-core" :style="{ animationDelay: i * 0.4 + 's' }" />
      </g>
      <text x="512" y="340" class="flow__label">{{ upLabel }}</text>
      <text x="512" y="358" class="flow__sublabel">harness</text>

      <!-- 浮动小标签 -->
      <g class="flow__chip" v-if="!reduce">
        <rect x="150" y="150" width="62" height="22" rx="11" />
        <text x="181" y="165">sk-***</text>
      </g>
      <g class="flow__chip flow__chip--ok" v-if="!reduce">
        <rect x="300" y="300" width="70" height="22" rx="11" />
        <text x="335" y="315">200 OK</text>
      </g>
    </svg>
  </div>
</template>

<script setup lang="ts">
/**
 * 请求流向图：用户 → 本站 → 上游 harness。
 * 连线动效参考 Vue Flow（React Flow 的 Vue 版）的 animated 边：dasharray + dashoffset 位移；
 * 光点沿路径移动用 SMIL animateMotion，无需 JS 循环。
 */
import { computed, onMounted, ref } from 'vue'

const props = defineProps<{ siteName: string; userLabel: string; upLabel: string }>()

const reduce = ref(false)
onMounted(() => {
  reduce.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
})

const upstreams = [{ cy: 96 }, { cy: 190 }, { cy: 284 }]

const outbound = computed(() => [
  { path: 'M128 190 H248', dur: '2.2s', begin: '0s' },
  { path: 'M368 165 C 430 165, 440 96, 486 96', dur: '2.6s', begin: '0.5s' },
  { path: 'M368 190 H 486', dur: '2.4s', begin: '0s' },
  { path: 'M368 215 C 430 215, 440 284, 486 284', dur: '2.8s', begin: '1s' },
  { path: 'M128 190 H248', dur: '2.2s', begin: '1.1s' },
])

const inbound = computed(() => [
  { path: 'M486 190 H 368', dur: '3s', begin: '0.6s' },
  { path: 'M486 96 C 440 96, 430 165, 368 165', dur: '3.4s', begin: '1.4s' },
  { path: 'M248 190 H128', dur: '3.2s', begin: '1.9s' },
])

const userLabel = computed(() => props.userLabel)
const upLabel = computed(() => props.upLabel)
const siteName = computed(() => props.siteName)
</script>

<style scoped>
.flow { position: relative; width: 100%; }
.flow__svg { display: block; width: 100%; height: auto; }

/* 连线：虚线位移 */
.flow__edge {
  stroke: url(#flow-edge);
  stroke-width: 1.6;
  stroke-dasharray: 5 7;
  animation: flow-dash 1.1s linear infinite;
}
@keyframes flow-dash { to { stroke-dashoffset: -12; } }

.flow__packet { fill: var(--st-brand-text); }
.flow__packet--back { fill: var(--st-brand); opacity: 0.75; }

/* 节点 */
.flow__node rect, .flow__node circle {
  fill: var(--st-bg);
  stroke: var(--st-line);
  stroke-width: 1.4;
}
.flow__node-ico { fill: none !important; stroke: var(--st-line) !important; }
.flow__node-glyph { stroke: var(--st-ink-3); stroke-width: 1.6; stroke-linecap: round; }
.flow__label {
  font-family: var(--st-font-mono);
  font-size: 12px;
  fill: var(--st-ink-3);
  text-anchor: middle;
}
.flow__label--strong { fill: var(--st-ink); font-weight: 600; }
.flow__sublabel { font-family: var(--st-font-mono); font-size: 10px; fill: var(--st-ink-3); text-anchor: middle; letter-spacing: 0.08em; }

/* 网关：核心呼吸 + 扩散光环 */
.flow__gate-box {
  fill: color-mix(in srgb, var(--st-bg) 92%, var(--st-brand));
  stroke: color-mix(in srgb, var(--st-brand) 55%, var(--st-line));
  stroke-width: 1.6;
}
.flow__gate-core {
  fill: var(--st-brand-text);
  animation: flow-core 2.6s var(--st-ease) infinite;
  transform-origin: 308px 190px;
}
@keyframes flow-core { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.72; transform: scale(0.86); } }
.flow__ring {
  fill: none;
  stroke: color-mix(in srgb, var(--st-brand) 45%, transparent);
  stroke-width: 1;
  transform-origin: 308px 190px;
  animation: flow-ring 3.4s var(--st-ease) infinite;
}
.flow__ring--2 { animation-delay: -1.7s; }
@keyframes flow-ring { 0% { transform: scale(0.62); opacity: 0.9; } 100% { transform: scale(1.35); opacity: 0; } }

/* 上游核心点 */
.flow__up-core { fill: var(--st-brand); stroke: none !important; animation: flow-up 2.4s var(--st-ease) infinite; transform-box: fill-box; transform-origin: center; }
@keyframes flow-up { 0%, 100% { opacity: 0.55; transform: scale(0.85); } 50% { opacity: 1; transform: scale(1.15); } }

/* 浮动标签 */
.flow__chip rect { fill: color-mix(in srgb, var(--st-bg) 88%, transparent); stroke: var(--st-line); stroke-width: 1; }
.flow__chip text { font-family: var(--st-font-mono); font-size: 10px; fill: var(--st-ink-3); text-anchor: middle; }
.flow__chip--ok rect { stroke: color-mix(in srgb, #22c55e 45%, var(--st-line)); }
.flow__chip--ok text { fill: #22c55e; }

@media (prefers-reduced-motion: reduce) {
  .flow__edge { animation: none; }
  .flow__gate-core, .flow__ring, .flow__up-core { animation: none; }
  .flow__ring { opacity: 0.35; }
}
</style>
