<template>
  <BaseDialog :show="vm.show" :title="vm.t('batchImage.detail.title')" width="extra-wide" @close="vm.close">
    <div v-if="vm.job" class="space-y-4">
      <div class="rounded-lg border border-gray-200 bg-gray-50/70 px-4 py-3 dark:border-dark-700 dark:bg-dark-900/40">
        <div class="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="min-w-0 text-center">
            <p class="text-xs text-gray-500 dark:text-gray-400">{{ vm.t('common.status') }}</p>
            <div class="mt-1 flex justify-center">
              <span :class="vm.statusBadgeClass(vm.displayJob || vm.job)" class="badge whitespace-nowrap">
                {{ vm.statusLabel(vm.displayJob || vm.job) }}
              </span>
            </div>
          </div>
          <div class="min-w-0 text-center">
            <p class="text-xs text-gray-500 dark:text-gray-400">{{ vm.hasChildJobs(vm.job.id) ? vm.t('batchImage.detail.aggregatedResult') : vm.t('batchImage.detail.result') }}</p>
            <p class="mt-1 flex items-center justify-center gap-2 font-medium tabular-nums">
              <span class="text-emerald-600 dark:text-emerald-300">{{ (vm.displayJob || vm.job).success_count }}</span>
              <span class="text-gray-300 dark:text-dark-500">/</span>
              <span :class="(vm.displayJob || vm.job).fail_count > 0 ? 'text-red-600 dark:text-red-300' : 'text-gray-400 dark:text-gray-500'">{{ (vm.displayJob || vm.job).fail_count }}</span>
            </p>
          </div>
          <div class="min-w-0 text-center">
            <p class="text-xs text-gray-500 dark:text-gray-400">{{ vm.t('batchImage.detail.cost') }}</p>
            <p class="mt-1 truncate font-medium text-gray-900 dark:text-white">{{ vm.costLabel(vm.displayJob || vm.job) }}</p>
          </div>
          <div class="min-w-0 text-center">
            <p class="text-xs text-gray-500 dark:text-gray-400">{{ vm.t('batchImage.detail.downloadStatus') }}</p>
            <p class="mt-1 truncate font-medium text-gray-900 dark:text-white">
              {{ vm.job.downloaded_at ? vm.formatDate(vm.job.downloaded_at) : vm.t('batchImage.list.notDownloaded') }}
            </p>
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <h3 class="text-sm font-semibold text-gray-900 dark:text-white">{{ vm.t('batchImage.detail.items') }}</h3>
        <button type="button" class="btn btn-secondary btn-sm" :disabled="vm.refreshing || vm.loadingItems" @click="vm.refreshDetail">
          <Icon name="refresh" size="sm" class="mr-1.5" :class="vm.refreshing || vm.loadingItems ? 'animate-spin' : ''" />
          {{ vm.t('common.refresh') }}
        </button>
      </div>

      <div v-if="vm.items.length" class="overflow-x-auto rounded-lg border border-gray-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <table class="w-full min-w-[860px] table-fixed divide-y divide-gray-200 text-sm dark:divide-dark-700">
          <colgroup>
            <col class="w-[18%]" />
            <col class="w-[34%]" />
            <col class="w-[12%]" />
            <col class="w-[10%]" />
            <col class="w-[26%]" />
          </colgroup>
          <thead class="bg-gray-50 dark:bg-dark-800/80">
            <tr>
              <th class="px-3 py-3 text-center text-sm font-medium text-gray-500 dark:text-gray-400">Custom ID</th>
              <th class="px-3 py-3 text-left text-sm font-medium text-gray-500 dark:text-gray-400">Prompt</th>
              <th class="px-3 py-3 text-center text-sm font-medium text-gray-500 dark:text-gray-400">{{ vm.t('common.status') }}</th>
              <th class="px-3 py-3 text-center text-sm font-medium text-gray-500 dark:text-gray-400">{{ vm.t('batchImage.detail.preview') }}</th>
              <th class="px-3 py-3 text-center text-sm font-medium text-gray-500 dark:text-gray-400">{{ vm.t('batchImage.detail.result') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100 dark:divide-dark-700">
            <tr
              v-for="item in vm.items"
              :key="vm.itemPreviewKey(item)"
              class="align-middle"
              :class="vm.detailItemRowClass(item)"
            >
              <td class="px-3 py-2.5 text-center">
                <span
                  class="block min-w-0 truncate font-mono text-sm"
                  :class="vm.isRecoveredOriginalFailure(item) ? 'text-gray-400 dark:text-gray-500' : 'text-gray-900 dark:text-white'"
                  :title="item.custom_id"
                >
                  {{ item.custom_id }}
                </span>
              </td>
              <td class="px-3 py-2.5 text-left" :class="vm.isRecoveredOriginalFailure(item) ? 'text-gray-400 dark:text-gray-500' : 'text-gray-700 dark:text-gray-300'">
                <div
                  class="batch-prompt-trigger cursor-default truncate rounded px-1 text-sm leading-6 focus:outline-none"
                  tabindex="0"
                  @pointerenter="vm.schedulePromptPopoverOpen($event, item.prompt_preview || '-')"
                  @pointerleave="vm.schedulePromptPopoverClose"
                  @mouseenter="vm.schedulePromptPopoverOpen($event, item.prompt_preview || '-')"
                  @mouseleave="vm.schedulePromptPopoverClose"
                  @click="vm.showPromptPopover($event, item.prompt_preview || '-')"
                  @focus="vm.showPromptPopover($event, item.prompt_preview || '-')"
                  @focusin="vm.showPromptPopover($event, item.prompt_preview || '-')"
                  @blur="vm.schedulePromptPopoverClose"
                >
                  {{ item.prompt_preview || '-' }}
                </div>
              </td>
              <td class="px-3 py-2.5 text-center">
                <span :class="vm.itemDisplayStatusBadgeClass(item)" class="badge max-w-full truncate whitespace-nowrap" :title="vm.itemDisplayStatusLabel(item)">
                  {{ vm.itemDisplayStatusLabel(item) }}
                </span>
              </td>
              <td class="px-3 py-2.5 text-center">
                <div class="mx-auto h-12 w-12 overflow-hidden rounded-md border border-gray-200 bg-gray-50 dark:border-dark-700 dark:bg-dark-800">
                  <button
                    v-if="vm.itemPreviewUrls[vm.itemPreviewKey(item)] && !vm.previewErrorIds.has(vm.itemPreviewKey(item))"
                    type="button"
                    class="block h-full w-full overflow-hidden"
                    :title="vm.t('batchImage.detail.previewZoom', { id: item.custom_id })"
                    @click="vm.openImagePreview(item)"
                  >
                    <img
                      :src="vm.itemPreviewUrls[vm.itemPreviewKey(item)]"
                      class="h-full w-full object-cover"
                      alt=""
                      @error="vm.handlePreviewError(vm.itemPreviewKey(item))"
                    />
                  </button>
                  <button
                    v-else-if="vm.canLoadItemPreview(item)"
                    type="button"
                    class="flex h-full w-full items-center justify-center text-gray-500 transition-colors hover:bg-gray-100 hover:text-primary-600 disabled:cursor-wait disabled:opacity-70 dark:text-gray-400 dark:hover:bg-dark-700"
                    :disabled="vm.previewLoadingIds.has(vm.itemPreviewKey(item))"
                    :title="vm.previewErrorIds.has(vm.itemPreviewKey(item)) ? vm.t('batchImage.detail.previewReload') : vm.t('batchImage.detail.previewLoad')"
                    @click="vm.loadItemPreview(item)"
                  >
                    <Icon :name="vm.previewLoadingIds.has(vm.itemPreviewKey(item)) ? 'refresh' : 'eye'" size="sm" :class="vm.previewLoadingIds.has(vm.itemPreviewKey(item)) ? 'animate-spin' : ''" />
                  </button>
                  <div v-else class="flex h-full w-full items-center justify-center text-gray-400" :title="item.image_count > 0 ? vm.t('batchImage.detail.previewUnavailable') : vm.t('batchImage.detail.noImage')">
                    <Icon name="document" size="sm" />
                  </div>
                </div>
              </td>
              <td class="px-3 py-2.5 text-center">
                <span
                  class="inline-flex max-w-full items-center justify-center truncate rounded-md px-2.5 py-1 text-xs font-medium leading-5 ring-1 ring-inset"
                  :class="vm.itemResultClass(item)"
                  :title="vm.itemResultLabel(item)"
                >
                  {{ vm.itemResultLabel(item) }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="rounded-lg border border-dashed border-gray-200 py-10 text-center dark:border-dark-700">
        <Icon name="refresh" size="lg" class="mx-auto mb-3 text-gray-400" :class="vm.loadingItems ? 'animate-spin' : ''" />
        <p class="text-sm font-medium text-gray-700 dark:text-gray-200">
          {{ vm.loadingItems ? vm.t('batchImage.detail.loadingItems') : vm.t('batchImage.detail.noItems') }}
        </p>
        <p v-if="!vm.loadingItems" class="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {{ vm.t('batchImage.detail.noItemsHint') }}
        </p>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-3">
        <button type="button" class="btn btn-secondary" :disabled="!vm.job || !vm.canCancel(vm.job) || vm.cancelling" @click="vm.cancelSelected">
          <Icon v-if="vm.cancelling" name="refresh" size="sm" class="mr-2 animate-spin" />
          {{ vm.t('batchImage.actions.cancelJob') }}
        </button>
        <button
          v-if="vm.job && vm.displayJob && vm.canRetry(vm.displayJob)"
          type="button"
          class="btn btn-secondary inline-flex min-w-[116px] items-center justify-center"
          :disabled="vm.retryingBatchId === vm.job.id"
          @click="vm.retrySelected"
        >
          <Icon name="refresh" size="sm" class="mr-2" :class="vm.job && vm.retryingBatchId === vm.job.id ? 'animate-spin' : ''" />
          {{ vm.t('batchImage.actions.retryFailedItems') }}
        </button>
        <button
          type="button"
          class="btn btn-primary inline-flex min-w-[112px] items-center justify-center"
          :disabled="!vm.job || !vm.canDownload(vm.job) || vm.downloading"
          @click="vm.downloadSelected"
        >
          <Icon
            :name="vm.job && vm.isDownloadingJob(vm.job.id) ? 'refresh' : 'download'"
            size="sm"
            class="mr-2"
            :class="vm.job && vm.isDownloadingJob(vm.job.id) ? 'animate-spin' : ''"
          />
          {{ vm.t('batchImage.actions.downloadZip') }}
        </button>
      </div>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import BaseDialog from '@/theme/components/common/BaseDialog.vue'
import Icon from '@/theme/components/icons/Icon.vue'

defineProps<{ vm: Record<string, any> }>()
</script>
