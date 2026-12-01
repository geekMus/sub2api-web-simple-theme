<template>
  <div class="qq-group-card">
    <span>{{ t('dashboard.qqGroup') }}</span>
    <strong class="st-num">{{ qqGroupNumber }}</strong>
    <button
      type="button"
      class="st-icon-btn"
      :title="t('dashboard.copyQqGroup')"
      :aria-label="t('dashboard.copyQqGroup')"
      @click="copyToClipboard(qqGroupNumber)"
    >
      <Icon :name="copied ? 'check' : 'clipboard'" size="sm" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useClipboard } from '@/composables/useClipboard'
import Icon from '@/theme/components/icons/Icon.vue'

const { t } = useI18n()
const { copied, copyToClipboard } = useClipboard()
const qqGroupNumber = '1130040804'
</script>

<style scoped>
.qq-group-card { display: flex; align-items: center; gap: 8px; padding: 5px 8px 5px 16px; border: 1px solid var(--st-line); border-radius: 999px; background: var(--st-bg); color: var(--st-ink-2); font-size: 0.85rem; }
.qq-group-card strong { color: var(--st-ink); }
</style>
