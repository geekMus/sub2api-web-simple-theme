<template>
  <UserShell>
    <section class="st-section--tight">
      <div class="st-shell">
        <div class="faq st-card st-card--pad">
          <details v-for="item in entries" :key="item.to" class="faq__item">
            <summary>{{ t('dashboard.faq.' + item.topic + 'Question') }}</summary>
            <p>{{ t('dashboard.faq.' + item.topic + 'Answer') }}</p>
            <router-link :to="item.to">{{ t(item.linkLabel) }} →</router-link>
          </details>
        </div>
      </div>
    </section>
  </UserShell>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UserShell from '@/theme/components/shell/UserShell.vue'

const { t } = useI18n()
const entries = [
  { topic: 'keys', to: '/keys', linkLabel: 'dashboard.apiKeys' },
  { topic: 'usage', to: '/usage', linkLabel: 'dashboard.viewUsage' },
  { topic: 'redeem', to: '/redeem', linkLabel: 'dashboard.redeemCode' },
]
</script>

<style scoped>
.faq { max-width: 800px; margin-inline: auto; }
.faq__item + .faq__item { border-top: 1px solid var(--st-line); }
.faq__item summary { padding-block: 16px; color: var(--st-ink); font-weight: 600; cursor: pointer; }
.faq__item summary::marker { color: var(--st-brand-text); }
.faq__item p { color: var(--st-ink-2); line-height: 1.65; }
.faq__item a { display: inline-block; margin-block: 8px 16px; color: var(--st-brand-text); }
</style>
