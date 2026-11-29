<template>
  <!-- tab 模式：三段式分段控件，整块可点 -->
  <div v-if="variant === 'tabs'" class="ttg-tabs" role="radiogroup" aria-label="主题">
    <button
      v-for="item in OPTIONS"
      :key="item.value"
      type="button"
      class="ttg-tabs__seg"
      :class="{ 'ttg-tabs__seg--on': preference === item.value }"
      role="radio"
      data-theme-control="tab"
      :data-theme-value="item.value"
      :aria-checked="preference === item.value"
      :title="item.label"
      @click="pick(item.value, $event)"
    >
      <svg class="ttg-tabs__ico" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <path v-for="(d, i) in item.paths" :key="i" :d="d" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span class="ttg-tabs__label">{{ item.label }}</span>
    </button>
  </div>

  <!-- 独立节点模式：圆形图标按钮，点击循环 -->
  <button
    v-else
    type="button"
    class="ttg"
    data-theme-control="icon"
    :aria-label="label"
    :title="label"
    @click="cycle"
  >
    <svg v-if="preference === 'system'" class="ttg__ico" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
      <rect x="2.6" y="3.8" width="14.8" height="9.8" rx="1.6" />
      <path d="M7 16.8h6M10 13.6v3.2" stroke-linecap="round" />
    </svg>
    <svg v-else-if="preference === 'light'" class="ttg__ico" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
      <circle cx="10" cy="10" r="3.4" />
      <path d="M10 2.4v1.8M10 15.8v1.8M2.4 10h1.8M15.8 10h1.8M4.6 4.6l1.3 1.3M14.1 14.1l1.3 1.3M15.4 4.6l-1.3 1.3M5.9 14.1l-1.3 1.3" stroke-linecap="round" />
    </svg>
    <svg v-else class="ttg__ico" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
      <path d="M16.2 12.4A6.6 6.6 0 017.6 3.8 6.8 6.8 0 1016.2 12.4z" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </button>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { getThemePreference, setThemePreference, watchSystemTheme, THEME_CHANGE_EVENT, type ThemePreference } from '@/utils/theme-transition'
import { useSimpleCopy } from '@/composables/useSimpleCopy'

/**
 * 主题切换的两种形态：
 * - icon（默认）：导航栏里的独立圆形按钮，点击按 系统 → 亮色 → 暗色 循环
 * - tabs：菜单/设置页里的三段式分段控件，整块可点，直接选档
 * 两种形态共用同一份偏好与即时切换逻辑。
 */
withDefaults(defineProps<{ variant?: 'icon' | 'tabs' }>(), { variant: 'icon' })

const emit = defineEmits<{ change: [preference: ThemePreference] }>()

const { c } = useSimpleCopy()
const ORDER: ThemePreference[] = ['system', 'light', 'dark']
const OPTIONS = computed<Array<{ value: ThemePreference; label: string; paths: string[] }>>(() => [
  { value: 'system', label: c('theme.system'), paths: ['M2.6 3.8h14.8v9.8H2.6z', 'M7 16.8h6M10 13.6v3.2'] },
  {
    value: 'light',
    label: c('theme.light'),
    paths: [
      'M10 6.6a3.4 3.4 0 100 6.8 3.4 3.4 0 000-6.8z',
      'M10 2.4v1.8M10 15.8v1.8M2.4 10h1.8M15.8 10h1.8M4.6 4.6l1.3 1.3M14.1 14.1l1.3 1.3M15.4 4.6l-1.3 1.3M5.9 14.1l-1.3 1.3',
    ],
  },
  { value: 'dark', label: c('theme.dark'), paths: ['M16.2 12.4A6.6 6.6 0 017.6 3.8 6.8 6.8 0 1016.2 12.4z'] },
])

const preference = ref<ThemePreference>(getThemePreference())
let stopWatch: (() => void) | null = null

const label = computed(() => {
  const current = OPTIONS.value.find((item) => item.value === preference.value)?.label ?? ''
  return `${c('nav.theme')} · ${current}`
})

function apply(next: ThemePreference, e: MouseEvent) {
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const hasPoint = e.clientX !== 0 || e.clientY !== 0
  const origin = hasPoint
    ? { x: e.clientX, y: e.clientY }
    : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  preference.value = next
  setThemePreference(next, origin)
  emit('change', next)
}

function cycle(e: MouseEvent) {
  const idx = ORDER.indexOf(preference.value)
  apply(ORDER[(idx + 1) % ORDER.length], e)
}

function pick(next: ThemePreference, e: MouseEvent) {
  if (next === preference.value) return
  apply(next, e)
}

function syncPreference(): void {
  preference.value = getThemePreference()
}

onMounted(() => {
  preference.value = getThemePreference()
  window.addEventListener(THEME_CHANGE_EVENT, syncPreference)
  stopWatch = watchSystemTheme(() => {
    preference.value = getThemePreference()
  })
})
onBeforeUnmount(() => {
  window.removeEventListener(THEME_CHANGE_EVENT, syncPreference)
  stopWatch?.()
  stopWatch = null
})
</script>

<style scoped>
/* ===== 独立节点模式：圆形图标按钮 ===== */
.ttg {
  position: relative;
  display: inline-grid;
  place-items: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 50%;
  background: transparent;
  color: var(--st-ink-2);
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease),
    border-color var(--st-t-fast) var(--st-ease), transform var(--st-t-fast) var(--st-ease);
}
.ttg:hover { color: var(--st-ink); background: var(--st-bg-soft); border-color: var(--st-line); }
.ttg:active { transform: scale(0.92); }
.ttg:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.ttg__ico { display: block; }

/* ===== tab 模式：三段式分段控件，整块可点 ===== */
.ttg-tabs {
  display: flex;
  width: 100%;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--st-line);
  border-radius: 12px;
  background: var(--st-bg-sink);
}
.ttg-tabs__seg {
  display: flex;
  flex: 1 1 0;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  height: 34px;
  padding: 0 6px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--st-ink-2);
  font-family: inherit;
  font-size: 0.8rem;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.ttg-tabs__seg:hover { color: var(--st-ink); background: var(--st-bg-soft); }
.ttg-tabs__seg:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 1px; }
.ttg-tabs__seg--on {
  background: var(--st-bg);
  color: var(--st-brand-text);
  font-weight: 600;
  box-shadow: var(--st-shadow-1);
}
.ttg-tabs__ico { flex: none; }
.ttg-tabs__label { overflow: hidden; text-overflow: ellipsis; }

@media (prefers-reduced-motion: reduce) {
  .ttg, .ttg-tabs__seg { transition: none; }
}
</style>
