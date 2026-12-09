<template>
  <BaseDialog
    :show="show"
    :title="title || t('batchImage.imagePreview.title')"
    width="extra-wide"
    :z-index="60"
    @close="emit('close')"
  >
    <div class="space-y-3">
      <div class="rounded-lg border border-warn bg-warn-soft px-3 py-2 text-sm text-warn">
        {{ t('batchImage.imagePreview.notice') }}
      </div>
      <div class="flex min-h-[420px] items-center justify-center rounded-lg bg-ui-soft p-4">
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
