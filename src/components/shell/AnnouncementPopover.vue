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
          <li v-for="item in announcements" :key="item.id" class="ann__item">
            <button type="button" class="ann__item-btn" @click="openItem(item)">
              <span class="ann__row">
                <span class="ann__dot" :class="{ 'ann__dot--on': !item.read_at }" aria-hidden="true"></span>
                <span class="ann__item-title">{{ item.title }}</span>
                <span class="ann__item-date st-num">{{ formatDate(item.created_at) }}</span>
              </span>
              <span class="ann__item-body">{{ excerpt(item.content) }}</span>
            </button>
            <div v-if="expandedId === item.id" class="ann__full">{{ item.content }}</div>
          </li>
        </ul>
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAnnouncementStore } from '@/stores/announcements'
import type { UserAnnouncement } from '@/types'

const { t } = useI18n()
const store = useAnnouncementStore()

const rootRef = ref<HTMLElement | null>(null)
const open = ref(false)
const expandedId = ref<number | null>(null)

const announcements = computed<UserAnnouncement[]>(() => store.announcements)
const unreadCount = computed<number>(() => store.unreadCount)
const loading = computed<boolean>(() => store.loading)

function toggle() {
  open.value = !open.value
  if (open.value) {
    expandedId.value = null
    void store.fetchAnnouncements()
  }
}

function close() {
  open.value = false
}

function openItem(item: UserAnnouncement) {
  expandedId.value = expandedId.value === item.id ? null : item.id
  if (!item.read_at) void store.markAsRead(item.id)
}

async function markAll() {
  try {
    await store.markAllAsRead()
  } catch {
    /* store 已打印错误，这里静默 */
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

function excerpt(content: string): string {
  const text = String(content || '').replace(/\s+/g, ' ').trim()
  return text.length > 72 ? text.slice(0, 72) + '…' : text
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
.ann__btn:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.ann__badge {
  position: absolute; top: 1px; right: 1px;
  min-width: 15px; height: 15px; padding: 0 4px;
  display: grid; place-items: center;
  border-radius: 999px; background: var(--st-brand); color: var(--st-brand-ink);
  font-size: 0.58rem; font-weight: 700; font-variant-numeric: tabular-nums;
}

.ann__card {
  position: absolute; top: calc(100% + 10px); right: 0; z-index: 90;
  width: min(360px, calc(100vw - 32px));
  max-height: min(440px, 70dvh);
  display: flex; flex-direction: column;
  border: 1px solid var(--st-line); border-radius: 16px;
  background: var(--st-bg); box-shadow: var(--st-shadow-3);
  overflow: hidden;
}
.ann__head { display: flex; align-items: center; gap: 8px; padding: 12px 14px; border-bottom: 1px solid var(--st-line); }
.ann__title { font-size: 0.86rem; font-weight: 600; color: var(--st-ink); }
.ann__unread { font-size: 0.72rem; color: var(--st-ink-3); }
.ann__markall {
  margin-left: auto; padding: 3px 9px; border: 1px solid var(--st-line); border-radius: 999px;
  background: none; font-family: inherit; font-size: 0.7rem; color: var(--st-ink-2); cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.ann__markall:hover:not(:disabled) { color: var(--st-ink); border-color: var(--st-line-2); }
.ann__markall:disabled { opacity: 0.5; cursor: not-allowed; }

.ann__state {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  padding: 34px 16px; color: var(--st-ink-3); font-size: 0.8rem;
}

.ann__list { display: flex; flex-direction: column; margin: 0; padding: 6px; list-style: none; overflow-y: auto; overscroll-behavior: contain; }
.ann__item { display: flex; flex-direction: column; }
.ann__item-btn {
  display: flex; flex-direction: column; gap: 4px; width: 100%;
  padding: 9px 10px; border: 0; border-radius: 10px; background: none;
  font-family: inherit; text-align: left; cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease);
}
.ann__item-btn:hover { background: var(--st-bg-soft); }
.ann__row { display: flex; align-items: center; gap: 7px; min-width: 0; }
.ann__dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--st-line-2); }
.ann__dot--on { background: var(--st-brand); box-shadow: 0 0 0 3px var(--st-brand-soft); }
.ann__item-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.82rem; font-weight: 550; color: var(--st-ink); }
.ann__item-date { flex: none; font-size: 0.68rem; color: var(--st-ink-3); }
.ann__item-body { display: block; padding-left: 13px; font-size: 0.75rem; color: var(--st-ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ann__full { margin: 0 10px 8px 23px; padding: 8px 10px; border-radius: 8px; background: var(--st-bg-soft); font-size: 0.76rem; line-height: 1.6; color: var(--st-ink-2); white-space: pre-wrap; }

.ann-pop-enter-active { transition: opacity 140ms var(--st-ease), transform 160ms var(--st-ease); }
.ann-pop-leave-active { transition: opacity 100ms ease, transform 100ms ease; }
.ann-pop-enter-from { opacity: 0; transform: translateY(-6px) scale(0.98); }
.ann-pop-leave-to { opacity: 0; transform: translateY(-4px) scale(0.99); }
@media (prefers-reduced-motion: reduce) { .ann-pop-enter-active, .ann-pop-leave-active { transition: none; } }
</style>
