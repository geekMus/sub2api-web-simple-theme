<template>
  <!-- 路由切换后的过渡骨架：只求「立刻有内容」，不模拟具体页面布局。 -->
  <div class="pskel" aria-hidden="true">
    <div class="pskel__head">
      <span class="st-skeleton pskel__title"></span>
      <span class="st-skeleton pskel__desc"></span>
    </div>
    <div class="pskel__cards">
      <div v-for="i in 4" :key="i" class="st-card st-card--pad pskel__card">
        <span class="st-skeleton pskel__label"></span>
        <span class="st-skeleton pskel__value"></span>
      </div>
    </div>
    <div class="st-card st-card--pad pskel__block">
      <span class="st-skeleton pskel__line"></span>
      <span class="st-skeleton pskel__line pskel__line--short"></span>
      <span class="st-skeleton pskel__body"></span>
    </div>
  </div>
</template>

<style scoped>
.pskel {
  display: flex;
  flex-direction: column;
  gap: var(--st-console-gap, 16px);
  padding-top: clamp(14px, 1.6vw, 20px);
}
.pskel__head { display: flex; flex-direction: column; gap: 10px; }
.pskel__title { width: 168px; height: 22px; }
.pskel__desc { width: 320px; max-width: 70%; height: 12px; }
.pskel__cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.pskel__card { display: flex; flex-direction: column; gap: 10px; min-height: 84px; }
.pskel__label { width: 52%; height: 11px; }
.pskel__value { width: 68%; height: 20px; }
.pskel__block { display: flex; flex-direction: column; gap: 12px; min-height: 260px; }
.pskel__line { width: 34%; height: 12px; }
.pskel__line--short { width: 20%; }
.pskel__body { flex: 1 1 auto; min-height: 160px; border-radius: var(--st-r-md); }

@media (max-width: 1023px) {
  .pskel__cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
