<template>
  <BaseDialog :show="show" :title="t('keys.quickImport')" width="normal" @close="handleClose">
    <div class="quick-import">
      <div class="quick-import__list">
        <button
          type="button"
          class="quick-import__option"
          :disabled="importing"
          @click="importMagpie"
        >
          <span class="quick-import__icon quick-import__icon--magpie">
            <img :src="magpieIcon" alt="" />
          </span>
          <span class="quick-import__copy">
            <span class="quick-import__title">
              {{ t('keys.agentImport.magpie') }}
              <span class="quick-import__badge">{{ t('keys.agentImport.recommended') }}</span>
            </span>
            <span class="quick-import__desc">{{ t('keys.agentImport.magpieDesc') }}</span>
          </span>
          <LoadingSpinner v-if="importing" size="sm" aria-hidden="true" />
          <Icon v-else name="chevronRight" size="sm" class="quick-import__chev" aria-hidden="true" />
        </button>

        <button
          v-if="!hideCcs"
          type="button"
          class="quick-import__option"
          :disabled="importing"
          @click="emit('ccs')"
        >
          <span class="quick-import__icon quick-import__icon--ccswitch"><img :src="ccSwitchIcon" alt="" /></span>
          <span class="quick-import__copy">
            <span class="quick-import__title">{{ t('keys.importToCcSwitch') }}</span>
            <span class="quick-import__desc">{{ t('keys.quickImportCcDesc') }}</span>
          </span>
          <Icon name="chevronRight" size="sm" class="quick-import__chev" aria-hidden="true" />
        </button>
      </div>
    </div>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseDialog from '@/theme/components/common/BaseDialog.vue'
import LoadingSpinner from '@/theme/components/common/LoadingSpinner.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import magpieIcon from '@/assets/icons/tools/magpie.png'
import ccSwitchIcon from '@/assets/icons/tools/ccswitch.png'
import { fetchAvailableModels } from '@/utils/agentImport'
import { buildMagpieLink } from '@/theme/utils/agentImportFiles'
import type { ApiKey, Group } from '@/types'

const props = defineProps<{
  show: boolean
  apiKey: ApiKey | null
  fallbackGroup?: Group | null
  apiBaseUrl?: string
  siteName?: string
  hideCcs?: boolean
}>()

const emit = defineEmits<{
  close: []
  ccs: []
  success: [message: string]
  error: [message: string]
}>()

const { t } = useI18n()
const importing = ref(false)
const models = ref<string[]>([])
let modelsPromise: Promise<string[]> | null = null
let loadedKeyId: number | null = null

const codexUnavailable = computed(() => {
  const group = props.apiKey?.group ?? props.fallbackGroup
  if (!group) return false
  if (group.claude_code_only) return true
  const name = group.name || ''
  return /codex\s*(?:不可用|unavailable)/i.test(name)
    || /(?:^|[^a-z0-9])cc3(?:[^a-z0-9]|$)/i.test(name)
})

function fallbackModels(row: ApiKey): string[] {
  const fallback = [
    row.group?.default_mapped_model,
    props.fallbackGroup?.default_mapped_model,
  ].find((model) => model?.trim())
  return fallback ? [fallback] : []
}

function loadModels(row: ApiKey): Promise<string[]> {
  if (modelsPromise) return modelsPromise
  const controller = new AbortController()
  modelsPromise = fetchAvailableModels(row.key, controller.signal)
    .then((available) => {
      const list = available.length ? available : fallbackModels(row)
      models.value = list
      return list
    })
    .catch(() => {
      const list = fallbackModels(row)
      models.value = list
      return list
    })
  return modelsPromise
}

watch(
  () => [props.show, props.apiKey?.id] as const,
  ([show]) => {
    if (!show) return
    if (loadedKeyId === (props.apiKey?.id ?? null) && models.value.length) return
    loadedKeyId = props.apiKey?.id ?? null
    models.value = []
    modelsPromise = null
    if (props.apiKey) void loadModels(props.apiKey)
  },
  { immediate: true },
)

async function importMagpie(): Promise<void> {
  const row = props.apiKey
  if (!row || importing.value) return
  importing.value = true
  try {
    const list = models.value.length ? models.value : await loadModels(row)
    if (!list.length) {
      emit('error', t('keys.agentImport.modelsEmpty'))
      return
    }
    window.location.href = buildMagpieLink({
      target: 'magpie',
      apiKey: row.key,
      baseUrl: props.apiBaseUrl?.trim() || window.location.origin,
      models: list,
      platform: row.group?.platform || props.fallbackGroup?.platform || null,
      siteName: props.siteName?.trim() || 'Sub2API',
      keyId: row.id,
      keyName: row.name,
      codexUnavailable: codexUnavailable.value,
    })
    emit('success', t('keys.agentImport.magpieHandoff'))
    emit('close')
  } finally {
    importing.value = false
  }
}

function handleClose(): void {
  if (importing.value) return
  emit('close')
}
</script>

<style scoped>
.quick-import { display: flex; flex-direction: column; gap: 10px; }
.quick-import__list { display: flex; flex-direction: column; gap: 8px; }
.quick-import__option {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 13px 14px;
  border: 1px solid var(--st-line-2);
  border-radius: 12px;
  background: var(--st-bg-soft);
  color: var(--st-ink);
  font-family: inherit;
  text-align: start;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.quick-import__option:hover:not(:disabled) { border-color: var(--st-brand-line); background: var(--st-bg); }
.quick-import__option:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.quick-import__option:disabled { cursor: wait; opacity: 0.7; }
.quick-import__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: var(--st-bg);
  color: var(--st-brand-text);
}
.quick-import__icon--magpie img, .quick-import__icon--ccswitch img { width: 24px; height: 24px; object-fit: contain; }
.quick-import__copy { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: 2px; }
.quick-import__title { display: flex; align-items: center; gap: 6px; font-size: 0.88rem; font-weight: 600; }
.quick-import__badge {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
  font-size: 0.68rem;
  font-weight: 600;
}
.quick-import__desc { color: var(--st-ink-3); font-size: 0.76rem; line-height: 1.45; }
.quick-import__chev { flex: none; color: var(--st-ink-3); }
</style>
