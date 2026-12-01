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
      <div class="st-shell">
        <div class="st-card guide-list">
          <details v-for="topic in topics" :key="topic.key" class="guide-list__item">
            <summary>
              <span class="guide-list__icon"><Icon :name="topic.icon" size="sm" aria-hidden="true" /></span>
              <span class="guide-list__question">{{ t('dashboard.faq.' + topic.key + 'Question') }}</span>
              <Icon name="chevronDown" size="sm" class="guide-list__chevron" aria-hidden="true" />
            </summary>
            <div class="guide-list__answer">
              <p>{{ t('dashboard.faq.' + topic.key + 'Answer') }}</p>
              <RouterLink :to="topic.to" class="st-btn st-btn--quiet st-btn--sm">
                {{ t(topic.link) }} <Icon name="arrowRight" size="xs" aria-hidden="true" />
              </RouterLink>
            </div>
          </details>
        </div>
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
.guide-list, .guide-list__docs { max-width: 840px; margin-inline: auto; }
.guide-list__item + .guide-list__item { border-top: 1px solid var(--st-line); }
.guide-list__item summary {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 10px clamp(12px, 2vw, 20px);
  color: var(--st-ink);
  font-weight: 600;
  list-style: none;
  cursor: pointer;
}
.guide-list__item summary::-webkit-details-marker { display: none; }
.guide-list__item summary:focus-visible { outline: 2px solid var(--st-brand-text); outline-offset: -2px; }
.guide-list__item summary:hover .guide-list__question { color: var(--st-brand-text); }
.guide-list__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: var(--st-r-sm);
  color: var(--st-brand-text);
  background: var(--st-brand-soft);
}
.guide-list__question { flex: 1; min-width: 0; }
.guide-list__chevron { flex: none; color: var(--st-ink-2); }
.guide-list__item[open] .guide-list__chevron { transform: rotate(180deg); }
.guide-list__answer { padding: 0 clamp(12px, 2vw, 20px) 16px; color: var(--st-ink-2); line-height: 1.7; }
.guide-list__answer p { max-width: 66ch; margin-bottom: 10px; }
.guide-list__docs { margin-top: 12px; }
@media (min-width: 640px) {
  .guide-list__answer { padding-inline-start: calc(clamp(12px, 2vw, 20px) + 44px); }
}
</style>
