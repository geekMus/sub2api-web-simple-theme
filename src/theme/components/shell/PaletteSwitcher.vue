<script setup lang="ts">
import { computed } from 'vue'
import { DropdownMenuContent, DropdownMenuPortal, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuRoot, DropdownMenuTrigger } from 'reka-ui'
import Icon from '@/theme/components/icons/Icon.vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { paletteOptions, useUserPalette } from './userPalette'

const { c } = useSimpleCopy()
const palette = useUserPalette()
const label = computed(() => c('console.palette.label') + ' · ' + c('console.palette.' + palette.value))

function focusSelectedPalette(event: Event) {
  const content = event.target
  if (!(content instanceof HTMLElement)) return
  const selected = content.querySelector<HTMLElement>('[aria-checked="true"]')
  if (!selected) return
  event.preventDefault()
  selected.focus({ preventScroll: true })
}
</script>

<template>
  <div>
    <DropdownMenuRoot :modal="false">
      <DropdownMenuTrigger class="palette-trigger" :aria-label="label" :title="label">
        <span class="palette-dot palette-dot--current" aria-hidden="true"></span>
        <span class="palette-trigger__label">{{ c('console.palette.label') }}</span>
        <Icon class="palette-trigger__chevron" name="chevronDown" size="xs" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent
          as-child
          :aria-label="c('console.palette.label')"
          align="end"
          :side-offset="8"
          :collision-padding="12"
          position-strategy="fixed"
          loop
          @open-auto-focus="focusSelectedPalette"
        >
          <div class="palette-menu">
            <DropdownMenuRadioGroup v-model="palette" class="palette-menu__choices">
              <DropdownMenuRadioItem
                v-for="option in paletteOptions"
                :key="option"
                as="button"
                type="button"
                class="palette-option"
                :value="option"
              >
                <span class="palette-dot" :style="{ backgroundColor: 'var(--st-palette-' + option + ')' }" aria-hidden="true"></span>
                <span>{{ c('console.palette.' + option) }}</span>
                <Icon v-if="option === palette" name="check" size="sm" class="palette-option__check" aria-hidden="true" />
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </div>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </div>
</template>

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
:global(.palette-menu) {
  z-index: 90;
  width: 176px;
  max-height: var(--reka-dropdown-menu-content-available-height);
  overflow-y: auto;
  outline: none;
  padding: 4px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-sm);
  background: var(--st-bg);
  color: var(--st-ink);
  font: 0.82rem var(--st-font-body);
  box-shadow: var(--st-shadow-3);
}
.palette-menu__choices { display: grid; gap: 2px; }
.palette-option { display: flex; align-items: center; gap: 9px; min-height: 38px; padding: 6px 8px; border-radius: var(--st-r-xs); text-align: start; }
.palette-option:hover, .palette-option[data-highlighted], .palette-option[aria-checked='true'] { background: var(--st-bg-soft); }
.palette-option__check { margin-inline-start: auto; color: var(--st-brand-text); }
@media (max-width: 767px) {
  .palette-trigger { width: 34px; padding-inline: 0; }
  .palette-trigger__label, .palette-trigger__chevron { display: none; }
  .palette-option { min-height: 44px; }
}
</style>
