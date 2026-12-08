<template>
  <div class="gb" aria-hidden="true">
    <span class="gb__grid"></span>
    <span class="gb__beam gb__beam--a"></span>
    <span class="gb__beam gb__beam--b"></span>
    <span class="gb__glow"></span>
  </div>
</template>

<script setup lang="ts">
/**
 * 首屏背景：细网格 + 两束缓慢扫过的光 + 一处弥散辉光。
 *
 * 性能约定（首页滚动卡顿就是这里来的，改动请守住）：
 *   - 只动 transform / opacity，交给合成器，不触发重排；
 *   - 不用 filter: blur：大面积实时模糊每帧都要重新栅格化，滚动时会掉帧。
 *     柔和边缘改用多段渐变实现，视觉接近但零运行时成本；
 *   - 网格位移也不动 background-position（那是逐帧重绘），改成整层 translate。
 */
</script>

<style scoped>
.gb {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  /* 网格与光的颜色全部走主题变量，明暗自动适配 */
  --gb-line: color-mix(in srgb, var(--st-ink) 9%, transparent);
  --gb-line-strong: color-mix(in srgb, var(--st-ink) 15%, transparent);
  --gb-beam: color-mix(in srgb, var(--st-brand) 26%, transparent);
  --gb-glow: color-mix(in srgb, var(--st-brand) 14%, transparent);
}

/* 网格：两层不同疏密的细线，叠加后用径向遮罩淡出边缘，避免生硬边框。
   位移用 transform 走一个格子，视觉与改 background-position 等价但可合成。 */
.gb__grid {
  position: absolute;
  inset: -10%;
  background-image:
    linear-gradient(to right, var(--gb-line) 1px, transparent 1px),
    linear-gradient(to bottom, var(--gb-line) 1px, transparent 1px),
    linear-gradient(to right, var(--gb-line-strong) 1px, transparent 1px),
    linear-gradient(to bottom, var(--gb-line-strong) 1px, transparent 1px);
  background-size: 32px 32px, 32px 32px, 160px 160px, 160px 160px;
  -webkit-mask-image: radial-gradient(ellipse 78% 68% at 50% 42%, #000 0%, #000 38%, transparent 78%);
  mask-image: radial-gradient(ellipse 78% 68% at 50% 42%, #000 0%, #000 38%, transparent 78%);
  will-change: transform;
  animation: gb-drift 34s linear infinite;
}

/* 两束斜向光带：径向渐变本身就是柔和边缘，不再套 blur。 */
.gb__beam {
  position: absolute;
  top: -30%;
  bottom: -30%;
  width: 46%;
  background: radial-gradient(ellipse 50% 50% at 50% 50%, var(--gb-beam), transparent 72%);
  opacity: 0.5;
  will-change: transform;
}
.gb__beam--a {
  left: -10%;
  transform: rotate(14deg);
  animation: gb-sweep-a 26s ease-in-out infinite;
}
.gb__beam--b {
  right: -14%;
  transform: rotate(-12deg);
  opacity: 0.34;
  animation: gb-sweep-b 32s ease-in-out infinite;
}

/* 弥散辉光：radial-gradient 自带柔和过渡，去掉 blur 与 scale（scale 会让栅格缓存失效）。 */
.gb__glow {
  position: absolute;
  left: 50%;
  top: 46%;
  width: min(1200px, 120vw);
  aspect-ratio: 1.6;
  transform: translate(-50%, -50%);
  background: radial-gradient(closest-side, var(--gb-glow), transparent 72%);
  opacity: 0.7;
  will-change: opacity;
  animation: gb-breathe 18s ease-in-out infinite;
}

@keyframes gb-drift {
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(32px, 32px, 0); }
}
@keyframes gb-sweep-a {
  0%, 100% { transform: translate3d(-6%, 0, 0) rotate(14deg); }
  50% { transform: translate3d(46%, 0, 0) rotate(14deg); }
}
@keyframes gb-sweep-b {
  0%, 100% { transform: translate3d(8%, 0, 0) rotate(-12deg); }
  50% { transform: translate3d(-44%, 0, 0) rotate(-12deg); }
}
@keyframes gb-breathe {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 0.78; }
}

/* 深色底上网格与光需要更亮一档才看得见 */
:global(html.dark) .gb {
  --gb-line: color-mix(in srgb, var(--st-ink) 7%, transparent);
  --gb-line-strong: color-mix(in srgb, var(--st-ink) 12%, transparent);
  --gb-beam: color-mix(in srgb, var(--st-brand) 40%, transparent);
  --gb-glow: color-mix(in srgb, var(--st-brand) 22%, transparent);
}

@media (prefers-reduced-motion: reduce) {
  .gb__grid, .gb__beam, .gb__glow { animation: none; will-change: auto; }
}
</style>
