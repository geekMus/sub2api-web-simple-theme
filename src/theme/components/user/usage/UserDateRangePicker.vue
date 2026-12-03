<template>
  <div ref="containerRef" class="udr">
    <button
      ref="triggerRef"
      type="button"
      class="udr__trigger"
      :class="{ 'udr__trigger--open': isOpen }"
      :aria-expanded="isOpen"
      aria-haspopup="dialog"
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
        <div v-if="isOpen" ref="panelEl" class="udr__panel" :style="panelStyle" role="dialog" :aria-label="lc('自定义日期', 'Custom dates')">
          <p class="udr__hint">{{ lc('可选范围', 'Available dates') }} {{ bounds.startDate }} → {{ bounds.endDate }}</p>
          <div class="udr__range">
            <label class="udr__field">
              <span class="udr__label">{{ lc('开始', 'From') }}</span>
              <input v-model="localStart" type="date" class="udr__input" :min="bounds.startDate" :max="bounds.endDate" />
            </label>
            <span class="udr__arrow" aria-hidden="true">→</span>
            <label class="udr__field">
              <span class="udr__label">{{ lc('结束', 'To') }}</span>
              <input v-model="localEnd" type="date" class="udr__input" :min="bounds.startDate" :max="bounds.endDate" />
            </label>
          </div>

          <div class="udr__actions">
            <button type="button" class="udr__cancel" @click="close">{{ lc('取消', 'Cancel') }}</button>
            <button type="button" class="udr__apply" :disabled="!isValidRange" @click="applyCustom">{{ lc('应用', 'Apply') }}</button>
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
import { getUsageDateBounds, isUsageRangeWithinBounds, type UsageDateRange } from './usageDateRange'

const props = defineProps<UsageDateRange>()
const emit = defineEmits<{
  (e: 'change', range: UsageDateRange): void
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
const bounds = ref(getUsageDateBounds())
const localRange = computed(() => ({ startDate: localStart.value, endDate: localEnd.value }))
const isValidRange = computed(() => isUsageRangeWithinBounds(localRange.value, bounds.value))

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
    bounds.value = getUsageDateBounds()
    localStart.value = props.startDate
    localEnd.value = props.endDate
  }
}

function close() {
  isOpen.value = false
}

function applyCustom() {
  bounds.value = getUsageDateBounds()
  if (!isValidRange.value) return
  emit('change', localRange.value)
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

.udr__hint { margin: 0; font-size: 0.72rem; color: var(--st-ink-2); font-variant-numeric: tabular-nums; }

.udr__range {
  display: flex; align-items: flex-end; gap: 8px;
  margin-top: 8px;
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
.udr__apply:disabled { opacity: 0.5; cursor: not-allowed; }

.udr-pop-enter-active, .udr-pop-leave-active { transition: opacity 140ms var(--st-ease), transform 140ms var(--st-ease); }
.udr-pop-enter-from, .udr-pop-leave-to { opacity: 0; transform: translateY(-4px); }
</style>
