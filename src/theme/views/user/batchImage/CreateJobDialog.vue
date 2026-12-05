<template>
  <BaseDialog :show="vm.show" :title="vm.t('batchImage.create.title')" width="wide" @close="vm.close">
    <form class="space-y-5" @submit.prevent="vm.submit">
      <div class="grid gap-4 md:grid-cols-2">
        <div class="md:col-span-2">
          <label class="input-label">{{ vm.t('batchImage.create.taskName') }}</label>
          <input
            :value="vm.form.taskName"
            @input="vm.onTaskNameInput"
            type="text"
            maxlength="255"
            class="input"
            :placeholder="vm.t('batchImage.create.taskNamePlaceholder')"
          />
        </div>

        <div class="md:col-span-2">
          <label class="input-label">API Key</label>
          <Select
            :model-value="vm.form.apiKeyId"
            :options="vm.formApiKeyOptions"
            :disabled="vm.loadingKeys"
            class="form-select w-full"
            @update:model-value="vm.setFormApiKey"
          />
          <p v-if="!vm.loadingKeys && vm.geminiApiKeys.length === 0" class="input-hint text-amber-600 dark:text-amber-400">
            {{ vm.t('batchImage.create.noKeysHint') }}
          </p>
        </div>

        <div>
          <label class="input-label">{{ vm.t('batchImage.create.model') }}</label>
          <Select
            :model-value="vm.form.model"
            :options="vm.formModelOptions"
            :disabled="vm.loadingModels || vm.availableBatchImageModels.length === 0"
            class="form-select w-full"
            @update:model-value="vm.setFormModel"
          />
          <p v-if="vm.modelLoadError" class="input-hint text-amber-600 dark:text-amber-400">
            {{ vm.modelLoadError }}
          </p>
          <p v-else-if="vm.selectedApiKey && !vm.loadingModels && vm.availableBatchImageModels.length === 0" class="input-hint text-amber-600 dark:text-amber-400">
            {{ vm.batchImageText('noModelsHint') }}
          </p>
        </div>

        <div>
          <label class="input-label">{{ vm.t('batchImage.create.imageSize') }}</label>
          <div class="input flex items-center bg-gray-50 text-gray-600 dark:bg-dark-900 dark:text-gray-300">
            1K
          </div>
          <p class="input-hint">{{ vm.t('batchImage.create.imageSizeHint') }}</p>
        </div>

        <div>
          <label class="input-label">{{ vm.t('batchImage.create.outputFormat') }}</label>
          <Select
            :model-value="vm.form.responseMimeType"
            :options="vm.responseMimeOptions"
            class="form-select w-full"
            @update:model-value="vm.setResponseMime"
          />
        </div>

        <div>
          <label class="input-label">{{ vm.t('batchImage.create.estimatedOutput') }}</label>
          <div class="input flex items-center bg-gray-50 text-gray-600 dark:bg-dark-900 dark:text-gray-300">
            {{ vm.t('batchImage.create.estimatedOutputValue', { images: vm.estimatedOutputCount, prompts: vm.promptRows.length }) }}
          </div>
        </div>
      </div>

      <div class="space-y-3">
        <div class="flex items-center justify-between gap-3">
          <label class="input-label mb-0">Prompt</label>
          <span class="text-xs text-gray-500 dark:text-gray-400">{{ vm.t('batchImage.create.promptAdded', { count: vm.promptRows.length }) }}</span>
        </div>
        <div class="rounded-lg border border-gray-200 p-3 dark:border-dark-700">
          <textarea
            :value="vm.promptDraft"
            @input="vm.onPromptDraftInput"
            rows="3"
            class="h-[76px] w-full resize-y rounded-md border border-gray-300 px-3 py-2 text-sm leading-5 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100 dark:border-dark-600 dark:bg-dark-900 dark:text-gray-100 dark:focus:border-primary-500 dark:focus:ring-primary-900/40"
            :placeholder="vm.t('batchImage.create.promptPlaceholder')"
          />
          <div class="mt-2 grid gap-2 md:grid-cols-[minmax(0,1fr)_112px_132px_112px] md:items-center">
            <input
              :value="vm.customIdDraft"
              @input="vm.onCustomIdDraftInput"
              type="text"
              maxlength="255"
              class="input h-9 text-sm"
              :placeholder="vm.t('batchImage.create.customIdPlaceholder')"
            />
            <Select
              :model-value="vm.outputCountDraft"
              :options="vm.outputCountSelectOptions"
              class="batch-output-count-select"
              :aria-label="vm.t('batchImage.create.outputCountPerPrompt')"
              @update:model-value="vm.setOutputCountDraft"
            />
            <label
              class="btn btn-secondary h-9 cursor-pointer justify-center text-sm"
              :class="vm.referenceImageDrafts.length >= vm.selectedModelReferenceLimit ? 'pointer-events-none opacity-60' : ''"
            >
              <Icon name="upload" size="sm" class="mr-1.5" />
              {{ vm.t('batchImage.create.referenceImage') }}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                class="hidden"
                :disabled="vm.referenceImageDrafts.length >= vm.selectedModelReferenceLimit"
                @change="vm.handleReferenceImageFiles"
              />
            </label>
            <button type="button" class="btn btn-secondary h-9 justify-center whitespace-nowrap px-4 text-sm" :disabled="!vm.promptDraft.trim()" @click="vm.addPromptRow">
              <Icon name="plus" size="sm" class="mr-1.5" />
              {{ vm.t('common.add') }}
            </button>
          </div>
          <div v-if="vm.referenceImageDrafts.length" class="mt-3 flex flex-wrap gap-2">
            <span
              v-for="(ref, refIndex) in vm.referenceImageDrafts"
              :key="`${ref.name}-${refIndex}`"
              class="inline-flex max-w-full items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-xs text-gray-700 dark:border-dark-700 dark:bg-dark-900 dark:text-gray-200"
            >
              <span class="max-w-[180px] truncate">{{ ref.name }}</span>
              <button type="button" class="text-gray-400 hover:text-red-600" :title="vm.t('batchImage.create.removeReferenceImage')" @click="vm.removeReferenceImageDraft(refIndex)">
                <Icon name="x" size="xs" />
              </button>
            </span>
          </div>
          <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">
            {{ vm.t('batchImage.create.limitsHint', { maxPerItem: vm.maxOutputsPerItem, maxPerJob: vm.maxOutputsPerJob, refLimit: vm.selectedModelReferenceLimit }) }}
          </p>
        </div>
        <div v-if="vm.promptRows.length" class="overflow-hidden rounded-lg border border-gray-200 dark:border-dark-700">
          <div
            v-for="(row, index) in vm.promptRows"
            :key="row.localId"
            class="flex items-center gap-3 border-b border-gray-100 px-3 py-2 last:border-b-0 dark:border-dark-700"
          >
            <span class="w-20 flex-shrink-0 font-mono text-xs text-gray-500 dark:text-gray-400">{{ row.custom_id }}</span>
            <p class="min-w-0 flex-1 truncate text-sm text-gray-800 dark:text-gray-100">{{ row.prompt }}</p>
            <span v-if="row.output_count > 1" class="flex-shrink-0 text-xs text-gray-500 dark:text-gray-400">
              x{{ row.output_count }}
            </span>
            <span v-if="row.reference_images.length" class="flex-shrink-0 text-xs text-gray-500 dark:text-gray-400">
              {{ vm.t('batchImage.create.referenceCount', { n: row.reference_images.length }, row.reference_images.length) }}
            </span>
            <button type="button" class="btn-ghost btn-icon flex-shrink-0 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/20" :title="vm.t('common.delete')" @click="vm.removePromptRow(index)">
              <Icon name="trash" size="sm" />
            </button>
          </div>
        </div>
        <div v-else class="rounded-lg border border-dashed border-gray-200 px-3 py-6 text-center text-sm text-gray-500 dark:border-dark-700 dark:text-gray-400">
          {{ vm.t('batchImage.create.noPrompts') }}
        </div>
      </div>

      <div class="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
        {{ vm.t('batchImage.create.cancelNotice') }}
      </div>
      <div v-if="vm.submitting" class="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm leading-6 text-sky-800 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-100">
        {{ vm.t('batchImage.create.submittingNotice') }}
      </div>
    </form>

    <template #footer>
      <div class="flex justify-end gap-3">
        <button type="button" class="btn btn-secondary" :disabled="vm.submitting" @click="vm.close">{{ vm.t('common.cancel') }}</button>
        <button type="button" class="btn btn-primary inline-flex min-w-[120px] justify-center" :disabled="vm.submitting || vm.loadingModels || (vm.parsedItems.length === 0 && !vm.promptDraft.trim()) || !vm.selectedApiKey || !vm.form.model" @click="vm.submit">
          <Icon v-if="vm.submitting" name="refresh" size="sm" class="mr-2 animate-spin" />
          {{ vm.submitting ? vm.t('common.submitting') : vm.t('batchImage.actions.submitJob') }}
        </button>
      </div>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import BaseDialog from '@/theme/components/common/BaseDialog.vue'
import Select from '@/theme/components/common/Select.vue'
import Icon from '@/theme/components/icons/Icon.vue'

defineProps<{ vm: Record<string, any> }>()
</script>
