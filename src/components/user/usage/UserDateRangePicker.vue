<template>
  <div ref="containerRef" class="udr">
    <button
      ref="triggerRef"
      type="button"
      class="udr__trigger"
      :class="{ 'udr__trigger--open': isOpen }"
      @click="toggle"
    >
      <svg class="udr__icon" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
        <rect x="2" y="3.2" width="12" height="10.8" rx="2" />
        <path d="M2 6.6h12M5.4 1.8v2.6M10.6 1.8v2.6" stroke-linecap="round" />
      </svg>
      <span class="udr__value">{{ displayValue }}</span>
      <svg class="udr__chev" :class="{ 'udr__chev--open': isOpen }" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <path d="M4 6l4 4 4-4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>

    <Teleport to="body">
      <Transition name="udr-pop">
        <div v-if="isOpen" ref="panelEl" class="udr__panel" :style="panelStyle" role="dialog">
          <div class="udr__presets">
            <button
              v-for="preset in presets"
              :key="preset.value"
              type="button"
              class="udr__preset"
              :class="{ 'udr__preset--on': activePreset === preset.value }"
              @click="applyPreset(preset)"
            >
              {{ preset.label }}
            </button>
          </div>

          <div class="udr__range">
            <label class="udr__field">
              <span class="udr__label">{{ lc('开始', 'From') }}</span>
              <input v-model="localStart" type="date" class="udr__input" :max="localEnd || todayStr()" />
            </label>
            <span class="udr__arrow" aria-hidden="true">→</span>
            <label class="udr__field">
              <span class="udr__label">{{ lc('结束', 'To') }}</span>
              <input v-model="localEnd" type="date" class="udr__input" :min="localStart" :max="todayStr()" />
            </label>
          </div>

          <div class="udr__actions">
            <button type="button" class="udr__cancel" @click="close">{{ lc('取消', 'Cancel') }}</button>
            <button type="button" class="udr__apply" @click="applyCustom">{{ lc('应用', 'Apply') }}</button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useBoundaryFloating } from '@/composables/useBoundaryFloating'

interface Props {
  startDate: string
  endDate: string
  /** 当前激活的预设 key（由父组件维护，用于高亮） */
  activePreset?: string
}
const props = withDefaults(defineProps<Props>(), { activePreset: '' })
const emit = defineEmits<{
  (e: 'update:startDate', value: string): void
  (e: 'update:endDate', value: string): void
  (e: 'change', range: { startDate: string; endDate: string; preset: string | null }): void
}>()

const { locale } = useI18n()
const isZh = computed(() => String((locale as unknown as { value?: unknown })?.value ?? locale).toLowerCase().startsWith('zh'))
function lc(zh: string, en: string): string {
  return isZh.value ? zh : en
}

const isOpen = ref(false)
const containerRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLElement | null>(null)
const localStart = ref(props.startDate)
const localEnd = ref(props.endDate)

const { floatingRef: panelEl, position: panelPos, maxHeight: panelMax } = useBoundaryFloating(triggerRef, {
  placement: 'bottom-start',
  offsetPx: 8,
  maxHeightRatio: 0.75,
})

const panelStyle = computed<Record<string, string>>(() => ({
  position: 'fixed',
  top: panelPos.value.y + 'px',
  left: panelPos.value.x + 'px',
  maxHeight: panelMax.value ? panelMax.value + 'px' : '',
  overflowY: panelMax.value ? 'auto' : '',
}))

function todayStr(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function shiftDays(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const presets = computed(() => [
  { value: 'today', label: lc('今天', 'Today'), get: () => ({ start: todayStr(), end: todayStr() }) },
  { value: 'last24h', label: lc('近 24 小时', 'Last 24h'), get: () => ({ start: shiftDays(1), end: todayStr() }) },
  { value: 'last7', label: lc('近 7 天', 'Last 7 days'), get: () => ({ start: shiftDays(6), end: todayStr() }) },
  { value: 'last30', label: lc('近 30 天', 'Last 30 days'), get: () => ({ start: shiftDays(29), end: todayStr() }) },
])

const displayValue = computed(() => {
  if (!props.startDate && !props.endDate) return lc('选择日期', 'Pick dates')
  return `${props.startDate} → ${props.endDate}`
})

watch(
  () => [props.startDate, props.endDate],
  ([s, e]) => {
    localStart.value = s
    localEnd.value = e
  },
)

function toggle() {
  isOpen.value = !isOpen.value
  if (isOpen.value) {
    localStart.value = props.startDate
    localEnd.value = props.endDate
  }
}

function close() {
  isOpen.value = false
}

function applyPreset(preset: { value: string; get: () => { start: string; end: string } }) {
  const { start, end } = preset.get()
  emit('update:startDate', start)
  emit('update:endDate', end)
  emit('change', { startDate: start, endDate: end, preset: preset.value })
  close()
}

function applyCustom() {
  if (!localStart.value || !localEnd.value) return
  const start = localStart.value <= localEnd.value ? localStart.value : localEnd.value
  const end = localStart.value <= localEnd.value ? localEnd.value : localStart.value
  emit('update:startDate', start)
  emit('update:endDate', end)
  emit('change', { startDate: start, endDate: end, preset: null })
  close()
}

function onDocClick(event: MouseEvent) {
  const target = event.target as Node | null
  if (!isOpen.value || !target) return
  if (containerRef.value?.contains(target)) return
  if (panelEl.value?.contains(target)) return
  close()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && isOpen.value) close()
}

onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
.udr { position: relative; display: inline-flex; }

/* 触发器：与 st-btn 同体量，圆角胶囊 */
.udr__trigger {
  display: inline-flex; align-items: center; gap: 7px;
  height: 34px; padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--st-line-2);
  background: var(--st-bg);
  color: var(--st-ink);
  font-family: inherit; font-size: 0.82rem;
  cursor: pointer;
  transition: border-color var(--st-t) var(--st-ease), background-color var(--st-t) var(--st-ease);
}
.udr__trigger:hover { border-color: var(--st-ink-3); }
.udr__trigger--open { border-color: var(--st-brand-text); box-shadow: 0 0 0 3px var(--st-brand-soft); }
.udr__icon { flex: none; color: var(--st-ink-3); }
.udr__value { font-variant-numeric: tabular-nums; }
.udr__chev { flex: none; color: var(--st-ink-3); transition: transform var(--st-t) var(--st-ease); }
.udr__chev--open { transform: rotate(180deg); }

/* 面板 */
.udr__panel {
  z-index: 100000040;
  width: 300px;
  padding: 12px;
  border-radius: var(--st-r-md);
  border: 1px solid var(--st-line);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
}

.udr__presets { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.udr__preset {
  height: 32px;
  border-radius: var(--st-r-sm);
  border: 1px solid var(--st-line);
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
  font-family: inherit; font-size: 0.78rem;
  cursor: pointer;
  transition: background-color var(--st-t) var(--st-ease), color var(--st-t) var(--st-ease), border-color var(--st-t) var(--st-ease);
}
.udr__preset:hover { background: var(--st-bg-sink); color: var(--st-ink); }
.udr__preset--on {
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
  font-weight: 600;
}

.udr__range {
  display: flex; align-items: flex-end; gap: 8px;
  margin-top: 12px; padding-top: 12px;
  border-top: 1px solid var(--st-line);
}
.udr__field { display: flex; flex-direction: column; gap: 4px; min-width: 0; flex: 1; }
.udr__label { font-size: 0.68rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--st-ink-3); }
.udr__input {
  width: 100%; height: 32px; padding: 0 8px;
  border-radius: var(--st-r-sm);
  border: 1px solid var(--st-line);
  background: var(--st-bg-soft);
  color: var(--st-ink);
  font-family: var(--st-font-mono); font-size: 0.76rem;
}
.udr__input:focus { outline: none; border-color: var(--st-brand-text); box-shadow: 0 0 0 3px var(--st-brand-soft); }
.udr__arrow { flex: none; padding-bottom: 8px; color: var(--st-ink-3); font-size: 0.8rem; }

.udr__actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
.udr__cancel, .udr__apply {
  height: 32px; padding-inline: 14px;
  border-radius: var(--st-r-sm);
  font-family: inherit; font-size: 0.8rem; font-weight: 500;
  cursor: pointer;
}
.udr__cancel { border: 1px solid var(--st-line-2); background: var(--st-bg); color: var(--st-ink-2); }
.udr__cancel:hover { background: var(--st-bg-soft); }
.udr__apply { border: 1px solid var(--st-brand); background: var(--st-brand); color: var(--st-brand-ink); font-weight: 600; }
.udr__apply:hover { filter: brightness(0.94); }

.udr-pop-enter-active, .udr-pop-leave-active { transition: opacity 140ms var(--st-ease), transform 140ms var(--st-ease); }
.udr-pop-enter-from, .udr-pop-leave-to { opacity: 0; transform: translateY(-4px); }
</style>
