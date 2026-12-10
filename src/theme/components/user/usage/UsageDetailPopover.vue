<script setup lang="ts">
import { onBeforeUnmount, shallowRef } from 'vue'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import Icon from '@/theme/components/icons/Icon.vue'

defineProps<{
  label: string
  contentClass?: string
}>()

const mode = shallowRef<'closed' | 'hover' | 'activated'>('closed')
let closeTimer: ReturnType<typeof setTimeout> | undefined

function cancelHoverClose() {
  clearTimeout(closeTimer)
  closeTimer = undefined
}

function onOpenChange(open: boolean) {
  cancelHoverClose()
  mode.value = open ? 'activated' : 'closed'
}

function onTriggerEnter(event: PointerEvent) {
  // Touch can generate compatibility mouse events; only a real mouse previews details.
  if (event.pointerType !== 'mouse') return
  cancelHoverClose()
  if (mode.value === 'closed') mode.value = 'hover'
}

function onContentEnter(event: PointerEvent) {
  if (event.pointerType === 'mouse') cancelHoverClose()
}

function onPointerLeave(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || mode.value !== 'hover') return
  cancelHoverClose()
  // Keep the preview open while the pointer crosses the gap to the portaled card.
  closeTimer = setTimeout(() => {
    closeTimer = undefined
    if (mode.value === 'hover') mode.value = 'closed'
  }, 120)
}

function onCloseAutoFocus(event: Event) {
  const content = event.target
  // A hover preview must not move focus to its trigger when dismissed.
  if (content instanceof HTMLElement && !content.contains(content.ownerDocument.activeElement)) {
    event.preventDefault()
  }
}

onBeforeUnmount(cancelHoverClose)
</script>

<template>
  <PopoverRoot :open="mode !== 'closed'" @update:open="onOpenChange">
    <PopoverTrigger as-child>
      <button
        type="button"
        class="ulog-info"
        :aria-label="label"
        @pointerenter="onTriggerEnter"
        @pointerleave="onPointerLeave"
      >
        <Icon name="infoCircle" size="xs" :stroke-width="3" aria-hidden="true" />
      </button>
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        class="ulog-pop"
        :class="contentClass"
        :aria-label="label"
        side="top"
        :side-offset="8"
        align="end"
        :collision-padding="10"
        @pointerenter="onContentEnter"
        @pointerleave="onPointerLeave"
        @open-auto-focus.prevent
        @close-auto-focus="onCloseAutoFocus"
      >
        <slot />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
