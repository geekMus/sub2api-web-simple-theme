<script setup lang="ts">
import { computed } from 'vue'
import { ConfigProvider, DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogClose } from 'reka-ui'
import Icon from '@/theme/components/icons/Icon.vue'
import { useUserShell } from '@/composables/useUserShell'

type DialogWidth = 'narrow' | 'normal' | 'wide' | 'extra-wide' | 'full'

interface Props {
  show: boolean
  title: string
  width?: DialogWidth
  closeOnEscape?: boolean
  closeOnClickOutside?: boolean
  showCloseButton?: boolean
  zIndex?: number
  /** 用户端弹窗顶部的极小号说明行（仅 simple 外壳渲染） */
  eyebrow?: string
}

const props = withDefaults(defineProps<Props>(), {
  width: 'normal',
  closeOnEscape: true,
  closeOnClickOutside: false,
  showCloseButton: true,
  zIndex: 50,
  eyebrow: ''
})

const emit = defineEmits<{ close: [] }>()
const isUserShell = useUserShell()
const zIndexStyle = computed(() => props.zIndex !== 50 ? { zIndex: props.zIndex } : undefined)
const widthClasses = computed(() => {
  const widths: Record<DialogWidth, string> = {
    narrow: 'max-w-lg',
    normal: 'max-w-2xl',
    wide: 'w-full sm:max-w-3xl md:max-w-4xl lg:max-w-5xl xl:max-w-6xl',
    'extra-wide': 'w-full sm:max-w-4xl md:max-w-5xl lg:max-w-6xl xl:max-w-7xl',
    full: 'w-full sm:max-w-5xl md:max-w-6xl lg:max-w-7xl xl:max-w-[88rem]'
  }
  return widths[props.width]
})

function handleOpenChange(open: boolean) {
  if (!open && props.show) emit('close')
}

function handleEscape(event: KeyboardEvent) {
  if (!props.closeOnEscape) event.preventDefault()
}

function handleOutside(event: Event) {
  if (!props.closeOnClickOutside) event.preventDefault()
}
</script>

<template>
  <!-- 用户外壳已保留滚动条 gutter，禁止重复补偿 body 宽度，由 Reka 负责滚动锁及焦点。 -->
  <ConfigProvider :scroll-body="false">
    <DialogRoot :open="show" @update:open="handleOpenChange">
      <DialogPortal>
        <DialogOverlay class="modal-overlay" :style="zIndexStyle">
          <DialogContent
            :class="['modal-content', widthClasses, { 'modal-content--simple': isUserShell }]"
            :aria-describedby="undefined"
            aria-modal="true"
            @escape-key-down="handleEscape"
            @pointer-down-outside="handleOutside"
          >
            <div class="modal-header">
              <div class="modal-heading">
                <p v-if="eyebrow" class="modal-eyebrow">{{ eyebrow }}</p>
                <DialogTitle as="h3" class="modal-title">{{ title }}</DialogTitle>
              </div>
              <DialogClose
                v-if="showCloseButton"
                class="modal-close -mr-2 rounded-xl p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30 focus-visible:ring-offset-2 dark:text-dark-500 dark:hover:bg-dark-700 dark:hover:text-dark-300 dark:focus-visible:ring-offset-dark-900"
                aria-label="Close modal"
              >
                <Icon name="x" size="md" />
              </DialogClose>
            </div>
            <div class="modal-body">
              <slot />
            </div>
            <div v-if="$slots.footer" class="modal-footer">
              <slot name="footer" />
            </div>
          </DialogContent>
        </DialogOverlay>
      </DialogPortal>
    </DialogRoot>
  </ConfigProvider>
</template>

<style scoped>
/* 与旧 modal 过渡保持一致，Reka Presence 在离场动画结束后卸载。 */
.modal-overlay[data-state='open'] { animation: modal-fade-in 250ms ease-out backwards; }
.modal-overlay[data-state='closed'] { animation: modal-fade-out 200ms ease-in both; }
.modal-content[data-state='open'] { animation: modal-scale-in 250ms ease-out backwards; }
.modal-content[data-state='closed'] { animation: modal-scale-out 200ms ease-in both; }

@keyframes modal-fade-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes modal-fade-out { from { opacity: 1; } to { opacity: 0; } }
@keyframes modal-scale-in {
  from { transform: scale(0.95); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}
@keyframes modal-scale-out {
  from { transform: scale(1); opacity: 1; }
  to { transform: scale(0.95); opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .modal-overlay[data-state], .modal-content[data-state] { animation: none; }
}
</style>
