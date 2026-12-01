<script setup lang="ts">
import { useId } from 'vue'
import BaseDialog from '@/theme/components/common/BaseDialog.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import type { ConsolePalette } from './consolePalette'

defineProps<{
  show: boolean
  palette: ConsolePalette
}>()

const emit = defineEmits<{
  select: [palette: ConsolePalette]
  close: []
}>()

const { c } = useSimpleCopy()
const groupName = useId()
const options: ConsolePalette[] = ['blue', 'lime', 'iris']
</script>

<template>
  <BaseDialog :show="show" :title="c('console.palette.label')" width="narrow" @close="emit('close')">
    <fieldset class="palette-options">
      <legend class="sr-only">{{ c('console.palette.label') }}</legend>
      <label v-for="option in options" :key="option" class="palette-option">
        <input
          class="sr-only palette-option__input"
          type="radio"
          :name="groupName"
          :value="option"
          :checked="palette === option"
          @change="emit('select', option)"
        />
        <span class="palette-option__swatches" aria-hidden="true">
          <span class="palette-option__swatch palette-option__swatch--canvas"></span>
          <span class="palette-option__swatch" :style="{ backgroundColor: `var(--st-palette-${option})` }"></span>
        </span>
        <span class="palette-option__name">{{ c(`console.palette.${option}`) }}</span>
        <Icon class="palette-option__check" name="check" size="sm" :stroke-width="2" aria-hidden="true" />
      </label>
    </fieldset>
  </BaseDialog>
</template>

<style scoped>
.palette-options {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.palette-option {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid var(--st-line);
  border-radius: 10px;
  background: var(--st-bg);
  color: var(--st-ink);
  font-size: 0.875rem;
  cursor: pointer;
}
.palette-option:hover { background: var(--st-bg-soft); }
.palette-option:has(.palette-option__input:checked) {
  border-color: var(--st-brand);
  background: var(--st-brand-soft);
}
.palette-option:has(.palette-option__input:focus-visible) {
  outline: 2px solid var(--st-brand-text);
  outline-offset: 2px;
}
.palette-option__swatches { display: flex; flex: none; gap: 3px; }
.palette-option__swatch {
  width: 18px;
  height: 18px;
  border: 1px solid var(--st-line-2);
  border-radius: 5px;
}
.palette-option__swatch--canvas { background: var(--st-canvas); }
.palette-option__name { flex: 1; }
.palette-option__check { flex: none; visibility: hidden; color: var(--st-brand-text); }
.palette-option__input:checked ~ .palette-option__check { visibility: visible; }
</style>
