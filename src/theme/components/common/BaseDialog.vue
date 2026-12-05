<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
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

/*
 * 离场快照：关闭请求到达时，父组件通常会在同一 tick 清空选中的详情/标题，
 * 但 Reka 还要播放 200ms 退场动画。先把当前标题、正文和底部操作缓存下来，
 * 离场期间渲染快照，动画结束后再随内容一起卸载，避免闪回默认标题/空内容。
 */
const lastOpenTitle = ref(props.title)
const lastOpenEyebrow = ref(props.eyebrow)
const isClosing = ref(false)
const closingBodyHtml = ref('')
const closingFooterHtml = ref('')
const bodyRef = ref<HTMLElement | null>(null)
const footerRef = ref<HTMLElement | null>(null)
const closingBodyRef = ref<HTMLElement | null>(null)
let closingFormState: Array<{ value: string; checked: boolean; selectedIndex: number }> = []
let closingScrollTop = 0

const displayTitle = computed(() => (isClosing.value ? lastOpenTitle.value : props.title))
const displayEyebrow = computed(() => (isClosing.value ? lastOpenEyebrow.value : props.eyebrow))

watch(
  () => [props.show, props.title, props.eyebrow] as const,
  ([show, title, eyebrow]) => {
    if (!show) return
    lastOpenTitle.value = title
    lastOpenEyebrow.value = eyebrow
  },
  { immediate: true, flush: 'pre' },
)

watch(
  () => props.show,
  (show, previous) => {
    if (!show && previous) {
      const body = bodyRef.value
      closingScrollTop = body?.scrollTop ?? 0
      closingFormState = Array.from(
        body?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
          'input, textarea, select',
        ) ?? [],
      ).map((el) => ({
        value: el.value,
        checked: el instanceof HTMLInputElement ? el.checked : false,
        selectedIndex: el instanceof HTMLSelectElement ? el.selectedIndex : -1,
      }))
      closingBodyHtml.value = body?.innerHTML ?? ''
      closingFooterHtml.value = footerRef.value?.innerHTML ?? ''
      isClosing.value = true
      void nextTick(() => {
        const snapshot = closingBodyRef.value
        if (!snapshot) return
        snapshot
          .querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
            'input, textarea, select',
          )
          .forEach((el, index) => {
            const state = closingFormState[index]
            if (!state) return
            if (el instanceof HTMLSelectElement) el.selectedIndex = state.selectedIndex
            else {
              el.value = state.value
              if (el instanceof HTMLInputElement) el.checked = state.checked
            }
          })
        snapshot.scrollTop = closingScrollTop
      })
      return
    }
    if (show) {
      isClosing.value = false
      closingBodyHtml.value = ''
      closingFooterHtml.value = ''
      closingFormState = []
    }
  },
  { flush: 'pre' },
)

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
  <!-- Reka 负责测量、锁定滚动和焦点，用户端样式统一补偿宽度。 -->
  <ConfigProvider :scroll-body="false">
    <DialogRoot :open="show" @update:open="handleOpenChange">
      <DialogPortal>
        <DialogOverlay
          class="modal-overlay st-dialog-overlay"
          :class="{ 'st-dialog-overlay--simple': isUserShell }"
          :style="zIndexStyle"
        >
          <DialogContent
            :class="['modal-content', widthClasses, { 'modal-content--simple': isUserShell }]"
            :aria-describedby="undefined"
            aria-modal="true"
            @escape-key-down="handleEscape"
            @pointer-down-outside="handleOutside"
          >
            <div class="modal-header">
              <div class="modal-heading">
                <p v-if="displayEyebrow" class="modal-eyebrow">{{ displayEyebrow }}</p>
                <DialogTitle as="h3" class="modal-title">{{ displayTitle }}</DialogTitle>
              </div>
              <DialogClose
                v-if="showCloseButton"
                class="modal-close -mr-2 rounded-xl p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30 focus-visible:ring-offset-2 dark:text-dark-500 dark:hover:bg-dark-700 dark:hover:text-dark-300 dark:focus-visible:ring-offset-dark-900"
                aria-label="Close modal"
              >
                <Icon name="x" size="md" />
              </DialogClose>
            </div>
            <div v-if="!isClosing" ref="bodyRef" class="modal-body">
              <slot />
            </div>
            <div v-else ref="closingBodyRef" class="modal-body" v-html="closingBodyHtml"></div>
            <div v-if="!isClosing && $slots.footer" ref="footerRef" class="modal-footer">
              <slot name="footer" />
            </div>
            <div v-else-if="isClosing && closingFooterHtml" class="modal-footer" v-html="closingFooterHtml"></div>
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
