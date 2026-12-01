<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useUserCoreCopy } from '@/composables/copy/userCore'
import { useBatchImageAccess } from '@/composables/useBatchImageAccess'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { useAppStore } from '@/stores/app'
import { sanitizeUrl } from '@/utils/url'
import Icon from '@/theme/components/icons/Icon.vue'

const appStore = useAppStore()
const { t } = useI18n()
const { c } = useUserCoreCopy()
const { c: navCopy } = useSimpleCopy()
const docUrl = computed(() => sanitizeUrl(appStore.docUrl, { allowRelative: true }))
const { canUseBatchImage, refreshBatchImageAccess } = useBatchImageAccess()

interface QuickAction {
  to: string
  icon: InstanceType<typeof Icon>['$props']['name']
  title: string
}

const actions = computed(() => {
  const items: QuickAction[] = [
    { to: '/keys', icon: 'key', title: c('usercore.dash.quickKeyTitle') },
    { to: '/usage', icon: 'chart', title: c('usercore.dash.quickUsageTitle') },
    { to: '/topup', icon: 'creditCard', title: navCopy('nav.recharge') },
    { to: '/redeem', icon: 'gift', title: navCopy('account.redeem') },
    { to: '/activities', icon: 'calendar', title: t('dashboard.activityCenter') },
    { to: '/faq', icon: 'book', title: t('dashboard.faq.tutorialTitle') },
  ]
  if (appStore.cachedPublicSettings?.subscription_enabled !== false) {
    items.push({ to: '/subscriptions', icon: 'badge', title: c('usercore.dash.quickPlanTitle') })
  }
  items.push({ to: '/available-channels', icon: 'server', title: c('usercore.dash.quickChannelsTitle') })
  if (canUseBatchImage.value) {
    items.push({ to: '/batch-image', icon: 'sparkles', title: c('usercore.dash.quickBatchTitle') })
  }
  return items
})

onMounted(() => {
  void refreshBatchImageAccess()
})
</script>

<template>
  <nav class="dash-quick st-card st-card--pad" :aria-label="c('usercore.dash.quickEyebrow')">
    <ul class="dash-quick__list">
      <li v-for="item in actions" :key="item.to">
        <RouterLink :to="item.to" class="dash-quick__item">
          <Icon :name="item.icon" class="dash-quick__icon" size="lg" aria-hidden="true" />
          <span>{{ item.title }}</span>
        </RouterLink>
      </li>
      <li v-if="docUrl">
        <a :href="docUrl" target="_blank" rel="noopener noreferrer" class="dash-quick__item">
          <Icon name="questionCircle" class="dash-quick__icon" size="lg" aria-hidden="true" />
          <span>{{ navCopy('home.ctaDocs') }}</span>
        </a>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.dash-quick {
  display: flex;
  flex-direction: column;
  min-width: 0;
  container-type: inline-size;
}

.dash-quick__list {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-auto-rows: 1fr;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dash-quick__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 100%;
  min-height: 54px;
  padding: 6px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg-soft);
  color: var(--st-ink);
  font-size: 0.82rem;
  font-weight: 550;
  line-height: 1.25;
  text-align: center;
  text-decoration: none;
  overflow-wrap: anywhere;
  transition: background-color var(--st-t) var(--st-ease), border-color var(--st-t) var(--st-ease);
}

.dash-quick__icon { flex: none; color: var(--st-brand-text); }

.dash-quick__item:hover,
.dash-quick__item:focus-visible {
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
}

.dash-quick__item:focus-visible {
  outline: 2px solid var(--st-brand);
  outline-offset: 1px;
}

@container (max-width: 230px) {
  .dash-quick__list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>