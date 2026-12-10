<template>
  <div class="ulog" :class="{ 'ulog--with-footer': total > 0 }">
    <div v-if="timeSort || pendingGeoCount > 0" class="ulog__tools" :class="{ 'ulog__tools--with-geo': pendingGeoCount > 0 }">
      <button
        v-if="timeSort"
        type="button"
        class="ulog__card-sort"
        :title="timeSort.nextLabel"
        @click="toggleTimeSort"
      >
        <span class="ulog__sort-field">{{ t('usage.errors.time') }}</span>
        <span class="ulog__sort-direction" aria-live="polite">{{ timeSort.label }}</span>
        <SortIndicator :direction="timeSort.direction" />
      </button>
      <div v-if="pendingGeoCount > 0" class="ulog__geo">
        <span class="ulog__geo-hint">{{ t('usage.ipGeo.pending', { count: pendingGeoCount }) }}</span>
        <button type="button" class="st-btn st-btn--quiet st-btn--sm" :disabled="geoLoading" @click="runGeoBatch">
          {{ geoLoading ? t('usage.ipGeo.batchFetching') : t('usage.ipGeo.batchFetch') }}
        </button>
      </div>
    </div>

    <!-- 移动端用卡片展示错误记录。 -->
    <div class="ulog__cards">
      <article
        v-for="row in rows"
        :key="'m-' + row.id"
        class="ulog__card ulog__card--clickable"
        @click="openDetail(row.id)"
      >
        <header class="flex items-baseline justify-between gap-3 min-w-0">
          <span class="ulog__card-time st-num">
            <b>{{ fmtDate(row.created_at) }}</b>
            <span>{{ fmtClock(row.created_at) }}</span>
          </span>
          <span class="ulog__status" :class="statusTone(row.status_code)">
            <i class="ulog__status-dot" aria-hidden="true"></i>
            <span class="st-num">{{ row.status_code || '—' }}</span>
          </span>
        </header>

        <div class="ulog__card-model">
          <i class="ulog__model-dot" aria-hidden="true"></i>
          <span class="ulog__model">{{ row.model || '—' }}</span>
          <span v-if="requestTypeLabel(row)" class="ulog__badge" :class="requestTypeClass(row)">
            <svg v-if="isStreamRequestType(row)" viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <path d="M1.5 8c1.6-3 3.2-3 4.8 0s3.2 3 4.8 0 2.4-2.2 3.4-1.2" stroke-linecap="round" />
            </svg>
            <svg v-else viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
              <path d="M2 5h9M8.5 2.5L11 5 8.5 7.5M14 11H5M7.5 8.5L5 11l2.5 2.5" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            {{ requestTypeLabel(row) }}
          </span>
        </div>

        <dl class="ulog__card-facts">
          <div v-if="isShown('endpoint')" class="ulog__card-fact">
            <dt>{{ colLabel('endpoint') }}</dt>
            <dd class="ulog__mono">{{ row.inbound_endpoint || '—' }}</dd>
          </div>
          <div v-if="isShown('client_ip')" class="ulog__card-fact">
            <dt>{{ colLabel('client_ip') }}</dt>
            <dd @click.stop>
              <span v-if="row.client_ip" class="ulog__mono">{{ row.client_ip }}</span>
              <span v-else class="ulog__muted">—</span>
              <IpGeoCell v-if="row.client_ip" :ip="row.client_ip" />
            </dd>
          </div>
          <div v-if="isShown('group')" class="ulog__card-fact">
            <dt>{{ colLabel('group') }}</dt>
            <dd>{{ row.group_name || '—' }}</dd>
          </div>
          <div v-if="isShown('platform')" class="ulog__card-fact">
            <dt>{{ colLabel('platform') }}</dt>
            <dd>{{ row.platform || '—' }}</dd>
          </div>
          <div v-if="isShown('category')" class="ulog__card-fact">
            <dt>{{ colLabel('category') }}</dt>
            <dd>{{ categoryLabel(row.category) }}</dd>
          </div>
          <div v-if="isShown('message')" class="ulog__card-fact ulog__card-fact--wide">
            <dt>{{ colLabel('message') }}</dt>
            <dd>{{ row.message || '—' }}</dd>
          </div>
          <div v-if="isShown('user_agent')" class="ulog__card-fact ulog__card-fact--wide">
            <dt>{{ colLabel('user_agent') }}</dt>
            <dd class="ulog__ua">{{ row.user_agent || '—' }}</dd>
          </div>
          <div v-if="isShown('key_name')" class="ulog__card-fact">
            <dt>{{ colLabel('key_name') }}</dt>
            <dd>
              {{ row.key_name || '—' }}
              <span v-if="row.key_deleted" class="ulog__badge ulog__badge--danger ulog__badge--inline">{{ t('usage.errors.keyDeleted') }}</span>
            </dd>
          </div>
        </dl>
      </article>
    </div>

    <div ref="scrollEl" class="ulog__scroll">
      <table class="ulog__table">
        <thead>
          <tr>
            <th
              v-for="col in columns"
              :key="col.key"
              scope="col"
              :class="['ulog__th', 'ulog__th--' + col.key, { 'st-pin-end': col.key === 'key_name', 'st-pin-end--shadow': col.key === 'key_name' && showPinShadow }]"
              :aria-sort="col.sortable ? ariaSort(col.key) : undefined"
            >
              <button
                v-if="col.sortable"
                type="button"
                class="ulog__sort"
                :title="sortTitle(col.key)"
                @click="onSort(col.key)"
              >
                {{ col.label }}
                <SortIndicator :direction="sortDirection(col.key)" />
              </button>
              <template v-else>{{ col.label }}</template>
            </th>
          </tr>
        </thead>
        <tbody>
          <template v-if="loading">
            <tr v-for="i in 5" :key="'sk-' + i" class="ulog__row">
              <td v-for="col in columns" :key="col.key" class="ulog__td" :class="'ulog__td--' + col.key">
                <span class="st-skeleton ulog__sk"></span>
              </td>
            </tr>
          </template>
          <template v-else-if="rows.length === 0">
            <tr>
              <td :colspan="columns.length" class="ulog__td ulog__td--empty">
                <EmptyState :message="t('usage.errors.empty')" />
              </td>
            </tr>
          </template>
          <template v-else>
            <tr
              v-for="row in rows"
              :key="row.id"
              class="ulog__row ulog__row--clickable"
              tabindex="0"
              @click="openDetail(row.id)"
              @keydown.enter="openDetail(row.id)"
            >
              <td
                v-for="col in columns"
                :key="col.key"
                class="ulog__td"
                :class="['ulog__td--' + col.key, { 'st-pin-end': col.key === 'key_name', 'st-pin-end--body': col.key === 'key_name', 'st-pin-end--shadow': col.key === 'key_name' && showPinShadow }]"
              >
                <template v-if="col.key === 'key_name'">
                  <span v-if="row.key_name" class="ulog__key" :title="row.key_name">{{ row.key_name }}</span>
                  <span v-else class="ulog__muted">—</span>
                  <span v-if="row.key_deleted" class="ulog__badge ulog__badge--danger ulog__badge--inline">{{ t('usage.errors.keyDeleted') }}</span>
                </template>

                <template v-else-if="col.key === 'model'">
                  <span class="ulog__model-wrap">
                    <i class="ulog__model-dot" aria-hidden="true"></i>
                    <span class="ulog__model" :title="row.model || ''">{{ row.model || '—' }}</span>
                  </span>
                </template>

                <template v-else-if="col.key === 'endpoint'">
                  <span class="ulog__mono" :title="row.inbound_endpoint || ''">{{ row.inbound_endpoint || '—' }}</span>
                </template>

                <template v-else-if="col.key === 'client_ip'">
                  <div @click.stop>
                    <template v-if="row.client_ip">
                      <span class="ulog__mono">{{ row.client_ip }}</span>
                      <IpGeoCell :ip="row.client_ip" />
                    </template>
                    <span v-else class="ulog__muted">—</span>
                  </div>
                </template>

                <template v-else-if="col.key === 'group'">
                  <span v-if="row.group_name" class="ulog__group" :title="row.group_name">{{ row.group_name }}</span>
                  <span v-else class="ulog__muted">—</span>
                </template>

                <template v-else-if="col.key === 'type'">
                  <span v-if="requestTypeLabel(row)" class="ulog__badge" :class="requestTypeClass(row)">
                    <svg v-if="isStreamRequestType(row)" viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                      <path d="M1.5 8c1.6-3 3.2-3 4.8 0s3.2 3 4.8 0 2.4-2.2 3.4-1.2" stroke-linecap="round" />
                    </svg>
                    <svg v-else viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                      <path d="M2 5h9M8.5 2.5L11 5 8.5 7.5M14 11H5M7.5 8.5L5 11l2.5 2.5" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                    {{ requestTypeLabel(row) }}
                  </span>
                  <span v-else class="ulog__muted">—</span>
                </template>

                <template v-else-if="col.key === 'platform'">
                  <span class="ulog__platform" :title="row.platform || ''">
                    <i class="ulog__platform-dot" :class="platformTone(row.platform)" aria-hidden="true"></i>
                    <span>{{ row.platform || '—' }}</span>
                  </span>
                </template>

                <template v-else-if="col.key === 'category'">
                  <span v-if="row.category" class="ulog__cat" :class="categoryTone(row.category)">{{ categoryLabel(row.category) }}</span>
                  <span v-else class="ulog__muted">—</span>
                </template>

                <template v-else-if="col.key === 'status'">
                  <span class="ulog__status" :class="statusTone(row.status_code)">
                    <i class="ulog__status-dot" aria-hidden="true"></i>
                    <span class="st-num">{{ row.status_code || '—' }}</span>
                  </span>
                </template>

                <template v-else-if="col.key === 'message'">
                  <span class="ulog__message" :title="row.message || ''">
                    <Icon name="exclamationCircle" size="xs" class="ulog__message-icon" :class="{ 'ulog__message-icon--danger': row.status_code >= 500 }" />
                    <span class="ulog__message-text">{{ row.message || '—' }}</span>
                  </span>
                </template>

                <template v-else-if="col.key === 'created_at'">
                  <span class="ulog__time">
                    <b class="st-num">{{ fmtDate(row.created_at) }}</b>
                    <span class="st-num">{{ fmtClock(row.created_at) }}</span>
                  </span>
                </template>

                <template v-else-if="col.key === 'user_agent'">
                  <span class="ulog__ua" :title="row.user_agent || ''">{{ row.user_agent || '—' }}</span>
                </template>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>

    <div v-if="total > 0" class="ulog__footer">
      <div class="logs__pager">
        <Pagination
          :page="page"
          :page-size="pageSize"
          :total="total"
          @update:page="$emit('update:page', $event)"
          @update:pageSize="$emit('update:pageSize', $event)"
        />
      </div>
    </div>

    <UserErrorDetailModal v-model:show="showDetail" :error-id="selectedId" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import EmptyState from '@/theme/components/common/EmptyState.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import IpGeoCell from '@/theme/components/common/IpGeoCell.vue'
import Pagination from '@/theme/components/common/Pagination.vue'
import SortIndicator from '@/theme/components/icons/SortIndicator.vue'
import UserErrorDetailModal from '@/theme/components/user/UserErrorDetailModal.vue'
import { useBillingCopy } from '@/composables/copy/billing'
import { fetchBatch, getEntry } from '@/utils/ipGeoLookup'
import { mapErrorSortKey, numericRequestTypeKind, requestTypeLabelKey } from '@/utils/errorBadges'
import type { UserErrorRequest } from '@/types'
import type { Column } from '@/theme/components/common/types'

const props = withDefaults(defineProps<{
  rows: UserErrorRequest[]
  total: number
  loading: boolean
  page: number
  pageSize: number
  /** 列设置:仅显示这些 key 的列;不传则全显(key 须与 allColumns 一致) */
  visibleColumnKeys?: string[]
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}>(), {
  sortBy: 'created_at',
  sortOrder: 'desc',
})

const emit = defineEmits<{
  (e: 'update:page', v: number): void
  (e: 'update:pageSize', v: number): void
  (e: 'ipGeoBatchFailed'): void
  (e: 'sort', sortBy: string, sortOrder: 'asc' | 'desc'): void
}>()

const { t } = useI18n()
const { c } = useBillingCopy()

// 列序对齐用户端用量明细：时间 → 模型 → 端点 → IP → 分组 → 类型 → 平台 → 分类
// → 状态 → 错误信息 → UA，密钥名称固定在最右侧（与用量明细的费用列同位置）。
// 只有时间和状态码可排序。
const allColumns = computed<Column[]>(() => [
  { key: 'created_at', label: t('usage.errors.time'), sortable: true },
  { key: 'status', label: t('usage.errors.status'), sortable: true },
  { key: 'model', label: t('usage.errors.model') },
  { key: 'endpoint', label: t('usage.errors.endpoint') },
  { key: 'client_ip', label: 'IP' },
  { key: 'group', label: t('admin.usage.group') },
  { key: 'type', label: t('usage.type') },
  { key: 'platform', label: t('usage.errors.platform') },
  { key: 'category', label: t('usage.errors.category') },
  { key: 'message', label: t('usage.errors.message') },
  { key: 'user_agent', label: t('usage.userAgent') },
  { key: 'key_name', label: t('usage.errors.keyName') },
])

const columns = computed<Column[]>(() =>
  props.visibleColumnKeys
    ? allColumns.value.filter((c) => props.visibleColumnKeys!.includes(c.key))
    : allColumns.value
)

const timeSort = computed(() => {
  const ascending = props.sortBy === 'created_at' && props.sortOrder === 'asc'
  return {
    direction: props.sortBy === 'created_at' ? props.sortOrder : 'none',
    label: c(ascending ? 'usage.logs.oldest' : 'usage.logs.newest'),
    nextLabel: c(ascending ? 'usage.logs.newest' : 'usage.logs.oldest'),
  } as const
})

function sortKeyOf(key: string): string {
  return mapErrorSortKey(key)
}

function sortDirection(key: string): 'asc' | 'desc' | 'none' {
  return props.sortBy === sortKeyOf(key) ? props.sortOrder : 'none'
}

function ariaSort(key: string): 'ascending' | 'descending' | undefined {
  if (props.sortBy !== sortKeyOf(key)) return undefined
  return props.sortOrder === 'asc' ? 'ascending' : 'descending'
}

function sortTitle(key: string): string | undefined {
  if (props.sortBy !== sortKeyOf(key)) return undefined
  return props.sortOrder === 'asc' ? c('usage.logs.newest') : c('usage.logs.oldest')
}

function onSort(key: string) {
  const mapped = sortKeyOf(key)
  const next = props.sortBy === mapped && props.sortOrder === 'asc' ? 'desc' : 'asc'
  emit('sort', mapped, next)
}

function toggleTimeSort() {
  onSort('created_at')
}

function isShown(key: string): boolean {
  return columns.value.some((col) => col.key === key)
}

function colLabel(key: string): string {
  return columns.value.find((col) => col.key === key)?.label ?? key
}

function fmtDate(raw: string | null | undefined): string {
  const date = raw ? new Date(raw) : null
  if (!date || Number.isNaN(date.getTime())) return String(raw ?? '—').slice(5, 10)
  return date.toLocaleDateString(undefined, { month: '2-digit', day: '2-digit' })
}

function fmtClock(raw: string | null | undefined): string {
  const date = raw ? new Date(raw) : null
  if (!date || Number.isNaN(date.getTime())) return String(raw ?? '').slice(11, 16)
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function categoryLabel(category: string): string {
  return category ? t('usage.errors.categories.' + category) : '—'
}

function requestTypeKind(row: UserErrorRequest) {
  return numericRequestTypeKind(row.request_type, row.stream)
}

function requestTypeLabel(row: UserErrorRequest): string {
  const kind = requestTypeKind(row)
  return kind ? t(requestTypeLabelKey(kind)) : ''
}

function requestTypeClass(row: UserErrorRequest): string {
  const kind = requestTypeKind(row)
  if (!kind) return ''
  return kind === 'stream' || kind === 'ws_v2' || kind === 'live' ? 'ulog__badge--stream' : 'ulog__badge--sync'
}

function statusTone(code: number): string {
  if (code >= 500) return 'ulog__status--danger'
  if (code >= 400) return 'ulog__status--warn'
  return 'ulog__status--neutral'
}

function isStreamRequestType(row: UserErrorRequest): boolean {
  const kind = requestTypeKind(row)
  return kind === 'stream' || kind === 'ws_v2' || kind === 'live'
}

function platformTone(platform: string): string {
  return ['openai', 'anthropic', 'gemini'].includes(platform)
    ? 'ulog__platform-dot--' + platform
    : 'ulog__platform-dot--default'
}

function categoryTone(category: string): string {
  if (['auth', 'upstream', 'service_unavailable', 'cyber'].includes(category)) return 'ulog__cat--danger'
  if (['rate_limit', 'invalid_request'].includes(category)) return 'ulog__cat--warn'
  if (['quota', 'internal'].includes(category)) return 'ulog__cat--brand'
  return 'ulog__cat--muted'
}

const geoIps = computed(() =>
  Array.from(new Set(props.rows.map((row) => row.client_ip).filter((ip): ip is string => Boolean(ip)))),
)

const pendingGeoCount = computed(
  () => geoIps.value.filter((ip) => ['idle', 'error'].includes(getEntry(ip).status)).length,
)

const geoLoading = ref(false)
async function runGeoBatch() {
  geoLoading.value = true
  try {
    const ok = await fetchBatch(geoIps.value)
    if (!ok) emit('ipGeoBatchFailed')
  } finally {
    geoLoading.value = false
  }
}

const scrollEl = ref<HTMLElement | null>(null)
const showPinShadow = ref(false)
let pinResizeObserver: ResizeObserver | null = null

function updatePinShadow() {
  const el = scrollEl.value
  if (!el) {
    showPinShadow.value = false
    return
  }
  // 右侧固定列：只有内容还没滚到最右端时，左侧才有内容被它压住。
  showPinShadow.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
}

onMounted(() => {
  updatePinShadow()
  scrollEl.value?.addEventListener('scroll', updatePinShadow, { passive: true })
  if (typeof ResizeObserver !== 'undefined' && scrollEl.value) {
    pinResizeObserver = new ResizeObserver(updatePinShadow)
    pinResizeObserver.observe(scrollEl.value)
  } else {
    window.addEventListener('resize', updatePinShadow, { passive: true })
  }
})

onBeforeUnmount(() => {
  scrollEl.value?.removeEventListener('scroll', updatePinShadow)
  window.removeEventListener('resize', updatePinShadow)
  pinResizeObserver?.disconnect()
  pinResizeObserver = null
})

const showDetail = ref(false)
const selectedId = ref<number | null>(null)

function openDetail(id: number) {
  selectedId.value = id
  showDetail.value = true
}
</script>

<style scoped src="./usage/usage-log-table.css"></style>

<style scoped>
.ulog__table { min-width: 1280px; }
.ulog__th--key_name, .ulog__td--key_name { min-width: 148px; }
.ulog__th--model, .ulog__td--model { min-width: 160px; }
.ulog__th--endpoint, .ulog__td--endpoint { min-width: 180px; }
.ulog__th--client_ip, .ulog__td--client_ip { min-width: 150px; }
.ulog__th--group, .ulog__td--group { min-width: 130px; }
.ulog__th--type, .ulog__td--type { min-width: 84px; white-space: nowrap; }
.ulog__th--platform, .ulog__td--platform { min-width: 104px; }
.ulog__th--category, .ulog__td--category { min-width: 112px; }
.ulog__th--status, .ulog__td--status { min-width: 84px; }
.ulog__th--message, .ulog__td--message { min-width: 260px; }
.ulog__th--created_at, .ulog__td--created_at { min-width: 104px; white-space: nowrap; }
.ulog__th--user_agent, .ulog__td--user_agent { min-width: 180px; }

.ulog__badge--danger { border-color: transparent; background: var(--st-danger-soft); color: var(--st-danger); }
.ulog__badge--warn { border-color: transparent; background: var(--st-warn-soft); color: var(--st-warn); }
.ulog__badge--inline { margin-inline-start: 6px; }

.ulog__status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 600;
  line-height: 1.5;
  white-space: nowrap;
}
.ulog__status--danger { background: var(--st-danger-soft); color: var(--st-danger); }
.ulog__status--warn { background: var(--st-warn-soft); color: var(--st-warn); }
.ulog__status--neutral { background: var(--st-bg-soft); color: var(--st-ink-2); }
.ulog__status-dot { width: 5px; height: 5px; border-radius: 999px; background: currentColor; }

.ulog__platform { display: inline-flex; align-items: center; gap: 6px; font-size: 0.78rem; color: var(--st-ink-2); }
.ulog__platform-dot { width: 6px; height: 6px; border-radius: 999px; background: var(--st-ink-3); }
.ulog__platform-dot--openai { background: var(--st-ok); }
.ulog__platform-dot--anthropic { background: var(--st-warn); }
.ulog__platform-dot--gemini { background: var(--st-brand); }
.ulog__platform-dot--default { background: var(--st-ink-3); }

.ulog__cat {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 0.72rem;
  line-height: 1.5;
  white-space: nowrap;
}
.ulog__cat--danger { background: var(--st-danger-soft); color: var(--st-danger); }
.ulog__cat--warn { background: var(--st-warn-soft); color: var(--st-warn); }
.ulog__cat--brand { background: var(--st-brand-soft); color: var(--st-brand-text); }
.ulog__cat--muted { background: var(--st-bg-soft); color: var(--st-ink-2); }

.ulog__message { display: flex; align-items: center; gap: 6px; min-width: 0; max-width: 300px; color: var(--st-ink-2); }
.ulog__message-icon { flex: none; color: var(--st-warn); }
.ulog__message-icon--danger { color: var(--st-danger); }
.ulog__message-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }



.ulog__row--clickable { cursor: pointer; }
.ulog__card--clickable { cursor: pointer; }
.ulog__sk { display: block; height: 12px; width: 70%; border-radius: 4px; }
.ulog__td--empty { padding: 34px 14px; text-align: center; }
.logs__pager :deep(.st-pagination) { padding-inline: 14px; }
</style>