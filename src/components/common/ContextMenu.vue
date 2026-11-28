<template>
  <Teleport to="body">
    <Transition name="ctx-fade">
      <div
        v-if="open"
        ref="menuRef"
        class="ctx"
        role="menu"
        :style="positionStyle"
        @click.stop
        @contextmenu.prevent
      >
        <button
          v-for="item in items"
          :key="item.key"
          type="button"
          class="ctx__item"
          :class="{ 'ctx__item--danger': item.danger, 'ctx__item--disabled': item.disabled }"
          :disabled="item.disabled"
          role="menuitem"
          @click="emit('select', item.key)"
        >
          <span class="ctx__label">{{ item.label }}</span>
        </button>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

interface ContextMenuItem {
  key: string
  label: string
  danger?: boolean
  disabled?: boolean
}

const props = defineProps<{
  open: boolean
  x: number
  y: number
  items: ContextMenuItem[]
}>()
const emit = defineEmits<{ (e: 'select', key: string): void; (e: 'close'): void }>()

const menuRef = ref<HTMLElement | null>(null)
const adjustedX = ref(0)
const adjustedY = ref(0)

const positionStyle = computed(() => ({ left: adjustedX.value + 'px', top: adjustedY.value + 'px' }))

/** 打开后按视口夹取，避免贴边溢出 */
async function place() {
  adjustedX.value = props.x
  adjustedY.value = props.y
  await nextTick()
  const el = menuRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const margin = 8
  adjustedX.value = Math.max(margin, Math.min(props.x, window.innerWidth - rect.width - margin))
  adjustedY.value = Math.max(margin, Math.min(props.y, window.innerHeight - rect.height - margin))
}

watch(() => props.open, (v) => { if (v) void place() })

function onGlobalPointerDown(e: MouseEvent) {
  if (!props.open) return
  const el = menuRef.value
  if (el && !el.contains(e.target as Node)) emit('close')
}
function onGlobalKey(e: KeyboardEvent) {
  if (props.open && e.key === 'Escape') emit('close')
}

onMounted(() => {
  document.addEventListener('pointerdown', onGlobalPointerDown, true)
  document.addEventListener('keydown', onGlobalKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onGlobalPointerDown, true)
  document.removeEventListener('keydown', onGlobalKey)
})
</script>

<style scoped>
.ctx {
  position: fixed;
  z-index: 200;
  min-width: 176px;
  padding: 6px;
  border: 1px solid var(--st-line);
  border-radius: 12px;
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
  transform-origin: top left;
}
.ctx__item {
  display: flex; align-items: center; width: 100%; min-height: 34px;
  padding: 7px 10px; border: 0; border-radius: 8px; background: none;
  font-family: inherit; font-size: 0.84rem; color: var(--st-ink-2);
  text-align: left; cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.ctx__item:hover:not(:disabled) { background: var(--st-bg-soft); color: var(--st-ink); }
.ctx__item--danger { color: var(--st-danger); }
.ctx__item--danger:hover:not(:disabled) { background: var(--st-danger-soft); }
.ctx__item--disabled { opacity: 0.45; cursor: not-allowed; }
.ctx__label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.ctx-fade-enter-active { transition: opacity 120ms var(--st-ease), transform 140ms var(--st-ease); }
.ctx-fade-leave-active { transition: opacity 90ms ease, transform 90ms ease; }
.ctx-fade-enter-from { opacity: 0; transform: scale(0.97); }
.ctx-fade-leave-to { opacity: 0; transform: scale(0.98); }
@media (prefers-reduced-motion: reduce) { .ctx-fade-enter-active, .ctx-fade-leave-active { transition: none; } }
</style>
