<script setup lang="ts" generic="T extends string | number | boolean">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(defineProps<{
  modelValue?: T
  options: readonly { value: T; label: string; disabled?: boolean }[]
  label: string
  size?: 'regular' | 'compact'
  layout?: 'wrap' | 'scroll' | 'mobile-stack'
}>(), { size: 'regular', layout: 'wrap' })
const emit = defineEmits<{ 'update:modelValue': [value: T] }>()

const root = ref<HTMLElement>()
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

function choose(value: T) {
  const option = props.options.find(option => option.value === value)
  if (!option || option.disabled || value === props.modelValue) return
  emit('update:modelValue', value)
}

// Buttons keep native Tab / Enter / Space behavior; arrows move focus without fetching data.
function onKeydown(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  const items = buttons().filter(button => !button.disabled)
  const index = items.indexOf(event.target as HTMLButtonElement)
  if (index < 0) return
  let next: number
  switch (event.key) {
    case 'ArrowRight': case 'ArrowDown': next = (index + 1) % items.length; break
    case 'ArrowLeft': case 'ArrowUp': next = (index - 1 + items.length) % items.length; break
    case 'Home': next = 0; break
    case 'End': next = items.length - 1; break
    default: return
  }
  event.preventDefault()
  items[next]?.focus()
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
  <div ref="root" class="st-seg st-seg--control"
    :class="[`st-seg--${size}`, `st-seg--${layout}`, { 'st-seg--ready': indicator.visible, 'st-seg--motion': animated }]"
    role="group" :aria-label="label" @keydown="onKeydown">
    <span class="st-seg__indicator" :style="indicatorStyle" aria-hidden="true"></span>
    <button v-for="option in options" :key="`${typeof option.value}:${option.value}`" type="button"
      class="st-seg__item" :class="{ 'st-seg__item--active': modelValue === option.value }"
      :aria-pressed="modelValue === option.value" :disabled="option.disabled" @click="choose(option.value)">
      <slot name="option" :option="option">{{ option.label }}</slot>
    </button>
  </div>
</template>
