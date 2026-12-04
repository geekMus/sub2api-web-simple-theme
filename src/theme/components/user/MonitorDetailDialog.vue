<template>
  <BaseDialog
    :show="show"
    :title="title"
    width="wide"
    @close="$emit('close')"
  >
    <div v-if="loading" class="py-8 text-center text-sm text-gray-500">
      {{ t('common.loading') }}
    </div>
    <div v-else-if="!detail" class="py-8 text-center text-sm text-gray-500">
      {{ t('channelStatus.detailLoadError') }}
    </div>
    <template v-else>
      <!-- 桌面：多列表格；窄屏改用卡片列表，避免 5~7 列被横向裁切 -->
      <div class="mdd__table overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-gray-200 dark:border-dark-700">
            <tr class="text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400">
              <th class="py-2 pr-3">{{ t('channelStatus.detailColumns.model') }}</th>
              <th class="py-2 pr-3">{{ t('channelStatus.detailColumns.latestStatus') }}</th>
              <th class="py-2 pr-3">{{ t('channelStatus.detailColumns.latestLatency') }}</th>
              <th class="py-2 pr-3">{{ t('channelStatus.detailColumns.availability7d') }}</th>
              <th class="py-2 pr-3">{{ t('channelStatus.detailColumns.availability15d') }}</th>
              <th class="py-2 pr-3">{{ t('channelStatus.detailColumns.availability30d') }}</th>
              <th class="py-2 pr-3">{{ t('channelStatus.detailColumns.avgLatency7d') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="m in detail.models"
              :key="m.model"
              class="border-b border-gray-100 dark:border-dark-800"
            >
              <td class="py-2 pr-3 font-medium text-gray-900 dark:text-gray-100">{{ formatMonitorModel(m.model) }}</td>
              <td class="py-2 pr-3">
                <span
                  class="inline-flex items-center rounded-full px-2 py-0.5 text-[11px]"
                  :class="statusBadgeClass(m.latest_status)"
                >
                  {{ statusLabel(m.latest_status) }}
                </span>
              </td>
              <td class="py-2 pr-3 text-gray-700 dark:text-gray-300">{{ formatLatency(m.latest_latency_ms) }}</td>
              <td class="py-2 pr-3 text-gray-700 dark:text-gray-300">{{ formatPercent(m.availability_7d) }}</td>
              <td class="py-2 pr-3 text-gray-700 dark:text-gray-300">{{ formatPercent(m.availability_15d) }}</td>
              <td class="py-2 pr-3 text-gray-700 dark:text-gray-300">{{ formatPercent(m.availability_30d) }}</td>
              <td class="py-2 pr-3 text-gray-700 dark:text-gray-300">{{ formatLatency(m.avg_latency_7d_ms) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <ul class="mdd__cards">
        <li v-for="m in detail.models" :key="m.model" class="mdd__card">
          <div class="mdd__head">
            <span class="mdd__model">{{ formatMonitorModel(m.model) }}</span>
            <span
              class="inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px]"
              :class="statusBadgeClass(m.latest_status)"
            >
              {{ statusLabel(m.latest_status) }}
            </span>
          </div>
          <dl class="mdd__metrics">
            <div class="mdd__metric">
              <dt>{{ t('channelStatus.detailColumns.latestLatency') }}</dt>
              <dd class="st-num">{{ formatLatency(m.latest_latency_ms) }}</dd>
            </div>
            <div class="mdd__metric">
              <dt>{{ t('channelStatus.detailColumns.avgLatency7d') }}</dt>
              <dd class="st-num">{{ formatLatency(m.avg_latency_7d_ms) }}</dd>
            </div>
            <div class="mdd__metric">
              <dt>{{ t('channelStatus.detailColumns.availability7d') }}</dt>
              <dd class="st-num">{{ formatPercent(m.availability_7d) }}</dd>
            </div>
            <div class="mdd__metric">
              <dt>{{ t('channelStatus.detailColumns.availability15d') }}</dt>
              <dd class="st-num">{{ formatPercent(m.availability_15d) }}</dd>
            </div>
            <div class="mdd__metric">
              <dt>{{ t('channelStatus.detailColumns.availability30d') }}</dt>
              <dd class="st-num">{{ formatPercent(m.availability_30d) }}</dd>
            </div>
          </dl>
        </li>
      </ul>
    </template>

    <template #footer>
      <div class="flex justify-end">
        <button @click="$emit('close')" class="btn btn-secondary">
          {{ t('channelStatus.closeDetail') }}
        </button>
      </div>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppStore } from '@/stores/app'
import { extractApiErrorMessage } from '@/utils/apiError'
import {
  status as fetchChannelMonitorDetail,
  type UserMonitorDetail,
} from '@/api/channelMonitor'
import BaseDialog from '@/theme/components/common/BaseDialog.vue'
import { useChannelMonitorFormat } from '@/composables/useChannelMonitorFormat'

const props = defineProps<{
  show: boolean
  monitorId: number | null
  title: string
}>()

defineEmits<{
  (e: 'close'): void
}>()

const { t } = useI18n()
const appStore = useAppStore()
const { statusLabel, statusBadgeClass, formatLatency, formatPercent, formatMonitorModel } = useChannelMonitorFormat()

const detail = ref<UserMonitorDetail | null>(null)
const loading = ref(false)
const loadedId = ref<number | null>(null)
let requestVersion = 0

async function preload(id: number): Promise<void> {
  if (loadedId.value === id && !loading.value) return
  await load(id)
  loadedId.value = id
}

async function load(id: number) {
  const version = ++requestVersion
  detail.value = null
  loading.value = true
  try {
    const result = await fetchChannelMonitorDetail(id)
    if (version === requestVersion) detail.value = result
  } catch (err: unknown) {
    if (version !== requestVersion) return
    appStore.showError(extractApiErrorMessage(err, t('channelStatus.detailLoadError')))
  } finally {
    if (version === requestVersion) loading.value = false
  }
}

watch(
  () => [props.show, props.monitorId] as const,
  ([show, id], _, onCleanup) => {
    onCleanup(() => { requestVersion++ })
    if (!show) {
      detail.value = null
      loadedId.value = null
      loading.value = false
      return
    }
    if (id != null && loadedId.value !== id) void load(id)
  },
  { immediate: true },
)

defineExpose({ preload })
</script>

<style scoped>
/* 宽屏走表格；≤639px 改卡片列表，长模型名可换行，不再横向裁切 */
.mdd__cards { display: none; }

@media (max-width: 639px) {
  .mdd__table { display: none; }
  .mdd__cards { display: flex; flex-direction: column; gap: 10px; margin: 0; padding: 0; list-style: none; }
  .mdd__card {
    border: 1px solid var(--st-line);
    border-radius: var(--st-r-md);
    background: var(--st-bg-soft);
    padding: 12px 14px;
  }
  .mdd__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
  .mdd__model {
    min-width: 0;
    font-size: 0.92rem;
    font-weight: 600;
    color: var(--st-ink);
    overflow-wrap: anywhere;
  }
  .mdd__metrics {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 14px;
    margin: 10px 0 0;
    padding-top: 10px;
    border-top: 1px solid var(--st-line);
  }
  .mdd__metric { min-width: 0; }
  .mdd__metric dt { font-size: 0.72rem; color: var(--st-ink-3); }
  .mdd__metric dd { margin: 2px 0 0; font-size: 0.92rem; font-weight: 500; color: var(--st-ink); }
}
</style>
