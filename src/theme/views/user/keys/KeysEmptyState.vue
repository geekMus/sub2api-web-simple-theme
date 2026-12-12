<template>
  <!-- 密钥页空态：统一走 EmptyState 的 dashed + loading 变体，保留原有的插画与双 CTA -->
  <EmptyState
    class="keys-empty"
    :data-test="loading ? 'keys-loading' : 'keys-empty'"
    :loading="loading"
    :variant="loading ? 'plain' : 'dashed'"
    :title="filtered ? c('usercore.keys.emptyFilteredTitle') : c('usercore.keys.emptyTitle')"
    :description="filtered ? c('usercore.keys.emptyFilteredBody') : c('usercore.keys.emptyBody')"
  >
    <template #illustration>
      <svg class="keys-empty__art" viewBox="0 0 220 140" width="220" height="140" fill="none" aria-hidden="true">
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
    </template>

    <template #action>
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
    </template>
  </EmptyState>
</template>

<script setup lang="ts">
import EmptyState from '@/theme/components/common/EmptyState.vue'
import { useUserCoreCopy } from '@/composables/copy/userCore'

defineProps<{
  loading: boolean
  filtered: boolean
}>()

const emit = defineEmits<{ clear: []; create: [] }>()
const { c } = useUserCoreCopy()
</script>

<style scoped>
/* 密钥页原来的排版：标题比通用空态大一档 */
.keys-empty :deep(.empty-state-title) {
  font-size: clamp(1.25rem, 2.4vw, 1.6rem);
  letter-spacing: -0.02em;
}
.keys-empty :deep(.empty-state-description) {
  max-width: 44ch;
  font-size: 0.9rem;
}
.keys-empty__art {
  max-width: 100%;
  height: auto;
  margin-bottom: 4px;
}
</style>
