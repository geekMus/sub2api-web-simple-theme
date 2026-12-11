<template>
  <div class="relative flex flex-none items-center">
    <PopoverRoot :open="open" @update:open="onOpenChange">
      <PopoverTrigger as-child>
        <button
          ref="triggerRef"
          type="button"
          class="ann__btn"
          :class="{ 'ann__btn--active': open }"
          :aria-label="t('announcements.title')"
          aria-haspopup="dialog"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
            <path d="M18 8a6 6 0 10-12 0c0 6-2 7-2 7h16s-2-1-2-7" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M10.3 20a2 2 0 003.4 0" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span v-if="unreadCount > 0" class="ann__badge">{{ unreadCount > 9 ? '9+' : unreadCount }}</span>
        </button>
      </PopoverTrigger>

      <PopoverPortal>
        <PopoverContent :reference="anchor" align="end" :side-offset="10" :collision-padding="8"
          class="ann__card" :aria-label="t('announcements.title')" @close-auto-focus="onCloseAutoFocus">
          <header class="ann__head">
            <span class="ann__title">{{ t('announcements.title') }}</span>
            <span v-if="unreadCount > 0" class="ann__unread">{{ t('announcements.newCount', { count: unreadCount }, unreadCount) }}</span>
            <button v-if="unreadCount > 0" type="button" class="ann__markall" :disabled="loading" @click="markAll">
              {{ t('announcements.markAllRead') }}
            </button>
          </header>

          <div v-if="loading && announcements.length === 0" class="ann__state">{{ t('common.loading') }}</div>

          <div v-else-if="announcements.length === 0" class="ann__state">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
              <path d="M4 6h16M4 12h10M4 18h7" stroke-linecap="round" />
            </svg>
            <span>{{ t('announcements.empty') }}</span>
          </div>

          <ul v-else class="ann__list">
            <li v-for="item in announcements" :key="item.id">
              <button type="button" class="ann__item" @click="openDetail(item)">
                <span class="flex items-center gap-2 min-w-0">
                  <span class="ann__dot" :class="{ 'ann__dot--on': !item.read_at }" aria-hidden="true"></span>
                  <span class="ann__item-title">{{ item.title }}</span>
                  <span class="ann__item-date st-num">{{ formatDate(item.created_at) }}</span>
                </span>
                <span class="ann__item-body">{{ excerpt(item.content) }}</span>
              </button>
            </li>
          </ul>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>

    <!-- 详情：点条目后开弹窗，正文长文在这里读 -->
    <AnnouncementDetailDialog :show="detailOpen" :item="detailItem" @close="closeDetail" />
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import { useI18n } from 'vue-i18n'
import { useAnnouncementStore } from '@/stores/announcements'
// 详情弹窗内部用 marked + DOMPurify，展开时才需要；静态 import 会把它
// 连同公告富文本依赖一起带进首屏入口。
const AnnouncementDetailDialog = defineAsyncComponent(() => import('@/theme/components/user/common/AnnouncementDetailDialog.vue'))
import { announcementPlainText } from '@/theme/utils/announcementText'
import type { UserAnnouncement } from '@/types'

const { t } = useI18n()
const store = useAnnouncementStore()

const triggerRef = ref<HTMLButtonElement | null>(null)
const compact = useMediaQuery('(max-width: 640px)')
const anchor = computed(() => {
  const trigger = triggerRef.value
  if (!compact.value || !trigger) return trigger ?? undefined
  return trigger.closest<HTMLElement>('.cc__top-content, .nv__in') ?? trigger
})
const open = ref(false)
const detailOpen = ref(false)
const detailItem = ref<UserAnnouncement | null>(null)

const announcements = computed<UserAnnouncement[]>(() => store.announcements)
const unreadCount = computed<number>(() => store.unreadCount)
const loading = computed<boolean>(() => store.loading)

function onOpenChange(value: boolean) {
  open.value = value
  if (value) void store.fetchAnnouncements()
}

function onCloseAutoFocus(event: Event) {
  if (detailOpen.value) event.preventDefault()
}

function close() {
  open.value = false
}

/** 点条目：开弹窗看全文，并顺手标记已读 */
function openDetail(item: UserAnnouncement) {
  detailItem.value = item
  detailOpen.value = true
  close()
  if (!item.read_at) void store.markAsRead(item.id)
}

function closeDetail() {
  detailOpen.value = false
}

async function markAll() {
  try {
    await store.markAllAsRead()
  } catch {
    /* store 已打印错误 */
  }
}

onMounted(() => { void store.fetchAnnouncements() })

function formatDate(value: string | null | undefined): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(undefined, { month: '2-digit', day: '2-digit' })
}

function excerpt(content: string): string {
  const text = announcementPlainText(content)
  return text.length > 160 ? text.slice(0, 160) + '…' : text
}
</script>

<style scoped>

.ann__btn {
  position: relative;
  display: grid; place-items: center;
  width: 34px; height: 34px; padding: 0;
  border: 1px solid transparent; border-radius: 50%;
  background: none; color: var(--st-ink-2); cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.ann__btn:hover, .ann__btn--active { color: var(--st-ink); background: var(--st-bg-soft); border-color: var(--st-line); }
.ann__btn:focus { outline: none; }
.ann__btn:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.ann__badge {
  position: absolute; top: 0; right: 0;
  min-width: 15px; height: 15px; padding: 0 4px;
  display: grid; place-items: center;
  border-radius: 999px; background: var(--st-brand); color: var(--st-brand-ink);
  font-size: 0.58rem; font-weight: 700; font-variant-numeric: tabular-nums;
}

:global(.ann__card) {
  z-index: 90;
  outline: none;
  width: min(420px, calc(100vw - 32px));
  max-height: min(560px, 72dvh, var(--reka-popover-content-available-height, 100dvh));
  display: flex; flex-direction: column;
  border: 1px solid var(--st-line); border-radius: 16px;
  background: var(--st-bg); box-shadow: var(--st-shadow-3);
  overflow: hidden;
}
.ann__head { display: flex; align-items: center; gap: 8px; padding: 14px 16px; border-bottom: 1px solid var(--st-line); }
.ann__title { font-size: 0.92rem; font-weight: 600; color: var(--st-ink); }
.ann__unread { font-size: 0.74rem; color: var(--st-ink-3); }
.ann__markall {
  margin-left: auto; padding: 4px 10px; border: 1px solid var(--st-line); border-radius: 999px;
  background: none; font-family: inherit; font-size: 0.72rem; color: var(--st-ink-2); cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.ann__markall:hover:not(:disabled) { color: var(--st-ink); border-color: var(--st-line-2); }
.ann__markall:disabled { opacity: 0.5; cursor: not-allowed; }

.ann__state {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  padding: 44px 16px; color: var(--st-ink-3); font-size: 0.84rem;
}

.ann__list { display: flex; flex-direction: column; margin: 0; padding: 8px; list-style: none; overflow-y: auto; overscroll-behavior: contain; }
.ann__item {
  display: flex; flex-direction: column; gap: 5px; width: 100%;
  padding: 11px 12px; border: 0; border-radius: 10px; background: none;
  font-family: inherit; text-align: left; cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease);
}
.ann__item:hover { background: var(--st-bg-soft); }
.ann__item:focus-visible { outline: 2px solid var(--st-brand); outline-offset: -2px; }

.ann__dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--st-line-2); }
.ann__dot--on { background: var(--st-brand); box-shadow: 0 0 0 3px var(--st-brand-soft); }
.ann__item-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.86rem; font-weight: 550; color: var(--st-ink); }
.ann__item-date { flex: none; font-size: 0.7rem; color: var(--st-ink-3); }
.ann__item-body { display: block; padding-inline-start: 14px; font-size: 0.78rem; line-height: 1.5; color: var(--st-ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

@media (min-width: 1024px) {
  :global(.ann__card) {
    width: min(560px, calc(100vw - 32px));
    /* 让列表在短窗口下给正文留出空间，同时服从浮层的定位边界。 */
    max-height: min(440px, 56dvh, var(--reka-popover-content-available-height, 100dvh));
  }
  .ann__item-body {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    white-space: normal;
    overflow-wrap: anywhere;
    font-size: 0.85rem;
    color: var(--st-ink-2);
  }
}

:global(.ann__card[data-state="open"]) { animation: ann-enter 160ms var(--st-ease) both; }
:global(.ann__card[data-state="closed"]) { animation: ann-leave 100ms ease both; }
@keyframes ann-enter { from { opacity: 0; transform: translateY(-6px) scale(0.98); } to { opacity: 1; transform: none; } }
@keyframes ann-leave { from { opacity: 1; } to { opacity: 0; transform: translateY(-4px) scale(0.99); } }
@media (prefers-reduced-motion: reduce) { :global(.ann__card[data-state]) { animation: none; } }
</style>
