<template>
  <div v-if="loading" class="keys__loading" data-test="keys-loading" role="status">
    <LoadingSpinner size="sm" class="keys__loading-spinner" aria-hidden="true" />
    <span>{{ t('common.loading') }}</span>
  </div>

  <div v-else class="keys__empty" data-test="keys-empty">
    <svg class="keys__empty-art" viewBox="0 0 220 140" width="220" height="140" fill="none" aria-hidden="true">
      <rect x="26" y="34" width="120" height="76" rx="16" stroke="var(--st-line-strong)" stroke-width="1.5" />
      <path d="M26 62h120" stroke="var(--st-line-strong)" stroke-width="1.5" />
      <circle cx="44" cy="48" r="3" fill="var(--st-line-strong)" />
      <circle cx="56" cy="48" r="3" fill="var(--st-line-strong)" />
      <rect x="44" y="76" width="52" height="7" rx="3.5" fill="var(--st-accent-soft)" />
      <rect x="44" y="90" width="34" height="7" rx="3.5" fill="var(--st-line)" />
      <circle cx="168" cy="52" r="18" stroke="var(--st-accent-line)" stroke-width="1.5" />
      <path d="M160 52h16M168 44v16" stroke="var(--st-accent)" stroke-width="1.8" stroke-linecap="round" />
      <path d="M78 120c10-8 22-8 32 0 10-8 22-8 32 0" stroke="var(--st-line-strong)" stroke-width="1.4" stroke-linecap="round" />
    </svg>
    <h2 class="st-display-3 keys__empty-title">
      {{ filtered ? c('usercore.keys.emptyFilteredTitle') : c('usercore.keys.emptyTitle') }}
    </h2>
    <p class="st-body keys__empty-body">
      {{ filtered ? c('usercore.keys.emptyFilteredBody') : c('usercore.keys.emptyBody') }}
    </p>
    <button
      v-if="filtered"
      type="button"
      class="st-btn st-btn--quiet"
      data-test="clear-filters"
      @click="emit('clear')"
    >
      {{ c('usercore.keys.emptyFilteredCta') }}
    </button>
    <button v-else type="button" class="st-btn st-btn--primary" data-test="keys-empty-cta" @click="emit('create')">
      {{ c('usercore.keys.emptyCta') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import LoadingSpinner from '@/theme/components/common/LoadingSpinner.vue'
import { useUserCoreCopy } from '@/composables/copy/userCore'

defineProps<{
  loading: boolean
  filtered: boolean
}>()

const emit = defineEmits<{ clear: []; create: [] }>()
const { t } = useI18n()
const { c } = useUserCoreCopy()
</script>

<style scoped>
.keys__loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 200px;
  color: var(--st-ink-2);
}
.keys__loading-spinner { flex: none; color: var(--st-brand-text); }
.keys__empty {
  display: flex; flex-direction: column; align-items: center; gap: 12px;
  padding: clamp(32px, 6vw, 64px) 20px; text-align: center;
  border-radius: var(--st-r-xl); border: 1px dashed var(--st-line-2);
  background: radial-gradient(ellipse 60% 70% at 50% 0%, color-mix(in srgb, var(--st-brand) 7%, transparent), transparent 72%);
}
.keys__empty-art { margin-bottom: 4px; max-width: 100%; height: auto; }
.keys__empty-title { margin-top: 4px; }
.keys__empty-body { font-size: 0.9rem; max-width: 44ch; }
</style>
