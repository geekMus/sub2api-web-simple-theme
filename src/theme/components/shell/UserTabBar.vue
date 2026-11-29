<template>
  <nav class="tabbar" :aria-label="c('nav.menu')">
    <!-- 横向滑动功能区：核心页 + 站点功能页，超出屏宽左右滑 -->
    <div ref="trackRef" class="tabbar__track" @scroll="onScroll">
      <span ref="sliderEl" class="tabbar__slider" :style="sliderStyle" aria-hidden="true"></span>
      <router-link
        v-for="item in items"
        :key="item.to"
        :to="item.to"
        :ref="(el) => setItemRef(item.to, el)"
        class="tabbar__item"
        :class="{ 'is-active': isActive(item.to) }"
      >
        <span class="tabbar__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6">
            <path v-for="(d, i) in item.paths" :key="i" :d="d" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
        <span class="tabbar__label">{{ item.label }}</span>
      </router-link>
    </div>
    <!-- 右缘提示：还有更多，滑一滑 -->
    <span v-if="canScrollRight" class="tabbar__more" aria-hidden="true">
      <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8">
        <path d="M6 3.5l5 4.5-5 4.5" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </span>
  </nav>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { useTabBarNav } from '@/composables/useTabBarNav'

const route = useRoute()
const { c } = useSimpleCopy()
const { items } = useTabBarNav()

const trackRef = ref<HTMLElement | null>(null)
const canScrollRight = ref(false)

function syncScroll() {
  const el = trackRef.value
  if (!el) return
  canScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 8
}

function onScroll() {
  syncScroll()
}

let resizeTimer: ReturnType<typeof setTimeout> | null = null
function onResize() {
  if (resizeTimer) clearTimeout(resizeTimer)
  resizeTimer = setTimeout(syncScroll, 120)
}

onMounted(() => {
  syncSlider()
  syncScroll()
  window.addEventListener('resize', onResize)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  if (resizeTimer) clearTimeout(resizeTimer)
})

function isActive(to: string) {
  return route.path === to || route.path.startsWith(to + '/')
}

/* ---- 滑块：激活态背景在胶囊之间平滑滑动（与 PC 控制台同一套动效） ---- */
const itemEls = new Map<string, HTMLElement>()
// 切页会重挂载整个外壳：记住上一次滑块位置，回来时从旧位置滑过去（左右都能滑）
const sliderMemory: { pos: { x: number; w: number } | null } = { pos: null }
const sliderEl = ref<HTMLElement | null>(null)
const slider = ref({
  x: sliderMemory.pos?.x ?? 0,
  w: sliderMemory.pos?.w ?? 0,
  ready: sliderMemory.pos !== null,
})

function setItemRef(to: string, el: unknown) {
  const dom = el instanceof HTMLElement ? el : ((el as { $el?: unknown } | null)?.$el instanceof HTMLElement ? (el as { $el: HTMLElement }).$el : null)
  if (dom) itemEls.set(to, dom)
  else itemEls.delete(to)
}

async function syncSlider() {
  await nextTick()
  const active = items.value.find((item) => isActive(item.to)) ?? items.value[0]
  const el = active ? itemEls.get(active.to) : undefined
  if (!el) return
  const to = { x: el.offsetLeft, w: el.offsetWidth }
  const from = sliderMemory.pos
  slider.value = { ...to, ready: true }
  // 元素还没挂上时不写入记忆，避免把「上一位置」提前覆盖成新位置
  if (sliderEl.value) sliderMemory.pos = to
  if (from && sliderEl.value && (from.x !== to.x || from.w !== to.w)) {
    sliderEl.value.animate(
      [
        { transform: `translateX(${from.x}px)`, width: `${from.w}px` },
        { transform: `translateX(${to.x}px)`, width: `${to.w}px` },
      ],
      { duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    )
  }
  // 激活项滑到可视区中间，换页后不用手找
  el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
}

const sliderStyle = computed(() => ({
  opacity: slider.value.ready ? 1 : 0,
  transform: `translateX(${slider.value.x}px)`,
  width: `${slider.value.w}px`,
}))

watch(() => [route.path, items.value.length], syncSlider, { immediate: true })
</script>

<style scoped>
.tabbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 45;
  display: flex;
  align-items: stretch;
  user-select: none;
  padding: 6px 0 calc(6px + env(safe-area-inset-bottom));
  border-top: 1px solid var(--st-line);
  background: color-mix(in srgb, var(--st-bg) 94%, transparent);
  backdrop-filter: blur(20px) saturate(160%);
}

/* 滑动轨道：内容超宽时左右滑，隐藏滚动条但保留手势 */
.tabbar__track {
  display: flex;
  align-items: end;
  gap: 2px;
  width: 100%;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-x: contain;
  padding: 0 10px;
}
.tabbar__track::-webkit-scrollbar { display: none; }
.tabbar__track { position: relative; }

/* 滑块：激活背景在胶囊之间滑动 */
.tabbar__slider {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  border-radius: 12px;
  background: var(--st-brand-soft);
  transition: transform 360ms cubic-bezier(0.22, 1, 0.36, 1), width 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease;
  will-change: transform, width;
  pointer-events: none;
}

/* ---- 功能项：胶囊按钮，一眼可点 ---- */
.tabbar__item {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  flex: 0 0 auto;
  min-width: 64px;
  padding: 6px 10px 5px;
  border-radius: 12px;
  color: var(--st-ink-3);
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    color var(--st-t) var(--st-ease),
    background-color var(--st-t) var(--st-ease),
    transform var(--st-t-fast) var(--st-ease);
}
.tabbar__icon {
  display: grid;
  place-items: center;
  width: 34px;
  height: 26px;
  border-radius: 9px;
  transition: color var(--st-t) var(--st-ease), transform var(--st-t-fast) var(--st-ease);
}
.tabbar__label {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.66rem;
  line-height: 1;
  letter-spacing: 0.01em;
}
.tabbar__item.is-active {
  color: var(--st-ink);
}
.tabbar__item.is-active .tabbar__icon { color: var(--st-brand-text); }
.tabbar__item:active { transform: scale(0.94); }

/* 右缘「还有更多」提示：渐隐蒙版 + 小箭头 */
.tabbar__more {
  position: absolute;
  right: 0;
  top: 0;
  bottom: calc(6px + env(safe-area-inset-bottom));
  display: flex;
  align-items: center;
  padding: 0 7px 0 18px;
  color: var(--st-ink-3);
  pointer-events: none;
  background: linear-gradient(to right, transparent, color-mix(in srgb, var(--st-bg) 94%, transparent) 55%);
}

/* 矮屏手机：整体压矮一点 */
@media (max-width: 719px) and (max-height: 740px) {
  .tabbar { padding-top: 4px; padding-bottom: calc(4px + env(safe-area-inset-bottom)); }
  .tabbar__item { padding-top: 4px; padding-bottom: 3px; gap: 2px; min-width: 58px; }
  .tabbar__icon { height: 22px; }
  .tabbar__label { font-size: 0.62rem; }
}

/* 平板：居中悬浮胶囊 */
@media (min-width: 700px) and (max-width: 1023px) {
  .tabbar {
    left: 50%;
    right: auto;
    bottom: 14px;
    transform: translateX(-50%);
    width: min(560px, calc(100vw - 32px));
    border: 1px solid var(--st-line);
    border-radius: 20px;
    padding-bottom: 6px;
    box-shadow: var(--st-shadow-2);
  }
  .tabbar__more { bottom: 6px; }
}

@media (min-width: 1024px) {
  .tabbar { display: none; }
}
</style>
