<template>
  <BaseDialog :show="show" :title="t('keys.agentImport.title')" width="normal" @close="handleClose">
    <div class="agent-import">
      <p class="st-body">{{ t('keys.agentImport.description') }}</p>

      <div v-if="codexUnavailable" class="agent-import__notice" role="status">
        <span class="agent-import__notice-icon"><Icon name="infoCircle" size="sm" /></span>
        <span class="agent-import__notice-copy">
          <strong>{{ t('keys.agentImport.codexUnavailableTitle') }}</strong>
          <span>{{ t('keys.agentImport.codexUnavailableDesc') }}</span>
        </span>
      </div>

      <div class="agent-import__field">
        <div class="agent-import__models-head">
          <span class="st-label">{{ t('keys.agentImport.modelsLabel') }}</span>
          <div v-if="!modelsLoading && models.length" class="agent-import__models-tools">
            <span class="agent-import__count">
              {{ t('keys.agentImport.selectedCount', { selected: selectedModels.length, total: models.length }) }}
            </span>
            <button type="button" class="agent-import__select-all" @click="toggleAllModels">
              {{ allModelsSelected ? t('keys.agentImport.clearAll') : t('keys.agentImport.selectAll') }}
            </button>
          </div>
        </div>

        <div v-if="modelsLoading" class="agent-import__loading" role="status" aria-live="polite">
          <span class="agent-import__spinner agent-import__spinner--lg" aria-hidden="true"></span>
          <span>{{ t('keys.agentImport.loadingModels') }}</span>
        </div>
        <div v-else-if="models.length" class="agent-import__model-grid">
          <label
            v-for="model in models"
            :key="model"
            class="agent-import__model-card"
            :class="{ 'is-selected': selectedModels.includes(model) }"
          >
            <input v-model="selectedModels" type="checkbox" class="agent-import__model-input" :value="model" />
            <span class="agent-import__model-check" aria-hidden="true">
              <Icon v-if="selectedModels.includes(model)" name="check" size="xs" :stroke-width="2.4" />
            </span>
            <span class="agent-import__model-name">{{ model }}</span>
          </label>
        </div>
        <p v-if="!modelsLoading" class="agent-import__hint">
          {{ modelsError || (models.length
            ? t('keys.agentImport.modelsHint', { count: models.length })
            : t('keys.agentImport.modelsEmpty')) }}
        </p>
      </div>

      <div v-if="channelsProbed && (channel === 'file' || channel === 'none')" class="agent-import__helper" role="status">
        <span class="agent-import__helper-icon"><Icon name="infoCircle" size="sm" /></span>
        <div class="agent-import__helper-copy">
          <strong>{{ channel === 'none' ? t('keys.agentImport.helperMissingTitle') : t('keys.agentImport.helperOptionalTitle') }}</strong>
          <span>{{ channel === 'none' ? t('keys.agentImport.helperMissingDesc') : t('keys.agentImport.helperOptionalDesc') }}</span>
          <span class="agent-import__steps">{{ t('keys.agentImport.helperSteps') }}</span>
        </div>
        <div class="agent-import__helper-actions">
          <button type="button" class="st-btn st-btn--quiet st-btn--sm" @click="downloadHelper">
            {{ t('keys.agentImport.helperDownload') }}
          </button>
          <button type="button" class="st-btn st-btn--quiet st-btn--sm" :disabled="rechecking" @click="recheckHelper">
            {{ rechecking ? t('keys.agentImport.helperRechecking') : t('keys.agentImport.helperRecheck') }}
          </button>
        </div>
      </div>

      <div class="agent-import__list">
        <div v-for="option in importOptions" :key="option.id" class="agent-import__option">
          <button
            type="button"
            class="agent-import__option-main"
            :disabled="importing !== null || modelsLoading || models.length === 0 || (channel === 'dev' && targets?.[option.id]?.available === false)"
            @click="importToAgent(option.id)"
          >
            <span class="agent-import__option-icon">
              <img class="agent-import__option-logo" :src="option.logo" :alt="option.label" />
            </span>
            <span class="agent-import__option-text">
              <span class="agent-import__option-title">
                {{ option.label }}
                <span v-if="option.recommended" class="agent-import__badge">{{ t('keys.agentImport.recommended') }}</span>
                <span
                  v-if="channel === 'dev' && targets?.[option.id]?.available === false"
                  class="agent-import__badge agent-import__badge--muted"
                >{{ t('keys.agentImport.unavailable') }}</span>
              </span>
              <span class="agent-import__option-desc">{{ option.description }}</span>
              <span v-if="option.id !== 'magpie' && channel === 'file'" class="agent-import__placement">
                {{ t('keys.agentImport.fileHint', { path: option.placement }) }}
              </span>
              <span v-if="option.id !== 'magpie' && channel === 'helper'" class="agent-import__placement">
                {{ t('keys.agentImport.helperHint') }}
              </span>
              <span v-if="option.id !== 'magpie' && channel === 'none'" class="agent-import__placement">
                {{ t('keys.agentImport.helperFirst') }}
              </span>
            </span>
            <span v-if="importing === option.id" class="agent-import__spinner" aria-hidden="true"></span>
            <Icon v-else :name="channel === 'none' ? 'download' : 'chevronRight'" size="sm" class="agent-import__chev" />
          </button>
          <button
            v-if="option.placement"
            type="button"
            class="agent-import__path-copy"
            :title="t('keys.agentImport.copyTargetPath')"
            :aria-label="t('keys.agentImport.copyTargetPath')"
            @click.stop="copyTargetPath(option.directory)"
          >
            <Icon name="clipboard" size="sm" aria-hidden="true" />
          </button>
        </div>
      </div>
      <p v-if="channel === 'helper'" class="agent-import__note">{{ t('keys.agentImport.helperReady') }}</p>
      <p class="agent-import__note">{{ t('keys.agentImport.restartHint') }}</p>
    </div>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useClipboard } from '@/composables/useClipboard'
import BaseDialog from '@/theme/components/common/BaseDialog.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import magpieIcon from '@/assets/icons/tools/magpie.png'
import workbuddyIcon from '@/assets/icons/tools/workbuddy.svg'
import deepseekHarnessIcon from '@/assets/icons/tools/deepseek-harness.svg'
import zcodeIcon from '@/assets/icons/tools/zcode.png'
import {
  fetchAvailableModels,
  fetchAgentImportTargets,
  importAgentConfig,
  type AgentImportTarget,
  type AgentImportTargets,
} from '@/utils/agentImport'
import { buildMagpieLink, buildWorkBuddyEntries, buildZcodeConfig, buildDshProviderBlock, downloadTextFile } from '@/theme/utils/agentImportFiles'
import { buildLocalAgentLauncher, importViaLocalAgent, probeLocalAgent, LOCAL_AGENT_FILENAME, type LocalAgentImportRequest } from '@/theme/utils/localAgent'
import { mergeAgentConfig } from '@/theme/utils/agentImportMerge'
import {
  ensurePermission,
  getStoredHandle,
  pickConfigFile,
  readHandleText,
  storeHandle,
  supportsFileAccess,
  writeHandleText,
  type ConfigFileHandle,
} from '@/theme/utils/fileAccess'
import type { ApiKey, Group } from '@/types'

const props = defineProps<{
  show: boolean
  apiKey: ApiKey | null
  fallbackGroup?: Group | null
  apiBaseUrl?: string
  siteName?: string
}>()

const emit = defineEmits<{
  close: []
  success: [message: string]
  error: [message: string]
}>()

const { t } = useI18n()
const { copyToClipboard: copyText } = useClipboard()

/** 复制单个目标的目录路径（粘贴到文件选择器地址栏即可定位）。 */
function copyTargetPath(dir: string) {
  if (!dir) return
  void copyText(dir, t('keys.agentImport.copyTargetPath'))
}

function configExtensions(target: AgentImportTarget): string[] {
  return target === 'dsh' ? ['.yml', '.yaml'] : ['.json']
}

const models = ref<string[]>([])
const selectedModels = ref<string[]>([])
const modelsLoading = ref(false)
const modelsError = ref('')
const importing = ref<AgentImportTarget | null>(null)
const targets = ref<AgentImportTargets | null>(null)
/** 探测结束标记：结束后 targets 为空说明没有本地中间件 */
const targetsProbed = ref(false)
const helperReady = ref(false)
const channelsProbed = ref(false)
/**
 * 写入通道优先级：
 * dev    = 本地 Vite 中间件，直写且能备份
 * helper = 本地助手正在运行，一键写入
 * file   = 浏览器 File System Access，直接读-合并-写回（零下载，首次选一次文件）
 * none   = 都不支持，引导下载助手
 */
const channel = computed<'dev' | 'helper' | 'file' | 'none'>(() => {
  if (targets.value) return 'dev'
  if (helperReady.value) return 'helper'
  if (supportsFileAccess()) return 'file'
  return 'none'
})

const allModelsSelected = computed(
  () => models.value.length > 0 && selectedModels.value.length === models.value.length,
)

const codexUnavailable = computed(() => {
  const group = props.apiKey?.group ?? props.fallbackGroup
  if (!group) return false
  if (group.claude_code_only) return true
  const name = group.name || ''
  return /codex\s*(?:不可用|unavailable)/i.test(name)
    || /(?:^|[^a-z0-9])cc3(?:[^a-z0-9]|$)/i.test(name)
})

const importOptions = computed(() => {
  const options = [
    {
      id: 'magpie' as const,
      label: t('keys.agentImport.magpie'),
      description: t('keys.agentImport.magpieDesc'),
      logo: magpieIcon,
      recommended: true,
      placement: '',
      directory: '',
    },
    {
      id: 'workbuddy' as const,
      label: t('keys.agentImport.workbuddy'),
      description: t('keys.agentImport.workbuddyDesc'),
      logo: workbuddyIcon,
      recommended: false,
      placement: '%USERPROFILE%\\.workbuddy\\models.json',
      directory: '%USERPROFILE%\\.workbuddy',
    },
    {
      id: 'dsh' as const,
      label: t('keys.agentImport.dsh'),
      description: t('keys.agentImport.dshDesc'),
      logo: deepseekHarnessIcon,
      recommended: false,
      placement: '%USERPROFILE%\\.dsh\\profiles\\<profile>\\cordis.patch.yml',
      // 配置在具体 profile 下，无法预知名字，定位到 profiles 让用户进入自己的 profile
      directory: '%USERPROFILE%\\.dsh\\profiles',
    },
    {
      id: 'zcode' as const,
      label: t('keys.agentImport.zcode'),
      description: t('keys.agentImport.zcodeDesc'),
      logo: zcodeIcon,
      recommended: false,
      placement: '%USERPROFILE%\\.zcode\\v2\\provider_config.json',
      directory: '%USERPROFILE%\\.zcode\\v2',
    },
  ]
  return codexUnavailable.value ? options.filter((option) => option.id === 'magpie') : options
})

function reset() {
  models.value = []
  selectedModels.value = []
  modelsLoading.value = false
  modelsError.value = ''
  importing.value = null
  targets.value = null
  targetsProbed.value = false
  helperReady.value = false
  channelsProbed.value = false
}

async function loadModels(row: ApiKey, signal: AbortSignal) {
  const fallbackModel = [
    row.group?.default_mapped_model,
    props.fallbackGroup?.default_mapped_model,
  ].find((model) => model?.trim())
  modelsLoading.value = true

  void fetchAgentImportTargets(signal).then((nextTargets) => {
    if (signal.aborted) return
    targets.value = nextTargets
    targetsProbed.value = true
  }).catch(() => {
    if (signal.aborted) return
    targetsProbed.value = true
  })
  void probeLocalAgent().then((ready) => {
    if (signal.aborted) return
    helperReady.value = ready
    channelsProbed.value = true
  })

  try {
    const available = await fetchAvailableModels(row.key, signal)
    if (signal.aborted) return
    models.value = available.length ? available : fallbackModel ? [fallbackModel] : []
    selectedModels.value = [...models.value]
  } catch {
    if (signal.aborted) return
    models.value = fallbackModel ? [fallbackModel] : []
    selectedModels.value = [...models.value]
    modelsError.value = fallbackModel
      ? t('keys.agentImport.modelsFallback')
      : t('keys.agentImport.modelsFailed')
  } finally {
    if (!signal.aborted) modelsLoading.value = false
  }
}

watch(
  () => [props.show, props.apiKey] as const,
  ([show, row], _, onCleanup) => {
    reset()
    if (!show || !row) return
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    void loadModels(row, controller.signal)
  },
  { immediate: true },
)

function toggleAllModels() {
  selectedModels.value = allModelsSelected.value ? [] : [...models.value]
}

function handleClose() {
  if (importing.value) return
  emit('close')
}

function buildHelperRequest(target: AgentImportTarget, input: Parameters<typeof buildMagpieLink>[0]): LocalAgentImportRequest | null {
  switch (target) {
    case 'workbuddy':
      return { target, mode: 'merge-json', content: JSON.stringify(buildWorkBuddyEntries(input)) }
    case 'zcode':
      return { target, mode: 'overwrite', content: JSON.stringify(buildZcodeConfig(input), null, 2) + '\n' }
    case 'dsh':
      return { target, mode: 'yaml-block', content: buildDshProviderBlock(input), key: 'beichen-api' }
    default:
      return null
  }
}

function downloadHelper() {
  downloadTextFile(LOCAL_AGENT_FILENAME, buildLocalAgentLauncher(), 'text/plain')
  emit('success', t('keys.agentImport.helperDownloaded'))
}

const rechecking = ref(false)
/** 用户启动助手后手动重探，成功后通道切到 helper，无需重开弹层。 */
async function recheckHelper() {
  if (rechecking.value) return
  rechecking.value = true
  try {
    helperReady.value = await probeLocalAgent()
    channelsProbed.value = true
    if (helperReady.value) {
      emit('success', t('keys.agentImport.helperRechecked'))
    } else {
      emit('error', t('keys.agentImport.helperNotDetected'))
    }
  } finally {
    rechecking.value = false
  }
}

async function importToAgent(target: AgentImportTarget) {
  const row = props.apiKey
  if (!row || importing.value) return
  if (channel.value === 'dev' && targets.value?.[target]?.available === false) return
  if (codexUnavailable.value && target !== 'magpie') {
    emit('error', t('keys.agentImport.codexUnavailableDesc'))
    return
  }
  const selected = new Set(selectedModels.value)
  const selectedModelNames = models.value.filter((model) => selected.has(model))
  if (selectedModelNames.length === 0) {
    emit('error', t('keys.agentImport.selectAtLeastOne'))
    return
  }

  const label = importOptions.value.find((option) => option.id === target)?.label || target
  const input = {
    target,
    apiKey: row.key,
    baseUrl: props.apiBaseUrl?.trim() || window.location.origin,
    models: selectedModelNames,
    platform: row.group?.platform || props.fallbackGroup?.platform || null,
    siteName: props.siteName?.trim() || 'Sub2API',
    keyId: row.id,
    keyName: row.name,
    codexUnavailable: codexUnavailable.value,
  }

  // Magpie 始终走协议：客户端自己接管确认，不依赖本地助手
  if (target === 'magpie') {
    window.location.href = buildMagpieLink(input)
    emit('success', t('keys.agentImport.magpieHandoff'))
    emit('close')
    return
  }

  // 还没有任何写入通道：先下载助手
  if (channel.value === 'none') {
    downloadHelper()
    return
  }

  importing.value = target
  try {
    if (channel.value === 'file') {
      // 每个目标记住自己的配置文件句柄；首次让用户粘目录路径选中文件，之后免选择
      let handle = await getStoredHandle<ConfigFileHandle>(target)
      if (handle && !(await ensurePermission(handle))) handle = null
      if (!handle) {
        const option = importOptions.value.find((item) => item.id === target)
        // 先把该目标自己的目录放进剪贴板：选择器弹出后粘到地址栏即可定位
        if (option?.directory) void copyText(option.directory)
        // id 按目标区分，浏览器会分别记住各自上次打开的目录，不会都跳到 WorkBuddy
        handle = await pickConfigFile(option?.label || target, configExtensions(target), {
          id: `beichen-agent-${target}`,
          startIn: 'documents',
        })
        if (!handle) return
        void storeHandle(target, handle)
      }
      const existing = await readHandleText(handle)
      const merged = mergeAgentConfig(target, existing, input)
      await writeHandleText(handle, merged)
      emit('success', t('keys.agentImport.fileSaved', { agent: label, file: handle.name }))
      emit('close')
      return
    }
    if (channel.value === 'helper') {
      const request = buildHelperRequest(target, input)
      if (!request) return
      const message = await importViaLocalAgent(request)
      emit('success', t('keys.agentImport.helperSaved', { agent: label, message }))
      emit('close')
      return
    }
    const result = await importAgentConfig(input)
    const messageKey = result.status === 'handoff' ? 'handoff' : result.launched ? 'savedAndLaunched' : 'savedManualStart'
    emit('success', t('keys.agentImport.' + messageKey, { agent: label, count: selectedModelNames.length }))
    emit('close')
  } catch (error) {
    emit('error', t('keys.agentImport.failed', {
      agent: label,
      message: error instanceof Error ? error.message : String(error),
    }))
  } finally {
    importing.value = null
  }
}
</script>

<style scoped>
.agent-import { display: flex; flex-direction: column; gap: 18px; }
.agent-import__notice {
  display: flex; align-items: flex-start; gap: 10px;
  padding: 12px 14px;
  border: 1px solid color-mix(in srgb, var(--st-warn) 36%, var(--st-line-2));
  border-radius: 12px;
  background: var(--st-warn-soft);
  color: var(--st-ink);
}
.agent-import__notice-icon { flex: none; color: var(--st-warn); padding-top: 1px; }
.agent-import__notice-copy { display: flex; min-width: 0; flex-direction: column; gap: 3px; font-size: 0.8rem; line-height: 1.55; }
.agent-import__notice-copy strong { font-size: 0.84rem; font-weight: 650; }
.agent-import__notice-copy span { color: var(--st-ink-2); }
.agent-import__field { display: flex; flex-direction: column; }
.agent-import__models-head {
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px; margin-bottom: 8px;
}
.agent-import__models-head .st-label { margin: 0; }
.agent-import__models-tools { display: flex; align-items: center; gap: 10px; }
.agent-import__count { font-size: 0.76rem; color: var(--st-ink-3); }
.agent-import__select-all {
  padding: 2px 4px;
  border: 0; background: none;
  color: var(--st-brand-text);
  font-family: inherit; font-size: 0.76rem; font-weight: 600;
  cursor: pointer;
}
.agent-import__select-all:hover { text-decoration: underline; }
.agent-import__loading {
  display: flex; align-items: center; gap: 10px;
  min-height: 112px; padding: 16px;
  border: 1px dashed var(--st-line-2); border-radius: 12px;
  background: var(--st-bg-soft);
  color: var(--st-ink-3); font-size: 0.84rem;
}
.agent-import__spinner {
  flex: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1.6px solid color-mix(in srgb, currentColor 25%, transparent);
  border-top-color: currentColor;
  animation: agent-import-spin 900ms linear infinite;
}
.agent-import__spinner--lg { width: 16px; height: 16px; border-width: 2px; }
.agent-import__model-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
  max-height: 210px;
  overflow-y: auto;
  padding: 2px;
}
.agent-import__model-card {
  display: flex; align-items: center; gap: 8px;
  min-width: 0; padding: 9px 10px;
  border: 1px solid var(--st-line-2); border-radius: 10px;
  background: var(--st-bg); color: var(--st-ink);
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.agent-import__model-card:hover {
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
}
.agent-import__model-card.is-selected {
  border-color: var(--st-brand);
  background: var(--st-brand-soft);
}
.agent-import__model-card:focus-within { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.agent-import__model-input {
  position: absolute;
  width: 1px; height: 1px;
  opacity: 0; pointer-events: none;
}
.agent-import__model-check {
  display: inline-grid; place-items: center; flex: none;
  width: 18px; height: 18px; border-radius: 5px;
  border: 1.5px solid var(--st-line-2);
  background: var(--st-bg);
  color: #fff;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.agent-import__model-card.is-selected .agent-import__model-check {
  background: var(--st-brand);
  border-color: var(--st-brand);
}
.agent-import__model-name {
  min-width: 0;
  font-family: ui-monospace, Consolas, "Courier New", monospace;
  font-size: 0.78rem;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.agent-import__hint { margin: 6px 0 0; font-size: 0.76rem; color: var(--st-ink-3); }
.agent-import__list { display: flex; flex-direction: column; gap: 10px; }
.agent-import__option {
  display: flex; align-items: stretch;
  width: 100%;
  border: 1px solid var(--st-line-2); border-radius: 14px;
  background: var(--st-bg); color: var(--st-ink);
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease),
    transform var(--st-t-fast) var(--st-ease), box-shadow var(--st-t-fast) var(--st-ease);
}
.agent-import__option:hover {
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
  transform: translateY(-1px);
  box-shadow: var(--st-shadow-1);
}
.agent-import__option-main {
  display: flex; align-items: center; gap: 14px;
  flex: 1; min-width: 0;
  padding: 14px 6px 14px 16px;
  border: 0; background: none; color: inherit;
  font-family: inherit; text-align: left; cursor: pointer;
}
.agent-import__option-main:active:not(:disabled) { transform: translateY(0); }
.agent-import__option-main:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.agent-import__option-main:disabled { opacity: 0.62; cursor: not-allowed; }
.agent-import__path-copy {
  display: grid; place-items: center; flex: none;
  width: 40px; margin: 8px 8px 8px 2px;
  border: 0; border-radius: 10px; background: transparent;
  color: var(--st-ink-3); cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.agent-import__path-copy:hover { background: var(--st-bg-soft); color: var(--st-ink); }
.agent-import__path-copy:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.agent-import__option-icon {
  display: inline-grid; place-items: center; flex: none;
  width: 38px; height: 38px; border-radius: 12px;
  background: var(--st-bg-soft);
  overflow: hidden;
}
.agent-import__option-logo {
  width: 28px; height: 28px;
  object-fit: contain;
  border-radius: 7px;
}
.agent-import__option-text { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: 3px; }
.agent-import__option-title { display: flex; align-items: center; gap: 8px; font-size: 0.92rem; font-weight: 600; }
.agent-import__option-desc { font-size: 0.78rem; color: var(--st-ink-3); }
.agent-import__placement {
  font-family: ui-monospace, Consolas, "Courier New", monospace;
  font-size: 0.72rem; color: var(--st-ink-3); overflow-wrap: anywhere;
}
.agent-import__helper {
  display: flex; align-items: flex-start; gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--st-brand-line);
  border-radius: 12px;
  background: var(--st-brand-soft);
}
.agent-import__helper-icon { flex: none; color: var(--st-brand-text); padding-top: 1px; }
.agent-import__helper-copy { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: 3px; font-size: 0.8rem; line-height: 1.55; }
.agent-import__helper-copy strong { font-size: 0.84rem; font-weight: 650; }
.agent-import__helper-copy span { color: var(--st-ink-2); }
.agent-import__helper-copy .agent-import__steps { color: var(--st-ink-3); font-size: 0.75rem; }
.agent-import__helper-actions { display: flex; flex: none; flex-direction: column; gap: 6px; }
.agent-import__helper .st-btn { flex: none; }
@media (max-width: 639px) {
  .agent-import__helper { flex-wrap: wrap; }
  .agent-import__helper-actions { flex-direction: row; width: 100%; }
}
.agent-import__badge {
  padding: 2px 7px; border-radius: 999px;
  background: var(--st-brand-soft); color: var(--st-brand-text);
  font-size: 0.68rem; font-weight: 600;
}
.agent-import__badge--muted { background: var(--st-bg-soft); color: var(--st-ink-3); }
.agent-import__chev { flex: none; color: var(--st-ink-3); }
.agent-import__note { margin: 0; font-size: 0.74rem; color: var(--st-ink-3); }

@keyframes agent-import-spin { to { transform: rotate(360deg); } }
</style>
