<template>
  <Teleport to="body">
    <!-- 右上角：管理端沿用全部提示；用户端只放显式 notify（支付失败这类长文案） -->
    <div
      class="st-toast pointer-events-none fixed right-4 top-4 z-[9999] space-y-3"
      :style="isAdminPage ? undefined : { zIndex: 100000050 }"
      aria-live="polite"
      aria-atomic="true"
    >
      <TransitionGroup
        enter-active-class="transition ease-out duration-300"
        enter-from-class="opacity-0 translate-x-full"
        enter-to-class="opacity-100 translate-x-0"
        leave-active-class="transition ease-in duration-200"
        leave-from-class="opacity-100 translate-x-0"
        leave-to-class="opacity-0 translate-x-full"
      >
        <div
          v-for="toast in rightToasts"
          :key="toast.id"
          :class="[
            'st-toast__item pointer-events-auto min-w-[320px] max-w-md overflow-hidden rounded-lg shadow-lg',
            'bg-ui-bg',
            'border-l-4',
            getBorderColor(toast.type)
          ]"
        >
          <div class="p-4">
            <div class="flex items-start gap-3">
              <!-- Icon -->
              <div class="mt-0.5 flex-shrink-0">
                <Icon
                  :name="getToastIconName(toast.type)"
                  size="md"
                  :class="getIconColor(toast.type)"
                  aria-hidden="true"
                />
              </div>

              <!-- Content -->
              <div class="min-w-0 flex-1">
                <p v-if="toast.title" class="text-sm font-semibold text-ui dark:text-white">
                  {{ toast.title }}
                </p>
                <p
                  :class="[
                    'text-sm leading-relaxed',
                    toast.title
                      ? 'mt-1 text-ui-2'
                      : 'text-ui dark:text-white'
                  ]"
                >
                  {{ toast.message }}
                </p>
              </div>

              <!-- Close button -->
              <button
                @click="removeToast(toast.id)"
                class="-m-1 flex-shrink-0 rounded p-1 text-ui-3 transition-colors hover:bg-ui-soft hover:text-ui-2 dark:hover:text-ui-3"
                aria-label="Close notification"
              >
                <Icon name="x" size="sm" />
              </button>
            </div>
          </div>

          <!-- Progress bar -->
          <div v-if="toast.duration" class="h-1 bg-ui-soft">
            <div
              :class="['h-full toast-progress', getProgressBarColor(toast.type)]"
              :style="{ animationDuration: `${toast.duration}ms` }"
            ></div>
          </div>
        </div>
      </TransitionGroup>
    </div>

    <!-- 用户端：底部居中的一句话回执，点一下即关 -->
    <div v-if="!isAdminPage" class="st-toast-stack" role="status" aria-live="polite">
      <TransitionGroup
        enter-active-class="st-toast-pill-enter-active"
        enter-from-class="st-toast-pill-enter-from"
        leave-active-class="st-toast-pill-leave-active"
        leave-to-class="st-toast-pill-leave-to"
      >
        <button
          v-for="toast in toastItems"
          :key="toast.id"
          type="button"
          class="st-toast-pill"
          :class="`is-${toast.type}`"
          @click="removeToast(toast.id)"
        >
          <Icon :name="getToastIconName(toast.type)" size="sm" class="st-toast-pill__icon" aria-hidden="true" />
          <span class="st-toast-pill__text">{{ toast.message }}</span>
        </button>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import Icon from '@/theme/components/icons/Icon.vue'
import { useAppStore } from '@/stores/app'
import type { Toast } from '@/types'

type ToastVariant = 'toast' | 'notify'
type ToastItem = Toast & { variant?: ToastVariant }

const appStore = useAppStore()
const route = useRoute()

/**
 * 管理端保持原来的右上角通知列表；用户端默认走底部 toast。
 * 判定口径与 App.vue 的外壳判定一致，避免管理端误用用户端样式。
 */
const isAdminPage = computed(
  () => route.meta?.requiresAdmin === true || String(route.path ?? '').startsWith('/admin'),
)

const allToasts = computed(() => appStore.toasts as ToastItem[])

/** 不自动消失，或显式标记 notify 的，仍走右上角卡片。 */
const isNotify = (toast: ToastItem): boolean =>
  toast.variant === 'notify' || toast.duration === undefined

const rightToasts = computed(() =>
  isAdminPage.value ? allToasts.value : allToasts.value.filter(isNotify),
)

/** 底部最多同时显示 3 条，超出时只保留最新的。 */
const toastItems = computed(() =>
  isAdminPage.value ? [] : allToasts.value.filter((toast) => !isNotify(toast)).slice(-3),
)

const getToastIconName = (type: string): 'checkCircle' | 'xCircle' | 'exclamationTriangle' | 'infoCircle' => {
  switch (type) {
    case 'success':
      return 'checkCircle'
    case 'error':
      return 'xCircle'
    case 'warning':
      return 'exclamationTriangle'
    case 'info':
    default:
      return 'infoCircle'
  }
}

const getIconColor = (type: string): string => {
  const colors: Record<string, string> = {
    success: 'text-ok',
    error: 'text-danger',
    warning: 'text-warn',
    info: 'text-brand-text'
  }
  return colors[type] || colors.info
}

const getBorderColor = (type: string): string => {
  const colors: Record<string, string> = {
    success: 'border-ok',
    error: 'border-danger',
    warning: 'border-warn',
    info: 'border-brand-line'
  }
  return colors[type] || colors.info
}

const getProgressBarColor = (type: string): string => {
  const colors: Record<string, string> = {
    success: 'bg-ok-soft',
    error: 'bg-danger-soft',
    warning: 'bg-warn-soft',
    info: 'bg-brand-soft'
  }
  return colors[type] || colors.info
}

const removeToast = (id: string) => {
  appStore.hideToast(id)
}
</script>

<style scoped>
.toast-progress {
  width: 100%;
  animation-name: toast-progress-shrink;
  animation-timing-function: linear;
  animation-fill-mode: forwards;
}

@keyframes toast-progress-shrink {
  from {
    width: 100%;
  }
  to {
    width: 0%;
  }
}

/* ---- 用户端底部 toast ---- */
.st-toast-stack {
  position: fixed;
  left: 50%;
  bottom: 28px;
  z-index: 100000050;
  display: flex;
  flex-direction: column-reverse;
  align-items: center;
  gap: 8px;
  width: max-content;
  max-width: min(92vw, 440px);
  transform: translateX(-50%);
  pointer-events: none;
}

.st-toast-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
  padding: 9px 14px;
  border: 1px solid var(--st-line);
  border-radius: 12px;
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
  color: var(--st-ink);
  font-size: 0.82rem;
  line-height: 1.4;
  text-align: start;
  cursor: pointer;
  pointer-events: auto;
}

.dark .st-toast-pill { background: var(--st-bg-soft); border-color: var(--st-line-2); }

.st-toast-pill__icon { flex: none; }
.st-toast-pill.is-success .st-toast-pill__icon { color: var(--st-ok); }
.st-toast-pill.is-error .st-toast-pill__icon { color: var(--st-danger); }
.st-toast-pill.is-warning .st-toast-pill__icon { color: var(--st-warn); }
.st-toast-pill.is-info .st-toast-pill__icon { color: var(--st-brand-text); }

.st-toast-pill__text {
  display: -webkit-box;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.st-toast-pill-enter-active { transition: opacity 180ms ease-out, transform 180ms ease-out; }
.st-toast-pill-enter-from { opacity: 0; transform: translateY(8px); }
.st-toast-pill-leave-active { transition: opacity 140ms ease-in, transform 140ms ease-in; }
.st-toast-pill-leave-to { opacity: 0; transform: translateY(6px); }

@media (prefers-reduced-motion: reduce) {
  .st-toast-pill-enter-active,
  .st-toast-pill-leave-active { transition: none; }
}
</style>
