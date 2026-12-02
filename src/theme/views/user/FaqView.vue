<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAppStore } from '@/stores/app'
import { sanitizeUrl } from '@/utils/url'
import UserShell from '@/theme/components/shell/UserShell.vue'
import Icon from '@/theme/components/icons/Icon.vue'

const { t } = useI18n()
const appStore = useAppStore()
const docUrl = computed(() => sanitizeUrl(appStore.docUrl, { allowRelative: true }))
const topics = [
  { key: 'keys', to: '/keys', icon: 'key', link: 'dashboard.apiKeys' },
  { key: 'usage', to: '/usage', icon: 'chart', link: 'dashboard.viewUsage' },
  { key: 'redeem', to: '/redeem', icon: 'gift', link: 'dashboard.redeemCode' },
] as const
</script>

<template>
  <UserShell>
    <section class="st-section--tight guide-page">
      <div class="st-shell guide-page__content">
        <ul class="guide-list">
          <li v-for="topic in topics" :key="topic.key" class="st-card st-card--pad guide-card">
            <div class="guide-card__body">
              <span class="guide-card__icon"><Icon :name="topic.icon" size="md" aria-hidden="true" /></span>
              <div class="guide-card__copy">
                <h2 class="guide-card__title">{{ t('dashboard.faq.' + topic.key + 'Question') }}</h2>
                <p>{{ t('dashboard.faq.' + topic.key + 'Answer') }}</p>
              </div>
            </div>
            <RouterLink :to="topic.to" class="st-btn st-btn--quiet st-btn--sm guide-card__link">
              {{ t(topic.link) }} <Icon name="arrowRight" size="sm" aria-hidden="true" />
            </RouterLink>
          </li>
        </ul>
        <div v-if="docUrl" class="guide-list__docs">
          <a :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--sm">
            <Icon name="book" size="sm" aria-hidden="true" /> {{ t('dashboard.faq.docs') }}
          </a>
        </div>
      </div>
    </section>
  </UserShell>
</template>

<style scoped>
.guide-page__content { container: tutorial / inline-size; }
.guide-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--st-console-gap, 16px);
  margin: 0;
  padding: 0;
  list-style: none;
}
.guide-card {
  display: flex;
  flex-direction: column;
  align-items: start;
  gap: 16px;
  min-width: 0;
}
.guide-card__body {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 0;
}
.guide-card__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: var(--st-r-sm);
  color: var(--st-brand-text);
  background: var(--st-brand-soft);
}
.guide-card__copy { min-width: 0; }
.guide-card__title {
  margin: 0 0 6px;
  color: var(--st-ink);
  font-size: 1.02rem;
  font-weight: 650;
  line-height: 1.4;
}
.guide-card__copy p { max-width: 66ch; margin: 0; color: var(--st-ink-2); line-height: 1.65; }
.guide-card__link { margin-top: auto; min-height: 38px; }
.guide-list__docs { margin-top: var(--st-console-gap, 16px); }
@container tutorial (min-width: 740px) {
  .guide-list { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .guide-card__body { flex-direction: column; }
}
@media (max-width: 639px) {
  .guide-card__link, .guide-list__docs .st-btn { min-height: 44px; }
}
</style>
