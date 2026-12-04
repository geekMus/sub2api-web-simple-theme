<template>
  <BaseDialog
    :show="show"
    :title="title || t('batchImage.imagePreview.title')"
    width="extra-wide"
    :z-index="60"
    @close="emit('close')"
  >
    <div class="space-y-3">
      <div class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
        {{ t('batchImage.imagePreview.notice') }}
      </div>
      <div class="flex min-h-[420px] items-center justify-center rounded-lg bg-gray-50 p-4 dark:bg-dark-900">
        <img
          v-if="url"
          :src="url"
          class="max-h-[70vh] max-w-full rounded-md object-contain"
          :alt="title || ''"
        />
      </div>
    </div>
  </BaseDialog>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import BaseDialog from '@/theme/components/common/BaseDialog.vue'

defineProps<{
  show: boolean
  title?: string
  url: string
}>()

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
</script>
