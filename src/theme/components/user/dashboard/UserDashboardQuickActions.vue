<template>
  <aside class="dash-quick st-card st-card--pad" :aria-label="t('dashboard.quickActions')">
    <ul class="dash-quick__list">
      <li v-for="item in actions" :key="item.to">
        <router-link :to="item.to" class="dash-quick__item" :title="t(item.description)">
          <span class="dash-quick__icon" aria-hidden="true"><Icon :name="item.icon" size="xl" /></span>
          <span>{{ t(item.title) }}</span>
        </router-link>
      </li>
    </ul>
  </aside>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useBatchImageAccess } from '@/composables/useBatchImageAccess'
import Icon from '@/theme/components/icons/Icon.vue'

const { t } = useI18n()
const { canUseBatchImage, refreshBatchImageAccess } = useBatchImageAccess()
const primaryActions = [
  { to: '/keys', icon: 'key', title: 'dashboard.createApiKey', description: 'dashboard.generateNewKey' },
  { to: '/usage', icon: 'chart', title: 'dashboard.viewUsage', description: 'dashboard.checkDetailedLogs' },
  { to: '/redeem', icon: 'gift', title: 'dashboard.redeemCode', description: 'dashboard.addBalanceWithCode' },
  { to: '/topup', icon: 'creditCard', title: 'dashboard.topUpCenter', description: 'dashboard.topUpBalance' },
  { to: '/activities', icon: 'calendar', title: 'dashboard.activityCenter', description: 'dashboard.browseActivities' },
  { to: '/faq', icon: 'questionCircle', title: 'dashboard.faq.tutorialTitle', description: 'dashboard.faq.description' },
] as const
const batchAction = {
  to: '/batch-image', icon: 'sparkles', title: 'dashboard.batchImageAgent', description: 'dashboard.batchImageAgentDesc',
} as const

const actions = computed(() => canUseBatchImage.value ? [...primaryActions, batchAction] : primaryActions)

onMounted(() => { void refreshBatchImageAccess() })
</script>

<style scoped>
.dash-quick { display: flex; flex-direction: column; min-width: 0; container-type: inline-size; }
.dash-quick__list {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-auto-rows: 1fr;
  gap: 6px;
  list-style: none;
  margin: 0;
  padding: 0;
}
.dash-quick__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 100%;
  min-height: 52px;
  padding: 6px 4px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  color: var(--st-ink);
  font-size: 0.82rem;
  line-height: 1.25;
  font-weight: 550;
  text-align: center;
  text-decoration: none;
  transition: background-color var(--st-t), border-color var(--st-t);
}
.dash-quick__icon { color: var(--st-brand-text); }
.dash-quick__item:hover, .dash-quick__item:focus-visible { border-color: var(--st-brand-line); background: var(--st-brand-soft); color: var(--st-brand-text); }
.dash-quick__item:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 1px; }
@container (max-width: 260px) {
  .dash-quick__list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
