<template>
  <!-- 用户端公告弹窗：reka Dialog 负责焦点陷阱 / Esc / 遮罩点击；外观仍是 ann-modal* -->
  <DialogRoot :open="userOpen" @update:open="onOpenChange">
    <DialogPortal>
      <DialogOverlay as-child>
        <div class="ann-modal" />
      </DialogOverlay>
      <DialogContent as-child aria-modal="true" :aria-label="dialogAnnouncement?.title">
        <div class="ann-modal__panel">
          <span class="ann-modal__rule" aria-hidden="true"></span>

          <header class="ann-modal__head">
            <div class="ann-modal__meta">
              <span class="ann-modal__eyebrow">{{ t('announcements.title') }}</span>
              <span v-if="!preview" class="ann-modal__badge">
                <span class="ann-modal__badge-dot" aria-hidden="true"></span>
                {{ t('announcements.unread') }}
              </span>
              <button
                type="button"
                class="ann-modal__close"
                :aria-label="t('common.close')"
                @click="handleDismiss"
              >
                <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" stroke-linecap="round" />
                </svg>
              </button>
            </div>

            <h2 class="ann-modal__title">{{ dialogAnnouncement?.title }}</h2>
            <p class="ann-modal__time st-num">{{ formatRelativeWithDateTime(dialogAnnouncement?.created_at ?? '') }}</p>
          </header>

          <div class="ann-modal__body">
            <div
              class="ann-modal__content markdown-body prose prose-sm max-w-none dark:prose-invert"
              v-html="renderedContent"
            ></div>
          </div>

          <footer class="ann-modal__foot">
            <button
              type="button"
              class="st-btn st-btn--primary ann-modal__cta"
              data-testid="announcement-popup-dismiss"
              @click="handleDismiss"
            >
              <svg v-if="preview" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M4 4l8 8M12 4l-8 8" stroke-linecap="round" />
              </svg>
              <svg v-else viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M3 8.5l3.2 3.2L13 5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              {{ preview ? t('common.close') : t('announcements.markRead') }}
            </button>
          </footer>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>

  <!-- 管理端：保持原始结构与配色（管理端界面冻结） -->
  <Teleport to="body">
    <Transition name="popup-fade">
      <!-- 管理端：保持原始结构与配色（管理端界面冻结） -->
      <div
        v-if="adminPresentation && displayedAnnouncement"
        class="fixed inset-0 z-[120] flex items-start justify-center overflow-y-auto bg-gradient-to-br from-black/70 via-black/60 to-black/70 p-4 pt-[8vh] backdrop-blur-md"
      >
        <div
          class="w-full max-w-[680px] overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-black/5 dark:bg-dark-800 dark:ring-white/10"
          @click.stop
        >
          <!-- Header with warm gradient -->
          <div class="relative overflow-hidden border-b border-amber-100/80 bg-gradient-to-br from-amber-50/80 via-orange-50/50 to-yellow-50/30 px-8 py-6 dark:border-dark-700/50 dark:from-amber-900/20 dark:via-orange-900/10 dark:to-yellow-900/5">
            <!-- Decorative background -->
            <div class="absolute right-0 top-0 h-full w-64 bg-gradient-to-l from-orange-100/30 to-transparent dark:from-orange-900/20"></div>
            <div class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-gradient-to-br from-amber-400/20 to-orange-500/20 blur-3xl"></div>
            <div class="absolute -left-4 -bottom-4 h-24 w-24 rounded-full bg-gradient-to-tr from-yellow-400/20 to-amber-500/20 blur-2xl"></div>

            <div class="relative z-10">
              <!-- Icon and badge -->
              <div class="mb-3 flex items-center gap-2">
                <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-lg shadow-amber-500/30">
                  <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                </div>
                <span class="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 px-2.5 py-1 text-xs font-medium text-white shadow-lg shadow-amber-500/30">
                  <span class="relative flex h-2 w-2">
                    <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75"></span>
                    <span class="relative inline-flex h-2 w-2 rounded-full bg-white"></span>
                  </span>
                  {{ t('announcements.unread') }}
                </span>
              </div>

              <!-- Title -->
              <h2 class="mb-2 text-2xl font-bold leading-tight text-gray-900 dark:text-white">
                {{ displayedAnnouncement.title }}
              </h2>

              <!-- Time -->
              <div class="flex items-center gap-1.5 text-sm text-gray-600 dark:text-gray-400">
                <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <time>{{ formatRelativeWithDateTime(displayedAnnouncement.created_at) }}</time>
              </div>
            </div>
          </div>

          <!-- 管理端保留原生滚动条。 -->
          <div class="max-h-[50vh] overflow-y-auto bg-white px-8 py-8 dark:bg-dark-800">
            <div class="relative">
              <div class="absolute bottom-0 left-0 top-0 w-1 rounded-full bg-gradient-to-b from-amber-500 via-orange-500 to-yellow-500"></div>
              <div class="pl-6">
                <div
                  class="markdown-body prose prose-sm max-w-none dark:prose-invert"
                  v-html="renderedContent"
                ></div>
              </div>
            </div>
          </div>

          <!-- Footer -->
          <div class="border-t border-gray-100 bg-gray-50/50 px-8 py-5 dark:border-dark-700 dark:bg-dark-900/30">
            <div class="flex items-center justify-end">
              <button
                @click="handleDismiss"
                data-testid="announcement-popup-dismiss"
                class="rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-6 py-2.5 text-sm font-medium text-white shadow-lg shadow-amber-500/30 transition-all hover:shadow-xl hover:scale-105"
              >
                <span class="flex items-center gap-2">
                  <svg v-if="preview" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  <svg v-else class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  {{ preview ? t('common.close') : t('announcements.markRead') }}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot } from 'reka-ui'
import { renderAnnouncementHtml } from '@/theme/utils/announcementMarkdown'
import { useAnnouncementStore } from '@/stores/announcements'
import { formatRelativeWithDateTime } from '@/utils/format'
import type { Announcement, UserAnnouncement } from '@/types'
// 两端富文本：本组件同时服务用户端弹窗与管理端预览。
// - 用户端（body 内有 .st-root）：命中 user/ 里带作用域的声明，特异性更高，用户端样式说了算；
// - 管理端（body 内无 .st-root）：作用域声明不生效，回落到这份无作用域的管理端样式（管理端冻结）。
import '@/theme/styles/user/announcement-markdown.css'

type PreviewAnnouncement = Pick<Announcement | UserAnnouncement, 'title' | 'content' | 'created_at'>

const props = withDefaults(defineProps<{
  announcement?: PreviewAnnouncement | null
  preview?: boolean
}>(), {
  announcement: null,
  preview: false,
})

const emit = defineEmits<{
  close: []
}>()

const { t } = useI18n()
const route = useRoute()
const adminPresentation = computed(() => props.preview || route?.meta.requiresAdmin === true)
const announcementStore = useAnnouncementStore()
const displayedAnnouncement = computed(() => (
  props.preview ? props.announcement : announcementStore.currentPopup
))

/** 关闭动画期间 currentPopup 已被清空，保留最后一条内容用于离场渲染 */
const lastAnnouncement = ref<PreviewAnnouncement | null>(null)
watch(displayedAnnouncement, (popup) => {
  if (popup) lastAnnouncement.value = popup
}, { immediate: true })
const dialogAnnouncement = computed(() => displayedAnnouncement.value ?? lastAnnouncement.value)
const userOpen = computed(() => Boolean(displayedAnnouncement.value) && !adminPresentation.value)
function onOpenChange(open: boolean) {
  if (!open) handleDismiss()
}
const renderedContent = computed(() => renderAnnouncementHtml(dialogAnnouncement.value?.content))

function handleDismiss() {
  if (props.preview) {
    emit('close')
    return
  }
  announcementStore.dismissPopup()
}

// 用户端弹窗的滚动锁交给 reka Dialog；管理端预览弹窗没有 Dialog，仍需手动锁。
watch(
  displayedAnnouncement,
  (popup) => {
    if (!adminPresentation.value) return
    document.body.style.overflow = popup ? 'hidden' : ''
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (adminPresentation.value) document.body.style.overflow = ''
})
</script>

<style scoped>
/* ==========================================================================
   用户端公告弹窗 —— 与项目其它弹窗同一套语言（user-dialog.css）：
   圆角面板 + 顶部品牌细线 + 三段式（头/正文/底），颜色全部走 --st-* 变量，
   亮色/暗色随主题自动切换，不写死任何 hex。
   ========================================================================== */
.ann-modal {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 20px;
  background: var(--st-overlay);
}
.ann-modal[data-state='open'] { animation: ann-overlay-in 160ms ease; }
.ann-modal[data-state='closed'] { animation: ann-overlay-out 120ms ease both; }

.ann-modal__panel {
  position: fixed;
  top: 50%;
  left: 50%;
  z-index: 121;
  transform: translate(-50%, -50%);
  display: flex;
  transform-origin: center;
  flex-direction: column;
  width: calc(100vw - 40px);
  max-width: 560px;
  max-height: min(82vh, 680px);
  overflow: hidden;
  border: 1px solid var(--st-line);
  border-radius: 22px;
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
}

/* 顶部识别线：与项目弹窗一致 */
.ann-modal__rule {
  position: absolute;
  inset: 0 0 auto;
  height: 2px;
  background: linear-gradient(90deg, var(--st-brand) 0%, color-mix(in srgb, var(--st-brand) 25%, transparent) 45%, transparent 75%);
  pointer-events: none;
}

.ann-modal__head { padding: 26px 26px 14px; }

.ann-modal__meta { display: flex; align-items: center; gap: 10px; min-height: 30px; }

.ann-modal__eyebrow {
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--st-brand-text);
}

.ann-modal__badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--st-brand-line);
  background: var(--st-brand-soft);
  font-size: 0.68rem;
  font-weight: 600;
  color: var(--st-brand-text);
}
.ann-modal__badge-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--st-brand-text);
}

.ann-modal__close {
  display: grid;
  place-items: center;
  flex: none;
  width: 34px;
  height: 34px;
  margin-left: auto;
  padding: 0;
  border: 1px solid var(--st-line);
  border-radius: 11px;
  background: var(--st-bg-soft);
  color: var(--st-ink-3);
  cursor: pointer;
  transition: color var(--st-t) var(--st-ease), border-color var(--st-t) var(--st-ease),
    background-color var(--st-t) var(--st-ease), transform var(--st-t-fast) var(--st-ease);
}
.ann-modal__close:hover { background: var(--st-bg-sink); border-color: var(--st-line-2); color: var(--st-ink); }
.ann-modal__close:active { transform: scale(0.94); }
.ann-modal__close:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }

.ann-modal__title {
  margin: 12px 0 0;
  font-family: var(--st-font-display);
  font-size: 1.32rem;
  font-weight: 650;
  line-height: 1.22;
  letter-spacing: -0.025em;
  color: var(--st-ink);
}

.ann-modal__time {
  margin: 8px 0 0;
  font-size: 0.76rem;
  color: var(--st-ink-3);
}

/* 正文：内部滚动，滚到底不贴边 */
.ann-modal__body {
  flex: 1 1 auto;
  min-height: 0;
  padding: 4px 26px 20px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.ann-modal__content { color: var(--st-ink-2); }

.ann-modal__foot {
  display: flex;
  justify-content: flex-end;
  padding: 14px 26px;
  border-top: 1px solid var(--st-line);
  background: color-mix(in srgb, var(--st-bg-soft) 70%, transparent);
}
.ann-modal__cta { display: inline-flex; align-items: center; gap: 7px; min-width: 104px; justify-content: center; }

@media (min-width: 1024px) {
  .ann-modal__panel {
    max-width: 720px;
    /* 短窗口压缩正文滚动区，给弹窗上下留白。 */
    max-height: min(610px, 72vh);
    max-height: min(610px, 72dvh);
  }
  .ann-modal__content { overflow-wrap: anywhere; }
}

/* 移动端：与项目其它用户端弹窗（新建密钥等）保持同一尺寸语言 —— 四周留白、高度 82vh、
   头/底固定、正文内部滚动，不再顶满整屏。 */
@media (max-width: 639px) {
  .ann-modal { align-items: center; padding: 18px 16px; }
  .ann-modal__panel {
    width: calc(100vw - 32px);
    max-height: 82vh;
    border-radius: 18px;
  }
  .ann-modal__head { padding: 20px 18px 12px; }
  .ann-modal__title { margin-top: 10px; font-size: 1.16rem; }
  .ann-modal__body { padding: 4px 18px 16px; }
  .ann-modal__foot { padding: 12px 18px; }
  .ann-modal__cta { width: 100%; min-height: 44px; }
}

.popup-fade-enter-active {
  transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

.popup-fade-leave-active {
  transition: all 0.2s cubic-bezier(0.4, 0, 1, 1);
}

.popup-fade-enter-from,
.popup-fade-leave-to {
  opacity: 0;
}

.ann-modal__panel[data-state='open'] { animation: ann-panel-in 180ms var(--st-ease); }
.ann-modal__panel[data-state='closed'] { animation: ann-panel-out 120ms ease both; }
@keyframes ann-overlay-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes ann-overlay-out { from { opacity: 1; } to { opacity: 0; } }
@keyframes ann-panel-in {
  from { opacity: 0; transform: translate(-50%, calc(-50% - 8px)) scale(0.98); }
  to { opacity: 1; transform: translate(-50%, -50%); }
}
@keyframes ann-panel-out {
  from { opacity: 1; transform: translate(-50%, -50%); }
  to { opacity: 0; transform: translate(-50%, calc(-50% - 4px)) scale(0.99); }
}
@media (prefers-reduced-motion: reduce) {
  .ann-modal[data-state],
  .ann-modal__panel[data-state] { animation: none; }
}

.popup-fade-enter-from > div {
  transform: scale(0.94) translateY(-12px);
  opacity: 0;
}

.popup-fade-leave-to > div {
  transform: scale(0.96) translateY(-8px);
  opacity: 0;
}

/* Scrollbar Styling —— 仅管理端（页面无 .st-root）分支的原始 div 使用 */
html:not(:has(.st-root)) .overflow-y-auto::-webkit-scrollbar {
  width: 8px;
}

html:not(:has(.st-root)) .overflow-y-auto::-webkit-scrollbar-track {
  background: transparent;
}

html:not(:has(.st-root)) .overflow-y-auto::-webkit-scrollbar-thumb {
  background: linear-gradient(to bottom, #cbd5e1, #94a3b8);
  border-radius: 4px;
}

html:not(:has(.st-root)) .dark .overflow-y-auto::-webkit-scrollbar-thumb {
  background: linear-gradient(to bottom, #4b5563, #374151);
}
</style>
