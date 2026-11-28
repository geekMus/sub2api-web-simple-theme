<template>
  <div ref="rootRef" class="ann">
    <button
      type="button"
      class="ann__btn"
      :class="{ 'ann__btn--active': open }"
      :aria-label="t('announcements.title')"
      :aria-expanded="open"
      aria-haspopup="dialog"
      @click="toggle"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <path d="M18 8a6 6 0 10-12 0c0 6-2 7-2 7h16s-2-1-2-7" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M10.3 20a2 2 0 003.4 0" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span v-if="unreadCount > 0" class="ann__badge">{{ unreadCount > 9 ? '9+' : unreadCount }}</span>
    </button>

    <transition name="ann-pop">
      <div v-if="open" class="ann__card" role="dialog" :aria-label="t('announcements.title')" @click.stop>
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
              <span class="ann__row">
                <span class="ann__dot" :class="{ 'ann__dot--on': !item.read_at }" aria-hidden="true"></span>
                <span class="ann__item-title">{{ item.title }}</span>
                <span class="ann__item-date st-num">{{ formatDate(item.created_at) }}</span>
              </span>
              <span class="ann__item-body">{{ excerpt(item.content) }}</span>
            </button>
          </li>
        </ul>
      </div>
    </transition>

    <!-- 详情：点条目后开弹窗，正文长文在这里读 -->
    <BaseDialog :show="detailOpen" :title="detailItem?.title || t('announcements.title')" width="wide" @close="closeDetail">
      <div v-if="detailItem" class="ann-detail">
        <div class="ann-detail__meta">
          <span class="st-pill st-pill--dot">{{ t('announcements.title') }}</span>
          <span class="ann-detail__date st-num">{{ formatFullDate(detailItem.created_at) }}</span>
        </div>
        <p class="ann-detail__body">{{ detailItem.content }}</p>
      </div>
      <template #footer>
        <button type="button" class="st-btn st-btn--quiet st-btn--sm" @click="closeDetail">{{ t('common.close') }}</button>
      </template>
    </BaseDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAnnouncementStore } from '@/stores/announcements'
import BaseDialog from '@/components/common/BaseDialog.vue'
import type { UserAnnouncement } from '@/types'

const { t } = useI18n()
const store = useAnnouncementStore()

const rootRef = ref<HTMLElement | null>(null)
const open = ref(false)
const detailOpen = ref(false)
const detailItem = ref<UserAnnouncement | null>(null)

const announcements = computed<UserAnnouncement[]>(() => store.announcements)
const unreadCount = computed<number>(() => store.unreadCount)
const loading = computed<boolean>(() => store.loading)

function toggle() {
  open.value = !open.value
  if (open.value) void store.fetchAnnouncements()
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

function onOutside(e: MouseEvent) {
  if (!open.value) return
  if (rootRef.value && !rootRef.value.contains(e.target as Node)) close()
}
function onEsc(e: KeyboardEvent) {
  if (open.value && e.key === 'Escape') close()
}

onMounted(() => {
  document.addEventListener('pointerdown', onOutside, true)
  document.addEventListener('keydown', onEsc)
  void store.fetchAnnouncements()
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutside, true)
  document.removeEventListener('keydown', onEsc)
})

function formatDate(value: string | null | undefined): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString(undefined, { month: '2-digit', day: '2-digit' })
}

function formatFullDate(value: string | null | undefined): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString(undefined, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function excerpt(content: string): string {
  const text = String(content || '').replace(/\s+/g, ' ').trim()
  return text.length > 80 ? text.slice(0, 80) + '…' : text
}
</script>

<style scoped>
.ann { position: relative; display: flex; flex: none; align-items: center; }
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

/* 卡片比一版更大：宽 420、最高 560，列表可滚 */
.ann__card {
  position: absolute; top: calc(100% + 10px); right: 0; z-index: 90;
  width: min(420px, calc(100vw - 32px));
  max-height: min(560px, 72dvh);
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
.ann__row { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ann__dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--st-line-2); }
.ann__dot--on { background: var(--st-brand); box-shadow: 0 0 0 3px var(--st-brand-soft); }
.ann__item-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.86rem; font-weight: 550; color: var(--st-ink); }
.ann__item-date { flex: none; font-size: 0.7rem; color: var(--st-ink-3); }
.ann__item-body { display: block; padding-left: 14px; font-size: 0.78rem; line-height: 1.5; color: var(--st-ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* 详情弹窗正文 */
.ann-detail { display: flex; flex-direction: column; gap: 12px; }
.ann-detail__meta { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.ann-detail__date { font-size: 0.74rem; color: var(--st-ink-3); }
.ann-detail__body { margin: 0; font-size: 0.88rem; line-height: 1.75; color: var(--st-ink-2); white-space: pre-wrap; overflow-wrap: anywhere; }

.ann-pop-enter-active { transition: opacity 140ms var(--st-ease), transform 160ms var(--st-ease); }
.ann-pop-leave-active { transition: opacity 100ms ease, transform 100ms ease; }
.ann-pop-enter-from { opacity: 0; transform: translateY(-6px) scale(0.98); }
.ann-pop-leave-to { opacity: 0; transform: translateY(-4px) scale(0.99); }
@media (prefers-reduced-motion: reduce) { .ann-pop-enter-active, .ann-pop-leave-active { transition: none; } }
</style>
