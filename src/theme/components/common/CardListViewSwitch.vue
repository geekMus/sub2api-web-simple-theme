<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import SegmentedControl from './SegmentedControl.vue'

defineProps<{ label: string }>()
const mode = defineModel<'cards' | 'list'>({ required: true })
const { locale } = useI18n()
const options = computed(() => {
  const isChinese = locale.value.startsWith('zh')
  return [
    { value: 'cards' as const, label: isChinese ? '卡片' : 'Cards' },
    { value: 'list' as const, label: isChinese ? '列表' : 'List' },
  ]
})
</script>

<template>
  <SegmentedControl v-model="mode" class="card-list-switch" size="compact" :label="label" :options="options">
    <template #option="{ option }">
      <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <template v-if="option.value === 'cards'">
          <rect x="3" y="3" width="5.5" height="5.5" rx="1.2" />
          <rect x="11.5" y="3" width="5.5" height="5.5" rx="1.2" />
          <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.2" />
          <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.2" />
        </template>
        <path v-else d="M3 5h14M3 10h14M3 15h14" stroke-linecap="round" />
      </svg>
      <span>{{ option.label }}</span>
    </template>
  </SegmentedControl>
</template>

<style scoped>
.card-list-switch {
  flex-wrap: nowrap;
  padding: 2px;
  border-radius: 10px;
  background: var(--st-bg-soft);
}
.card-list-switch :deep(.st-seg__item) {
  height: 30px;
  border-radius: 7px;
}
</style>
