<script setup lang="ts">
import { computed, onMounted, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAnnouncementStore } from '@/stores/announcements'
import { formatDateTime } from '@/utils/format'
import UserShell from '@/theme/components/shell/UserShell.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import AnnouncementDetailDialog from '@/theme/components/user/common/AnnouncementDetailDialog.vue'
import type { UserAnnouncement } from '@/types'

const { t, locale } = useI18n()
const store = useAnnouncementStore()
const activeAnnouncement = shallowRef<UserAnnouncement | null>(null)
const entries = computed(() => [...store.announcements].sort((a, b) => b.id - a.id))

function openAnnouncement(item: UserAnnouncement) {
  activeAnnouncement.value = item
  if (!item.read_at) void store.markAsRead(item.id)
}

onMounted(() => { void store.fetchAnnouncements() })
</script>

<template>
  <UserShell>
    <section class="st-section--tight activity-page">
      <div class="st-shell">
        <div v-if="store.loading && !entries.length" class="st-card st-card--pad activity-state" role="status">
          {{ t('common.loading') }}
        </div>
        <div v-else-if="!entries.length" class="st-card st-card--pad activity-state">
          <span class="activity-state__icon"><Icon name="calendar" size="lg" aria-hidden="true" /></span>
          <h2 class="st-display-3">{{ t('dashboard.noActivities') }}</h2>
        </div>
        <section v-else class="st-card activity-feed" :aria-label="t('announcements.title')">
          <header class="activity-feed__head">
            <h2 class="st-display-3">{{ t('announcements.title') }}</h2>
          </header>
          <ul class="activity-feed__list">
            <li v-for="item in entries" :key="item.id">
              <button type="button" class="activity-feed__item" aria-haspopup="dialog" @click="openAnnouncement(item)">
                <span class="activity-feed__icon"><Icon name="bell" size="sm" aria-hidden="true" /></span>
                <span class="activity-feed__copy">
                  <span class="activity-feed__title">
                    <strong>{{ item.title }}</strong>
                    <span v-if="!item.read_at" class="st-pill st-pill--accent">{{ t('announcements.unread') }}</span>
                  </span>
                  <time :datetime="item.created_at">{{ formatDateTime(item.created_at, { dateStyle: 'medium' }, locale) }}</time>
                </span>
                <Icon name="chevronRight" size="sm" class="activity-feed__arrow" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </section>
        <AnnouncementDetailDialog :show="activeAnnouncement !== null" :item="activeAnnouncement" @close="activeAnnouncement = null" />
      </div>
    </section>
  </UserShell>
</template>

<style scoped>
.activity-state, .activity-feed { max-width: 840px; margin-inline: auto; }
.activity-state { display: grid; justify-items: center; gap: 12px; padding-block: clamp(36px, 8vw, 76px); text-align: center; }
.activity-state__icon, .activity-feed__icon {
  display: grid;
  flex: none;
  place-items: center;
  border-radius: var(--st-r-sm);
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
}
.activity-state__icon { width: 48px; height: 48px; }
.activity-feed__icon { width: 34px; height: 34px; }
.activity-feed__head { padding: 16px 20px; border-bottom: 1px solid var(--st-line); }
.activity-feed__list { margin: 0; padding: 6px; list-style: none; }
.activity-feed__item {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  border-radius: var(--st-r-sm);
  text-align: start;
  cursor: pointer;
}
.activity-feed__item:hover { background: var(--st-bg-soft); }
.activity-feed__item:focus-visible { outline: 2px solid var(--st-brand-text); outline-offset: -2px; }
.activity-feed__copy { display: grid; flex: 1; gap: 4px; min-width: 0; }
.activity-feed__title { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; overflow-wrap: anywhere; }
.activity-feed__copy time, .activity-feed__arrow { color: var(--st-ink-2); }
.activity-feed__copy time { font-size: 0.76rem; }
.activity-feed__arrow { flex: none; }
</style>
