<template>
  <div class="rca" aria-hidden="true">
    <svg class="rca__svg" viewBox="0 0 360 220" fill="none">
      <defs>
        <filter id="rca-soft-shadow" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="rgba(10, 12, 16, 0.18)" />
        </filter>
        <filter id="rca-lock-shadow" x="-60%" y="-60%" width="220%" height="220%">
          <feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="rgba(10, 12, 16, 0.2)" />
        </filter>
      </defs>

      <!-- 背景光晕与轨道 -->
      <circle cx="180" cy="108" r="94" class="rca__halo" />
      <circle cx="180" cy="108" r="92" class="rca__orbit" />
      <circle cx="180" cy="108" r="68" class="rca__orbit rca__orbit--tight" />
      <path d="M42 68c12-24 42-42 78-46" class="rca__arc" />
      <path d="M278 66c14 20 20 44 18 70" class="rca__arc" />

      <!-- 账户卡片 -->
      <g class="rca__card" transform="rotate(-7 130 108)" filter="url(#rca-soft-shadow)">
        <rect x="38" y="44" width="184" height="128" rx="22" class="rca__card-bg" />
        <circle cx="72" cy="78" r="17" class="rca__avatar-ring" />
        <circle cx="72" cy="73" r="6" class="rca__avatar-head" />
        <path d="M62 87c2-6 6-8 10-8s8 2 10 8" class="rca__avatar-body" />
        <rect x="100" y="64" width="78" height="9" rx="4.5" class="rca__line rca__line--strong" />
        <rect x="100" y="81" width="54" height="7" rx="3.5" class="rca__line" />
        <rect x="58" y="112" width="140" height="7" rx="3.5" class="rca__line" />
        <rect x="58" y="128" width="112" height="7" rx="3.5" class="rca__line" />
        <rect x="58" y="144" width="64" height="7" rx="3.5" class="rca__line rca__line--faint" />
        <rect x="164" y="50" width="44" height="18" rx="9" class="rca__status" />
        <circle cx="174" cy="59" r="3" class="rca__status-dot" />
        <rect x="182" y="56" width="18" height="5" rx="2.5" class="rca__status-line" />
      </g>

      <!-- 锁 -->
      <g transform="translate(258 126)">
        <g class="rca__lock" filter="url(#rca-lock-shadow)">
          <circle cx="0" cy="0" r="52" class="rca__lock-halo" />
          <circle cx="0" cy="0" r="43" class="rca__lock-ring" />
          <path d="M-14 -15v-8a14 14 0 0128 0v8" class="rca__shackle" />
          <rect x="-24" y="-14" width="48" height="38" rx="13" class="rca__lock-body" />
          <circle cx="0" cy="3" r="3.4" class="rca__keyhole" />
          <path d="M0 7v10" class="rca__keyhole" stroke-linecap="round" />
        </g>
      </g>

      <!-- 漂浮小标签 -->
      <g class="rca__chip rca__chip--a">
        <rect x="18" y="161" width="62" height="32" rx="10" class="rca__chip-bg" />
        <circle cx="34" cy="177" r="5" class="rca__chip-dot" />
        <rect x="45" y="171" width="24" height="5" rx="2.5" class="rca__chip-line" />
        <rect x="45" y="181" width="16" height="4" rx="2" class="rca__chip-line rca__chip-line--faint" />
      </g>
      <g class="rca__chip rca__chip--b">
        <rect x="298" y="38" width="44" height="30" rx="9" class="rca__chip-bg" />
        <path d="M310 56l4-4 4 4 8-8" class="rca__chip-check" />
      </g>

      <circle cx="318" cy="96" r="3" class="rca__spark" />
      <circle cx="34" cy="122" r="2.5" class="rca__spark rca__spark--faint" />
      <circle cx="278" cy="196" r="2" class="rca__spark" />
    </svg>
  </div>
</template>

<style scoped>
.rca {
  display: flex;
  justify-content: center;
  width: 100%;
}
.rca__svg {
  width: min(100%, 360px);
  height: auto;
  overflow: visible;
}
.rca__halo { fill: var(--st-brand-soft); opacity: 0.75; }
.rca__orbit { fill: none; stroke: var(--st-line-2); stroke-width: 1; stroke-dasharray: 3 7; opacity: 0.65; }
.rca__orbit--tight { opacity: 0.45; }
.rca__arc { fill: none; stroke: var(--st-line-2); stroke-width: 1; stroke-dasharray: 2 8; opacity: 0.5; }

.rca__card-bg { fill: var(--st-bg); stroke: var(--st-line-2); stroke-width: 1.2; }
.rca__avatar-ring { fill: var(--st-brand-soft); stroke: var(--st-brand-line); stroke-width: 1; }
.rca__avatar-head { fill: var(--st-brand-text); }
.rca__avatar-body { fill: none; stroke: var(--st-brand-text); stroke-width: 2; stroke-linecap: round; }
.rca__line { fill: var(--st-line); }
.rca__line--strong { fill: var(--st-ink-2); opacity: 0.55; }
.rca__line--faint { opacity: 0.55; }
.rca__status { fill: var(--st-bg-soft); stroke: var(--st-line); stroke-width: 1; }
.rca__status-dot { fill: var(--st-brand-text); }
.rca__status-line { fill: var(--st-ink-3); opacity: 0.55; }

.rca__lock { animation: rca-float 6s cubic-bezier(0.2, 0.8, 0.2, 1) infinite; transform-box: fill-box; transform-origin: center; }
.rca__lock-halo { fill: var(--st-brand-soft); }
.rca__lock-ring { fill: var(--st-bg); stroke: var(--st-line-2); stroke-width: 1.2; }
.rca__shackle { fill: none; stroke: var(--st-brand-text); stroke-width: 3.2; stroke-linecap: round; }
.rca__lock-body { fill: var(--st-brand); stroke: color-mix(in srgb, var(--st-brand) 70%, var(--st-ink)); stroke-width: 1.2; }
.rca__keyhole { fill: var(--st-brand-ink); stroke: var(--st-brand-ink); stroke-width: 2; }

.rca__chip { animation: rca-float 7s cubic-bezier(0.2, 0.8, 0.2, 1) infinite; transform-box: fill-box; transform-origin: center; }
.rca__chip--b { animation-delay: -2.5s; }
.rca__chip-bg { fill: var(--st-bg); stroke: var(--st-line); stroke-width: 1; }
.rca__chip-dot { fill: var(--st-brand); }
.rca__chip-line { fill: var(--st-line-2); }
.rca__chip-line--faint { opacity: 0.6; }
.rca__chip-check { fill: none; stroke: var(--st-brand-text); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.rca__spark { fill: var(--st-brand); opacity: 0.55; }
.rca__spark--faint { fill: var(--st-line-2); opacity: 0.8; }

@keyframes rca-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-4px); }
}

@media (prefers-reduced-motion: reduce) {
  .rca__lock, .rca__chip { animation: none; }
}
</style>
