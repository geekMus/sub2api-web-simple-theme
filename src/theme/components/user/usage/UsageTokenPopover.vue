<template>
  <PopoverRoot>
    <PopoverTrigger as-child>
      <button type="button" class="ulog-info" :aria-label="t('usage.tokenDetails')">
        <Icon name="infoCircle" size="sm" aria-hidden="true" />
      </button>
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent class="ulog-pop" side="top" :side-offset="6" align="end">
        <p class="ulog-pop__title">{{ t('usage.tokenDetails') }}</p>
        <dl class="ulog-pop__rows">
          <div v-for="row in rows" :key="row.key" class="ulog-pop__row">
            <dt>{{ row.label }}</dt>
            <dd class="st-num">{{ row.value }}</dd>
          </div>
        </dl>
        <dl class="ulog-pop__rows ulog-pop__rows--total">
          <div class="ulog-pop__row">
            <dt>{{ t('usage.totalTokens') }}</dt>
            <dd class="st-num ulog-pop__strong">{{ n(total) }}</dd>
          </div>
        </dl>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import type { UsageLog } from '@/types'
import Icon from '@/theme/components/icons/Icon.vue'
import { textInputTokens, textOutputTokens } from '@/utils/imageUsage'

const props = defineProps<{ log: UsageLog }>()
const { t, n } = useI18n()

/** 明细行：只展示有值的项，避免一堆 0 */
const rows = computed(() => {
  const log = props.log
  const list = [
    { key: 'input', label: t('admin.usage.inputTokens'), value: textInputTokens(log) },
    { key: 'output', label: t('admin.usage.outputTokens'), value: textOutputTokens(log) },
    { key: 'cache-read', label: t('admin.usage.cacheReadTokens'), value: log.cache_read_tokens },
    { key: 'cache-write', label: t('admin.usage.cacheCreationTokens'), value: log.cache_creation_tokens },
    { key: 'image-input', label: t('usage.imageInputTokens'), value: log.image_input_tokens ?? 0 },
    { key: 'image-output', label: t('usage.imageOutputTokens'), value: log.image_output_tokens ?? 0 },
  ]
  return list.filter((row) => row.value > 0).map((row) => ({ ...row, value: n(row.value) }))
})

const total = computed(() => {
  const log = props.log
  return (
    textInputTokens(log) +
    textOutputTokens(log) +
    (log.cache_read_tokens ?? 0) +
    (log.cache_creation_tokens ?? 0) +
    (log.image_input_tokens ?? 0) +
    (log.image_output_tokens ?? 0)
  )
})
</script>
