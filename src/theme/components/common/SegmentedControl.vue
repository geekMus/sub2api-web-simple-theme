<script setup lang="ts" generic="T extends string | number | boolean">
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui'
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'

const props = withDefaults(defineProps<{
  modelValue?: T
  options: readonly { value: T; label: string; disabled?: boolean }[]
  label: string
  size?: 'regular' | 'compact'
  layout?: 'wrap' | 'scroll' | 'mobile-stack'
}>(), { size: 'regular', layout: 'wrap' })
const emit = defineEmits<{ 'update:modelValue': [value: T] }>()

const root = useTemplateRef<HTMLDivElement>('root')
// Reka's as-child slots render this div outside Vue's automatic parent scope propagation.
const parentScopeId = getCurrentInstance()?.vnode.scopeId
const parentScopeAttrs = parentScopeId ? { [parentScopeId]: '' } : {}

// Reka's value type excludes booleans. Type-prefixed keys keep the public values intact.
const optionKey = (value: T) => `${typeof value}:${value}`
const selectedKey = computed(() => {
  const option = props.options.find(option => option.value === props.modelValue)
  return option ? optionKey(option.value) : null
})
const indicator = ref({ x: 0, y: 0, width: 0, height: 0, radius: '', visible: false })
const animated = ref(false)
const indicatorStyle = computed(() => ({
  transform: `translate(${indicator.value.x}px, ${indicator.value.y}px)`,
  width: `${indicator.value.width}px`,
  height: `${indicator.value.height}px`,
  borderRadius: indicator.value.radius,
  opacity: indicator.value.visible ? 1 : 0,
}))
let observer: ResizeObserver | undefined
let frame = 0
let disposed = false

function buttons(): HTMLButtonElement[] {
  return root.value ? Array.from(root.value.querySelectorAll<HTMLButtonElement>('.st-seg__item')) : []
}

// offset* uses layout dimensions, so a parent's entrance transform cannot move the target.
function measure(layoutChanged = false) {
  const selected = buttons().find(button => button.getAttribute('aria-pressed') === 'true')
  if (!root.value?.offsetWidth || !selected?.offsetWidth) {
    indicator.value.visible = false
    animated.value = false
    return
  }
  const target = {
    x: selected.offsetLeft, y: selected.offsetTop,
    width: selected.offsetWidth, height: selected.offsetHeight,
    radius: getComputedStyle(selected).borderRadius, visible: true,
  }
  const previous = indicator.value
  if (Object.keys(target).every(key => target[key as keyof typeof target] === previous[key as keyof typeof previous])) return
  if (layoutChanged || !previous.visible) {
    animated.value = false
    cancelAnimationFrame(frame)
    indicator.value = target
    // Commit the first/layout position without a transition before enabling user motion.
    void nextTick(() => {
      if (disposed) return
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => { if (!disposed) animated.value = true })
      })
    })
  } else indicator.value = target
}

function observeLayout() {
  observer?.disconnect()
  if (!root.value) return
  observer?.observe(root.value)
  buttons().forEach(button => observer?.observe(button))
  measure(true)
}

function choose(key: unknown) {
  const option = props.options.find(option => optionKey(option.value) === key)
  // A pressed segment cannot clear the selection.
  if (option && !option.disabled && option.value !== props.modelValue) emit('update:modelValue', option.value)
}

watch(() => props.modelValue, () => measure(), { flush: 'post' })
watch(() => props.options, observeLayout, { deep: true, flush: 'post' })
onMounted(() => {
  observer = new ResizeObserver(() => measure(true))
  observeLayout()
})
onBeforeUnmount(() => {
  disposed = true
  observer?.disconnect()
  cancelAnimationFrame(frame)
})
</script>

<template>
  <ToggleGroupRoot as-child type="single" :model-value="selectedKey" @update:model-value="choose">
    <div ref="root" v-bind="parentScopeAttrs" class="st-seg st-seg--control"
      :class="[`st-seg--${size}`, `st-seg--${layout}`, { 'st-seg--ready': indicator.visible, 'st-seg--motion': animated }]"
      :aria-label="label">
      <span class="st-seg__indicator" :style="indicatorStyle" aria-hidden="true"></span>
      <ToggleGroupItem v-for="option in options" :key="optionKey(option.value)" as-child
        :value="optionKey(option.value)" :disabled="option.disabled">
        <button type="button" class="st-seg__item" :class="{ 'st-seg__item--active': modelValue === option.value }"
          :disabled="option.disabled">
          <slot name="option" :option="option">{{ option.label }}</slot>
        </button>
      </ToggleGroupItem>
    </div>
  </ToggleGroupRoot>
</template>
