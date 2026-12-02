<template>
  <div>
    <button
      ref="trigger"
      class="palette-trigger"
      type="button"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="open ? menuId : undefined"
      :aria-label="label"
      :title="label"
      @click="toggle"
      @keydown.down.prevent="showMenu"
    >
      <span class="palette-dot palette-dot--current" aria-hidden="true"></span>
      <span class="palette-trigger__label">{{ c('console.palette.label') }}</span>
      <Icon class="palette-trigger__chevron" name="chevronDown" size="xs" aria-hidden="true" />
    </button>
    <Teleport to="body">
      <div
        v-if="open"
        :id="menuId"
        ref="menu"
        class="palette-menu"
        role="menu"
        :aria-label="c('console.palette.label')"
        :style="floatingStyles"
        @keydown="onMenuKeydown"
      >
        <button
          v-for="option in paletteOptions"
          :key="option"
          class="palette-option"
          type="button"
          role="menuitemradio"
          tabindex="-1"
          :aria-checked="option === palette"
          @click="select(option)"
        >
          <span class="palette-dot" :style="{ backgroundColor: 'var(--st-palette-' + option + ')' }" aria-hidden="true"></span>
          <span>{{ c('console.palette.' + option) }}</span>
          <Icon v-if="option === palette" name="check" size="sm" class="palette-option__check" aria-hidden="true" />
        </button>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, shallowRef, useId } from 'vue'
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/vue'
import { onClickOutside } from '@vueuse/core'
import Icon from '@/theme/components/icons/Icon.vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { paletteOptions, useUserPalette, type UserPalette } from './userPalette'

const { c } = useSimpleCopy()
const palette = useUserPalette()
const menuId = useId()
const trigger = shallowRef<HTMLButtonElement | null>(null)
const menu = shallowRef<HTMLElement | null>(null)
const open = shallowRef(false)
const label = computed(() => c('console.palette.label') + ' · ' + c('console.palette.' + palette.value))
const { floatingStyles } = useFloating(trigger, menu, {
  open,
  placement: 'bottom-end',
  strategy: 'fixed',
  middleware: [offset(8), flip({ padding: 12 }), shift({ padding: 12 })],
  whileElementsMounted: autoUpdate,
})

function close(restoreFocus = false) {
  open.value = false
  if (restoreFocus) trigger.value?.focus({ preventScroll: true })
}

async function showMenu() {
  open.value = true
  await nextTick()
  menu.value?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true })
}

function toggle() {
  if (open.value) close(true)
  else void showMenu()
}

function select(option: UserPalette) {
  palette.value = option
  close(true)
}

function onMenuKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' || event.key === 'Tab') {
    if (event.key === 'Escape') event.preventDefault()
    close(true)
    return
  }
  const items = Array.from(menu.value?.querySelectorAll<HTMLButtonElement>('button') ?? [])
  if (!items.length) return
  const current = items.indexOf(document.activeElement as HTMLButtonElement)
  const next = {
    ArrowDown: (current + 1) % items.length,
    ArrowUp: (current + items.length - 1) % items.length,
    Home: 0,
    End: items.length - 1,
  }[event.key]
  if (next === undefined) return
  event.preventDefault()
  items[next]?.focus({ preventScroll: true })
}

onClickOutside(menu, () => close(), { ignore: [trigger] })
</script>

<style scoped>
.palette-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding-inline: 7px;
  border-radius: 999px;
  color: var(--st-ink-2);
  font-size: 0.78rem;
  white-space: nowrap;
}
.palette-trigger:hover, .palette-trigger[aria-expanded='true'] { background: var(--st-bg-soft); color: var(--st-ink); }
.palette-trigger:focus-visible, .palette-option:focus-visible { outline: 2px solid var(--st-brand-text); outline-offset: -2px; }
.palette-dot { flex: none; width: 14px; height: 14px; border-radius: 50%; border: 1px solid var(--st-line-2); }
.palette-dot--current { background: var(--st-brand); box-shadow: 0 0 0 3px var(--st-brand-soft); }
.palette-menu {
  z-index: 90;
  display: grid;
  gap: 2px;
  width: 176px;
  padding: 4px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-sm);
  background: var(--st-bg);
  color: var(--st-ink);
  font: 0.82rem var(--st-font-body);
  box-shadow: var(--st-shadow-3);
}
.palette-option { display: flex; align-items: center; gap: 9px; min-height: 38px; padding: 6px 8px; border-radius: var(--st-r-xs); text-align: start; }
.palette-option:hover, .palette-option[aria-checked='true'] { background: var(--st-bg-soft); }
.palette-option__check { margin-inline-start: auto; color: var(--st-brand-text); }
@media (max-width: 767px) {
  .palette-trigger { width: 34px; padding-inline: 0; }
  .palette-trigger__label, .palette-trigger__chevron { display: none; }
  .palette-option { min-height: 44px; }
}
</style>
