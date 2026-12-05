<script setup lang="ts">
import { computed, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useResizeObserver } from '@vueuse/core'
import { ListboxContent, ListboxFilter, ListboxItem, ListboxRoot, PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import Icon from '@/theme/components/icons/Icon.vue'

const { t } = useI18n()

type Option = Record<string, unknown>
type SelectValue = SelectOption['value']

export interface SelectOption {
  value: string | number | boolean | null
  label: string
  disabled?: boolean
  [key: string]: unknown
}

interface Props {
  modelValue: string | number | boolean | null | undefined
  options: SelectOption[] | Array<Record<string, unknown>>
  placeholder?: string
  disabled?: boolean
  error?: boolean
  searchable?: boolean | 'auto'
  searchPlaceholder?: string
  emptyText?: string
  valueKey?: string
  labelKey?: string
  creatable?: boolean
  creatablePrefix?: string
  clearable?: boolean
  id?: string
  ariaLabel?: string
  ariaDescribedby?: string
  /** 远程搜索模式：输入不在本地过滤 options，而是防抖后 emit('search', query)，由父组件请求数据更新 options */
  remote?: boolean
  /** 远程搜索模式下的加载态：options 为空时下拉显示 loading 文案 */
  loading?: boolean
  /** 下拉宽度严格等于触发器宽度（默认按内容自适应，仅短触发器需要更宽时使用） */
  matchTriggerWidth?: boolean
}

interface Emits {
  (e: 'update:modelValue', value: string | number | boolean | null): void
  (e: 'change', value: string | number | boolean | null, option: SelectOption | null): void
  (e: 'search', query: string): void
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  error: false,
  searchable: 'auto',
  creatable: false,
  creatablePrefix: '',
  clearable: false,
  valueKey: 'value',
  labelKey: 'label',
  remote: false,
  loading: false,
  matchTriggerWidth: false
})

const emit = defineEmits<Emits>()

const isOpen = shallowRef(false)
const searchQuery = shallowRef('')
/** 指针打开时不自动聚焦搜索框（移动端会弹软键盘），键盘打开时保留聚焦。 */
let openedByKeyboard = false
const container = useTemplateRef<HTMLElement>('container')
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const listId = useId()
const listbox = useTemplateRef<{ highlightFirstItem: () => void }>('listbox')
const dialogBoundary = shallowRef<HTMLElement | null>(null)
const dialogAvailableWidth = shallowRef<number>()

const placeholderText = computed(() => props.placeholder ?? t('common.selectOption'))
const searchPlaceholderText = computed(() => props.searchPlaceholder ?? t('common.searchPlaceholder'))
const emptyTextDisplay = computed(() => props.emptyText ?? t('common.noOptionsFound'))
const isSearchable = computed(() => props.remote || (props.searchable === 'auto' ? props.options.length > 5 : props.searchable))
const hasValue = computed(() => props.modelValue !== null && props.modelValue !== undefined && props.modelValue !== '')

function getOptionValue(option: Option): SelectValue | undefined {
  const value = typeof option === 'object' && option !== null ? option[props.valueKey] : option
  return value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? value : undefined
}

function getOptionLabel(option: Option): string {
  const value = typeof option === 'object' && option !== null ? option[props.labelKey] : option
  return String(value ?? '')
}

const isGroupHeader = (option: Option) => option?.kind === 'group'
const isOptionDisabled = (option: Option) => isGroupHeader(option) || !!option?.disabled
const isSelected = (option: Option) => !isGroupHeader(option) && getOptionValue(option) === props.modelValue
const selectedOption = computed(() => props.options.find(isSelected) ?? null)
const selectedLabel = computed(() => {
  if (selectedOption.value !== null) return getOptionLabel(selectedOption.value)
  if (props.creatable && hasValue.value) return String(props.modelValue)
  return placeholderText.value
})

const filteredOptions = computed(() => {
  if (!isSearchable.value || !searchQuery.value || props.remote) return props.options
  const query = searchQuery.value.toLowerCase()
  const options = props.options.filter((option) =>
    getOptionLabel(option).toLowerCase().includes(query) ||
    String(option?.description ?? '').toLowerCase().includes(query)
  )
  const trimmed = searchQuery.value.trim()
  if (!props.creatable || !trimmed) return options

  const prefix = props.creatablePrefix || t('common.search')
  return [{ [props.valueKey]: trimmed, [props.labelKey]: prefix + ' "' + trimmed + '"', _creatable: true }, ...options]
})

// Reka's value type excludes booleans. Keep a typed key inside Listbox and emit the original value.
function listboxValue(value: SelectValue | undefined): string {
  return typeof value + ':' + String(value)
}

function optionKey(option: Option): string {
  const role = option?._creatable ? 'create' : isGroupHeader(option) ? 'group' : 'option'
  return role + ':' + listboxValue(getOptionValue(option))
}

function measureDialogWidth() {
  const panel = dialogBoundary.value
  const button = trigger.value
  // The dropdown can extend beyond a dialog vertically, so only cap the inline size here.
  dialogAvailableWidth.value = panel && button
    ? Math.max(0, panel.getBoundingClientRect().right - 14 - button.getBoundingClientRect().left)
    : undefined
}

useResizeObserver([dialogBoundary, computed(() => dialogBoundary.value ? trigger.value : null)], measureDialogWidth)

function setOpen(open: boolean) {
  if (open && props.disabled) return
  if (open) {
    dialogBoundary.value = container.value?.closest<HTMLElement>('.modal-content--simple') ?? null
    measureDialogWidth()
  } else {
    searchQuery.value = ''
    dialogBoundary.value = null
  }
  isOpen.value = open
}

watch(() => props.disabled, (disabled) => {
  if (disabled) setOpen(false)
})

watch(() => props.options, () => {
  if (isOpen.value) listbox.value?.highlightFirstItem()
}, { flush: 'post' })

function markPointerOpen(): void {
  openedByKeyboard = false
}

function markKeyboardOpen(event: KeyboardEvent): void {
  if (['Enter', ' ', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) openedByKeyboard = true
}

function onPopoverOpenChange(open: boolean): void {
  if (!open) openedByKeyboard = false
  setOpen(open)
}

function onOpenAutoFocus(event: Event): void {
  if (!openedByKeyboard) event.preventDefault()
  openedByKeyboard = false
}

watch([searchQuery, isOpen], ([query, open], [previousQuery], onCleanup) => {
  if (!props.remote || !open || query === previousQuery) return
  const timer = setTimeout(() => {
    if (isOpen.value) emit('search', query.trim())
  }, 300)
  onCleanup(() => clearTimeout(timer))
})

function selectOption(event: Event, option: Option) {
  // The public model is controlled and selecting its current value still emits change.
  event.preventDefault()
  if (isOptionDisabled(option)) return
  const value = getOptionValue(option) ?? null
  emit('update:modelValue', value)
  emit('change', value, option as SelectOption)
  setOpen(false)
}

function clearSelection() {
  if (props.disabled) return
  emit('update:modelValue', null)
  emit('change', null, null)
}

function closeOnTab(event: KeyboardEvent) {
  // The teleported panel is outside the field's tab order. Continue from its trigger.
  event.stopImmediatePropagation()
  trigger.value?.focus({ preventScroll: true })
  setOpen(false)
}
</script>

<template>
  <div ref="container" class="relative">
    <PopoverRoot :open="isOpen" @update:open="onPopoverOpenChange">
      <PopoverTrigger as-child>
        <button
          :id="id"
          ref="trigger"
          type="button"
          :disabled="disabled"
          :aria-label="ariaLabel ?? 'Select option'"
          :aria-describedby="ariaDescribedby"
          :class="[
            'select-trigger',
            isOpen && 'select-trigger-open',
            error && 'select-trigger-error',
            disabled && 'select-trigger-disabled',
          ]"
          @pointerdown.capture="markPointerOpen"
          @keydown.capture="markKeyboardOpen"
          @keydown.down.up.prevent="setOpen(true)"
        >
          <span class="select-value">
            <slot name="selected" :option="selectedOption">{{ selectedLabel }}</slot>
          </span>
          <span
            v-if="clearable && hasValue && !disabled"
            class="select-clear"
            role="button"
            tabindex="-1"
            aria-label="Clear selection"
            @click.stop="clearSelection"
            @mousedown.stop
            @keydown.enter.stop.prevent="clearSelection"
          >
            <Icon name="x" size="sm" />
          </span>
          <span class="select-icon">
            <Icon name="chevronDown" size="md" :class="['transition-transform duration-200', isOpen && 'rotate-180']" />
          </span>
        </button>
      </PopoverTrigger>

      <PopoverPortal>
        <PopoverContent
          class="select-dropdown-portal select-popover"
          :class="{ 'select-popover--match': matchTriggerWidth }"
          align="start"
          :side-offset="4"
          :collision-padding="8"
          :style="{ '--select-dialog-width': dialogAvailableWidth === undefined ? undefined : dialogAvailableWidth + 'px' }"
          @open-auto-focus="onOpenAutoFocus"
          @click.stop
          @mousedown.stop
          @keydown.tab.capture="closeOnTab"
        >
          <ListboxRoot ref="listbox" class="select-popover-list" :model-value="listboxValue(modelValue)" highlight-on-hover loop keep-focus-on-value-change>
            <div v-if="isSearchable" class="select-search">
              <Icon name="search" size="sm" class="text-gray-400" />
              <ListboxFilter
                v-model="searchQuery"
                role="combobox"
                aria-expanded="true"
                :aria-controls="listId"
                :placeholder="searchPlaceholderText"
                :aria-label="searchPlaceholderText"
                class="select-search-input"
              />
            </div>

            <ListboxContent :id="listId" class="select-options" :aria-label="ariaLabel ?? placeholderText">
              <ListboxItem
                v-for="option in filteredOptions"
                :key="optionKey(option)"
                :value="isGroupHeader(option) ? optionKey(option) : listboxValue(getOptionValue(option))"
                :disabled="isOptionDisabled(option)"
                class="select-option"
                :class="{
                  'select-option-group': isGroupHeader(option),
                  'select-option-selected': isSelected(option),
                  'select-option-disabled': !isGroupHeader(option) && isOptionDisabled(option),
                }"
                @select="selectOption($event, option)"
              >
                <slot name="option" :option="option" :selected="isSelected(option)">
                  <Icon v-if="option?._creatable" name="search" size="sm" class="flex-shrink-0 text-gray-400" />
                  <span class="select-option-label" :class="{ 'italic text-gray-500 dark:text-dark-300': !!option?._creatable }">{{ getOptionLabel(option) }}</span>
                  <Icon v-if="isSelected(option)" name="check" size="sm" class="text-primary-500" :stroke-width="2" />
                </slot>
              </ListboxItem>
              <div v-if="filteredOptions.length === 0" class="select-empty">
                {{ loading ? t('common.loading') : emptyTextDisplay }}
              </div>
            </ListboxContent>
          </ListboxRoot>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </div>
</template>

<style scoped>
.select-trigger {
  @apply flex w-full items-center justify-between gap-2;
  @apply rounded-xl px-4 py-2.5 text-sm;
  @apply bg-white dark:bg-dark-800;
  @apply border border-gray-200 dark:border-dark-600;
  @apply text-gray-900 dark:text-gray-100;
  @apply transition-all duration-200;
  @apply focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30;
  @apply hover:border-gray-300 dark:hover:border-dark-500;
  @apply cursor-pointer;
}

.select-trigger-open {
  @apply border-primary-500 ring-2 ring-primary-500/30;
}

.select-trigger-error {
  @apply border-red-500 focus:border-red-500 focus:ring-red-500/30;
}

.select-trigger-disabled {
  @apply cursor-not-allowed bg-gray-100 opacity-60 dark:bg-dark-900;
}

.select-value {
  @apply flex-1 truncate text-left;
}

.select-icon {
  @apply flex-shrink-0 text-gray-400 dark:text-dark-400;
}

.select-clear {
  @apply flex flex-shrink-0 cursor-pointer items-center justify-center;
  @apply rounded text-gray-400 transition-colors;
  @apply hover:text-gray-600 dark:hover:text-gray-200;
}
</style>

<style>
.select-dropdown-portal {
  @apply w-max min-w-[200px];
  @apply bg-white dark:bg-dark-800;
  @apply rounded-xl;
  @apply border border-gray-200 dark:border-dark-700;
  @apply shadow-lg shadow-black/10 dark:shadow-black/30;
  @apply overflow-hidden;
  pointer-events: auto !important;
}

/* Keep the theme panel width policy inside Reka's collision bounds. */
.select-popover.select-dropdown-portal {
  position: relative;
  z-index: 100000020;
  --select-max-width: min(var(--reka-popover-content-available-width, calc(100vw - 16px)), var(--select-dialog-width, 100vw));
  min-width: min(max(200px, var(--reka-popover-trigger-width, 0px)), var(--select-max-width));
  max-width: var(--select-max-width);
  max-height: var(--reka-popover-content-available-height);
  display: flex;
  flex-direction: column;
}
.select-popover--match.select-dropdown-portal {
  width: var(--reka-popover-trigger-width);
  min-width: 0;
}
.select-popover-list {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.select-popover .select-search { flex: none; }
.select-popover .select-search-input,
.select-popover .select-options { min-width: 0; min-height: 0; }

.select-popover[data-state='open'] { animation: select-popover-in 200ms ease; }
.select-popover[data-state='closed'] { animation: select-popover-out 200ms ease; }
.select-popover[data-state='closed'],
.select-popover[data-state='closed'] .select-option { pointer-events: none !important; }
@keyframes select-popover-in {
  from { opacity: 0; transform: translateY(-8px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes select-popover-out {
  from { opacity: 1; transform: translateY(0); }
  to { opacity: 0; transform: translateY(-8px); }
}
@media (prefers-reduced-motion: reduce) {
  .select-popover[data-state] { animation: none; }
}

.select-dropdown-portal .select-search {
  @apply flex items-center gap-2 px-3 py-2;
  @apply border-b border-gray-100 dark:border-dark-700;
}

.select-dropdown-portal .select-search-input {
  @apply flex-1 bg-transparent text-sm;
  @apply text-gray-900 dark:text-gray-100;
  @apply placeholder:text-gray-400 dark:placeholder:text-dark-400;
  @apply focus:outline-none;
}

.select-dropdown-portal .select-options {
  @apply max-h-80 overflow-y-auto py-1 outline-none;
}

.select-dropdown-portal .select-option {
  @apply flex items-center justify-between gap-2;
  @apply px-4 py-2.5 text-sm;
  @apply text-gray-700 dark:text-gray-300;
  @apply cursor-pointer transition-colors duration-150;
  @apply hover:bg-gray-50 dark:hover:bg-dark-700;
  pointer-events: auto !important;
}

.select-dropdown-portal .select-option-selected {
  @apply bg-primary-50 dark:bg-primary-900/20;
  @apply text-primary-700 dark:text-primary-300;
}

.select-dropdown-portal .select-option-focused,
.select-popover .select-option[data-highlighted]:not([data-disabled]) {
  @apply bg-gray-100 dark:bg-dark-700;
}

body:has(.st-root) .select-popover .select-option[data-highlighted]:not([data-disabled], .select-option-selected) {
  background: var(--st-bg-soft) !important;
}

.select-dropdown-portal .select-option-disabled {
  @apply cursor-not-allowed opacity-40;
}

.select-dropdown-portal .select-option-group {
  @apply cursor-default select-none;
  @apply bg-gray-50 dark:bg-dark-900;
  @apply text-[11px] font-bold uppercase tracking-wider;
  @apply text-gray-500 dark:text-gray-400;
}

.select-dropdown-portal .select-option-group:hover {
  @apply bg-gray-50 dark:bg-dark-900;
}

.select-dropdown-portal .select-option-label {
  @apply flex-1 min-w-0 truncate text-left;
}

.select-dropdown-portal .select-empty {
  @apply px-4 py-8 text-center text-sm;
  @apply text-gray-500 dark:text-dark-400;
}

.select-dropdown-enter-active,
.select-dropdown-leave-active {
  transition: all 0.2s ease;
}

.select-dropdown-enter-from,
.select-dropdown-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
</style>
