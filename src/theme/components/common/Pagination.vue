<template>
  <PaginationRoot
    as="div"
    :page="page"
    :items-per-page="pageSize"
    :total="total"
    :disabled="totalPages === 0"
    class="st-pagination"
    @update:page="goToPage"
  >
    <div class="flex flex-1 items-center justify-between sm:hidden">
      <!-- Mobile pagination -->
      <PaginationPrev
        :aria-label="t('pagination.previous')"
        class="relative inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-600 dark:bg-dark-700 dark:text-gray-200 dark:hover:bg-dark-600"
      >
        {{ t('pagination.previous') }}
      </PaginationPrev>
      <span class="text-sm text-gray-700 dark:text-gray-300">
        {{ t('pagination.pageOf', { page, total: totalPages }) }}
      </span>
      <PaginationNext
        :aria-label="t('pagination.next')"
        class="relative ml-3 inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-600 dark:bg-dark-700 dark:text-gray-200 dark:hover:bg-dark-600"
      >
        {{ t('pagination.next') }}
      </PaginationNext>
    </div>

    <div class="st-pagination__main">
      <!-- 左侧统计与控制：统计是弱化说明文字，每页选择是独立控件，中间留分隔 -->
      <div class="st-pagination__meta">
        <p class="st-pagination__summary">
          <span class="st-pagination__range">
            <span>{{ t('pagination.showing') }}</span>
            <b>{{ fromItem }}</b>
            <span>{{ t('pagination.to') }}</span>
            <b>{{ toItem }}</b>
          </span>
          <span class="st-pagination__sep" aria-hidden="true">·</span>
          <span class="st-pagination__total">
            <span>{{ t('pagination.of') }}</span>
            <b>{{ total }}</b>
            <span>{{ t('pagination.results') }}</span>
          </span>
        </p>

        <!-- Page size selector -->
        <div v-if="showPageSizeSelector" class="st-pagination__size">
          <span class="st-pagination__size-label">{{ t('pagination.perPage') }}:</span>
          <div class="page-size-select">
            <Select
              :model-value="pageSize"
              :options="pageSizeSelectOptions"
              @update:model-value="handlePageSizeChange"
            />
          </div>
        </div>

        <div v-if="showJump" class="st-pagination__jump">
          <span class="st-pagination__size-label">{{ t('pagination.jumpTo') }}</span>
          <input
            v-model="jumpPage"
            type="number"
            min="1"
            :max="totalPages"
            class="input w-20 text-sm"
            :placeholder="t('pagination.jumpPlaceholder')"
            @keyup.enter="submitJump"
          />
          <button type="button" class="btn btn-ghost btn-sm" @click="submitJump">
            {{ t('pagination.jumpAction') }}
          </button>
        </div>
      </div>

      <!-- Desktop pagination buttons -->
      <nav
        class="st-pagination__nav"
        aria-label="Pagination"
      >
        <!-- Previous button -->
        <PaginationPrev
          class="relative inline-flex items-center rounded-l-md border border-gray-300 bg-white px-2 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-600 dark:bg-dark-700 dark:text-gray-400 dark:hover:bg-dark-600"
          :aria-label="t('pagination.previous')"
        >
          <Icon name="chevronLeft" size="md" />
        </PaginationPrev>

        <template v-for="(pageNum, index) in visiblePages" :key="typeof pageNum === 'number' ? pageNum : `ellipsis-${index}`">
          <PaginationListItem
            v-if="typeof pageNum === 'number'"
            :value="pageNum"
            :aria-label="t('pagination.goToPage', { page: pageNum })"
            :class="[pageButtonClass, pageNum === page
              ? 'z-10 border-primary-500 bg-primary-50 text-primary-600 dark:bg-primary-900/30 dark:text-primary-400'
              : inactivePageClass]"
          />
          <PaginationEllipsis v-else as="button" type="button" disabled aria-hidden="true"
            :class="[pageButtonClass, inactivePageClass, 'cursor-default']">...</PaginationEllipsis>
        </template>

        <!-- Next button -->
        <PaginationNext
          class="relative inline-flex items-center rounded-r-md border border-gray-300 bg-white px-2 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-dark-600 dark:bg-dark-700 dark:text-gray-400 dark:hover:bg-dark-600"
          :aria-label="t('pagination.next')"
        >
          <Icon name="chevronRight" size="md" />
        </PaginationNext>
      </nav>
    </div>
  </PaginationRoot>
</template>

<script setup lang="ts">
import { PaginationEllipsis, PaginationListItem, PaginationNext, PaginationPrev, PaginationRoot } from 'reka-ui'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from '@/theme/components/icons/Icon.vue'
import Select from './Select.vue'
import { getConfiguredTablePageSizeOptions, normalizeTablePageSize } from '@/utils/tablePreferences'
import { setPersistedPageSize } from '@/composables/usePersistedPageSize'

const { t } = useI18n()

interface Props {
  total: number
  page: number
  pageSize: number
  pageSizeOptions?: number[]
  showPageSizeSelector?: boolean
  showJump?: boolean
}

interface Emits {
  (e: 'update:page', page: number): void
  (e: 'update:pageSize', pageSize: number): void
}

const props = withDefaults(defineProps<Props>(), {
  pageSizeOptions: () => getConfiguredTablePageSizeOptions(),
  showPageSizeSelector: true,
  showJump: false
})

const emit = defineEmits<Emits>()

const totalPages = computed(() => Math.ceil(props.total / props.pageSize))

const fromItem = computed(() => {
  if (props.total === 0) return 0
  return (props.page - 1) * props.pageSize + 1
})

const toItem = computed(() => {
  const to = props.page * props.pageSize
  return to > props.total ? props.total : to
})

const pageSizeSelectOptions = computed(() => {
  const options = Array.from(
    new Set([
      ...getConfiguredTablePageSizeOptions(),
      normalizeTablePageSize(props.pageSize)
    ])
  ).sort((a, b) => a - b)

  return options.map((size) => ({
    value: size,
    label: String(size)
  }))
})

const jumpPage = ref('')
const pageButtonClass = 'relative inline-flex items-center border px-4 py-2 text-sm font-medium'
const inactivePageClass = 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-dark-600 dark:bg-dark-700 dark:text-gray-300 dark:hover:bg-dark-600'

// Keep the theme's compact window at the first and last pages.
const visiblePages = computed(() => {
  const pages: (number | string)[] = []
  const maxVisible = 7
  const total = totalPages.value

  if (total <= maxVisible) {
    // Show all pages if total is small
    for (let i = 1; i <= total; i++) {
      pages.push(i)
    }
  } else {
    // Always show first page
    pages.push(1)

    const start = Math.max(2, props.page - 2)
    const end = Math.min(total - 1, props.page + 2)

    // Add ellipsis before if needed
    if (start > 2) {
      pages.push('...')
    }

    // Add middle pages
    for (let i = start; i <= end; i++) {
      pages.push(i)
    }

    // Add ellipsis after if needed
    if (end < total - 1) {
      pages.push('...')
    }

    // Always show last page
    pages.push(total)
  }

  return pages
})

const goToPage = (newPage: number) => {
  if (newPage >= 1 && newPage <= totalPages.value && newPage !== props.page) {
    emit('update:page', newPage)
  }
}

const handlePageSizeChange = (value: string | number | boolean | null) => {
  if (value === null || typeof value === 'boolean') return
  const newPageSize = normalizeTablePageSize(typeof value === 'string' ? parseInt(value, 10) : value)
  setPersistedPageSize(newPageSize)
  emit('update:pageSize', newPageSize)
}

const submitJump = () => {
  const value = String(jumpPage.value).trim()
  if (!value) return
  const pageNum = Number.parseInt(value, 10)
  if (Number.isNaN(pageNum)) return
  const nextPage = Math.min(Math.max(pageNum, 1), totalPages.value)
  jumpPage.value = ''
  goToPage(nextPage)
}
</script>

<style scoped>
/* 用户端分页条：左侧「统计信息 + 每页选择」、右侧翻页按钮。
   统计信息用弱化小字，数字稍重；每页选择是独立控件，用分隔线拉开，
   避免两段长得一样、挤在一起。 */
.st-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  padding: 10px 16px;
  border-top: 1px solid var(--st-line);
  background: transparent;
  min-width: 0;
}
.st-pagination__main {
  display: none;
  flex: 1;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-width: 0;
}
.st-pagination__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 18px;
  min-width: 0;
}
.st-pagination__summary {
  display: inline-flex;
  align-items: baseline;
  gap: 0;
  margin: 0;
  color: var(--st-ink-3);
  font-size: 0.78rem;
  line-height: 1.6;
  letter-spacing: 0.01em;
  white-space: nowrap;
}
/* 「显示 x 至 y」和「共 z 条结果」分成两组，中间用弱化圆点隔开，避免糊成一句 */
.st-pagination__range,
.st-pagination__total {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
}
.st-pagination__sep {
  margin-inline: 10px;
  color: var(--st-line-2, var(--st-ink-3));
  font-weight: 400;
}
.st-pagination__summary b {
  color: var(--st-ink-2);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  margin-inline: 0;
}
.st-pagination__size {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-inline-start: 18px;
  border-inline-start: 1px solid var(--st-line);
}
.st-pagination__size-label {
  color: var(--st-ink-3);
  font-size: 0.76rem;
  line-height: 1.6;
  white-space: nowrap;
}
.st-pagination__size .page-size-select { width: 72px; }
.st-pagination__jump {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-inline-start: 18px;
  border-inline-start: 1px solid var(--st-line);
}
.st-pagination__nav {
  position: relative;
  z-index: 0;
  display: inline-flex;
  flex: none;
  border-radius: var(--st-r-sm);
  overflow: hidden;
  box-shadow: var(--st-shadow-1);
}
.st-pagination__nav :deep(button) {
  border-color: var(--st-line);
  background: var(--st-bg);
  color: var(--st-ink-2);
}
.st-pagination__nav :deep(button:hover:not(:disabled)) {
  background: var(--st-bg-soft);
  color: var(--st-ink);
}
@media (min-width: 640px) {
  .st-pagination__main { display: flex; }
}
</style>
