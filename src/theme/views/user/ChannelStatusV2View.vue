<template>
  <UserShell>
    <div class="st-shell monitor-v2">
      <div v-if="loadError && !snapshot" class="monitor-v2__error st-card st-card--pad" role="alert">
        <Icon name="exclamationCircle" size="lg" />
        <div class="monitor-v2__error-copy">
          <p class="monitor-v2__error-title">{{ c('status.loadFailed') }}</p>
          <button type="button" class="st-btn st-btn--primary st-btn--sm" :disabled="loading" @click="reload(false)">
            {{ c('action.retry') }}
          </button>
        </div>
      </div>

      <!-- 更新时间、覆盖状态和范围筛选。 -->
      <section class="st-card monitor-v2__toolbar">
        <header class="monitor-v2__head">
          <div class="min-w-0">
            <div class="monitor-v2__status">
              <span v-if="snapshot" class="st-pill st-pill--dot" :class="overallPill">
                {{ t('channelMonitorV2.cards.' + overallState) }}
              </span>
              <span v-if="refreshing" class="monitor-v2__status-active inline-flex items-center gap-1">
                <LoadingSpinner size="sm" />
                {{ t('channelMonitorV2.updating') }}
              </span>
              <span v-else-if="snapshot?.coverage.data_through">
                {{ t('channelMonitorV2.updatedTo', { time: formatTime(snapshot.coverage.data_through) }) }}
              </span>
              <span v-else class="st-muted">{{ loadError ? t('channelMonitorV2.loadFailed') : t('common.loading') }}</span>
              <span
                v-if="snapshot && !snapshot.coverage.coverage_complete && !bootstrapActive"
                class="badge badge-warning"
              >
                {{ t('channelMonitorV2.partialCoverage') }}
              </span>
              <span
                v-if="bootstrapActive"
                class="badge badge-primary inline-flex items-center gap-1"
              >
                <LoadingSpinner size="sm" />
                {{ t('channelMonitorV2.bootstrap.progress', { percent: bootstrapPercent }) }}
              </span>
            </div>
          </div>
          <button
            class="btn btn-secondary btn-icon monitor-v2__refresh flex h-9 w-9 items-center justify-center"
            type="button"
            :title="t('common.refresh')"
            :aria-label="t('common.refresh')"
            :disabled="refreshing"
            @click="reload(false)"
          >
            <Icon name="refresh" size="sm" :class="loading ? 'animate-spin' : ''" />
          </button>
        </header>

        <!-- First-upgrade silent backfill: show until 30d product window is covered -->
        <div
          v-if="bootstrapActive"
          class="monitor-v2__bootstrap"
          role="status"
          aria-live="polite"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="min-w-0 flex-1">
              <p class="monitor-v2__bootstrap-title">
                {{ t('channelMonitorV2.bootstrap.title') }}
              </p>
              <p class="monitor-v2__bootstrap-desc">
                {{ t('channelMonitorV2.bootstrap.description') }}
              </p>
            </div>
            <span class="monitor-v2__bootstrap-pct st-num">
              {{ t('channelMonitorV2.bootstrap.progress', { percent: bootstrapPercent }) }}
            </span>
          </div>
          <div
            class="monitor-v2__bootstrap-track"
            role="progressbar"
            :aria-valuenow="bootstrapPercent"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-label="t('channelMonitorV2.bootstrap.working')"
          >
            <div
              class="monitor-v2__bootstrap-fill transition-[width] duration-500 ease-out"
              :style="{ width: `${bootstrapPercent}%` }"
            />
          </div>
        </div>

        <div class="monitor-toolbar px-4 py-3 sm:px-5">
          <div class="monitor-toolbar__primary">
            <div
              class="tabs inline-flex shrink-0"
              role="group"
              :aria-label="t('channelMonitorV2.timeRange')"
            >
              <button
                v-for="option in ranges"
                :key="option.value"
                type="button"
                class="tab !px-2 !py-1 text-xs sm:!px-2.5"
                :class="filter.range === option.value ? 'tab-active' : ''"
                @click="setRange(option.value)"
              >
                {{ option.label }}
              </button>
            </div>
            <div
              class="tabs inline-flex shrink-0"
              role="group"
              :aria-label="t('channelMonitorV2.trendView.label')"
            >
              <button
                v-for="view in trendViews"
                :key="view"
                type="button"
                class="tab !px-2 !py-1 text-xs"
                :class="{ 'tab-active': trendView === view }"
                :aria-pressed="trendView === view"
                @click="trendView = view"
              >
                {{ t('channelMonitorV2.trendView.' + view) }}
              </button>
            </div>
            <button
              type="button"
              class="st-btn st-btn--quiet st-btn--sm monitor-toolbar__toggle"
              aria-controls="monitor-advanced-filters"
              :aria-expanded="filtersExpanded"
              @click="filtersExpanded = !filtersExpanded"
            >
              <Icon name="filter" size="sm" aria-hidden="true" />
              {{ t('common.filter') }}<span v-if="hasDimensionFilter" class="st-pill st-pill--dot" aria-hidden="true"></span>
            </button>
          </div>
          <div id="monitor-advanced-filters" class="monitor-toolbar__advanced" :class="{ 'is-expanded': filtersExpanded }">
            <FilterMultiSelect
              v-model="filter.platforms"
              compact
              :label="t('channelMonitorV2.filters.platform')"
              :all-label="t('channelMonitorV2.filters.allPlatforms')"
              :options="platformOptions"
            />
            <FilterMultiSelect
              v-model="selectedGroupIds"
              compact
              :label="t('channelMonitorV2.filters.group')"
              :all-label="t('channelMonitorV2.filters.allGroups')"
              :options="groupOptions"
            />
            <FilterMultiSelect
              v-model="filter.models"
              compact
              :label="t('channelMonitorV2.filters.model')"
              :all-label="t('channelMonitorV2.filters.allModels')"
              :options="modelOptions"
            />
            <button
              type="button"
              class="btn btn-ghost btn-sm shrink-0 !px-2 !py-1 text-xs"
              :disabled="!hasDimensionFilter"
              :class="!hasDimensionFilter ? 'opacity-40' : ''"
              @click="clearDimensions"
            >
              {{ t('channelMonitorV2.clearFilters') }}
            </button>
            <Select
              v-if="trendView !== 'line'"
              v-model="matrixGroupBy"
              :options="matrixGroupOptions"
              :placeholder="t('channelMonitorV2.groupBy.label')"
              class="monitor-toolbar-select w-[7.5rem] shrink-0 sm:w-[8.5rem]"
            />
            <div
              v-if="trendView !== 'line'"
              class="tabs inline-flex shrink-0"
              role="group"
              :aria-label="t('channelMonitorV2.healthMode.label')"
            >
              <button
                v-for="option in healthModeOptions"
                :key="option.value"
                type="button"
                class="tab !px-2 !py-1 text-xs"
                :class="healthMode === option.value ? 'tab-active' : ''"
                @click="healthMode = option.value"
              >
                {{ option.label }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Overview KPI: success · TTFT · tokens/s(optional) · cache · (+ RPM when throughput visible) -->
      <section
        v-if="snapshot"
        class="monitor-v2__kpis"
        :aria-label="t('channelMonitorV2.summaryAria')"
      >
        <MetricCell
          :label="t('channelMonitorV2.metrics.successRate')"
          :value="formatPercent(1 - snapshot.metrics.error_rate)"
          :detail="t('channelMonitorV2.metrics.errorRateValue', { value: formatPercent(snapshot.metrics.error_rate) })"
          :state="snapshot.health.error_rate"
        />
        <MetricCell
          :label="t('channelMonitorV2.metrics.ttftP50')"
          :value="formatMs(snapshot.metrics.ttft.p50_ms)"
          :detail="latencyKpiSecondary(snapshot.metrics.ttft)"
          :title="latencyDetail(snapshot.metrics.ttft)"
          :state="ttftCellState(snapshot.health.ttft, snapshot.metrics.ttft)"
        />
        <MetricCell
          v-if="showThroughput"
          :label="t('channelMonitorV2.metrics.tps')"
          :value="formatTps(snapshot.metrics.tpm)"
          :detail="t('channelMonitorV2.metrics.tpsDetail')"
          :title="exactTps(snapshot.metrics.tpm)"
        />
        <MetricCell
          :label="t('channelMonitorV2.metrics.cacheRate')"
          :value="formatPercent(snapshot.metrics.cache_rate)"
          :detail="t('channelMonitorV2.metrics.cacheDetail')"
          :state="snapshot.health.cache || snapshot.health.overall"
        />
        <MetricCell
          v-if="showThroughput"
          :label="t('channelMonitorV2.metrics.rpm')"
          :value="formatRate(snapshot.metrics.rpm)"
          :detail="t('channelMonitorV2.metrics.rpmDetail')"
          :title="exactRate(snapshot.metrics.rpm)"
        />
      </section>
      <section
        v-else-if="loading"
        class="monitor-v2__kpis"
        aria-hidden="true"
      >
        <div
          v-for="i in (showThroughput ? 5 : 3)"
          :key="i"
          class="monitor-v2__kpi-skeleton h-24 animate-pulse rounded-2xl"
        />
      </section>

      <div v-if="loading || snapshot || matrix">
        <MonitorStatusList
          v-if="trendView === 'list' && matrix"
          :rows="matrixRows"
          :coverage="matrix.coverage"
          :health-mode="healthMode"
          :show-throughput="showThroughput"
        />
        <MonitorStatusCards
          v-else-if="trendView === 'cards' && matrix"
          :rows="matrixRows"
          :coverage="matrix.coverage"
          :health-mode="healthMode"
          :show-throughput="showThroughput"
        />
        <MonitorTrendChart
          v-else-if="trendView === 'line'"
          :trend="snapshot?.trend || []"
          :coverage="snapshot?.coverage || null"
          :loading="loading && !snapshot"
        />
        <RelayPulseMatrix
          v-else-if="matrix"
          :rows="matrixRows"
          :coverage="matrix.coverage"
          :health-mode="healthMode"
          :show-throughput="showThroughput"
        />
        <div
          v-else-if="loading"
          class="st-card monitor-v2__chart-skeleton flex min-h-[320px] items-center justify-center !rounded-3xl !border-0 text-sm shadow-sm ring-1 ring-gray-900/5"
        >
          <span class="st-muted animate-pulse">{{ t('common.loading') }}</span>
        </div>
      </div>

      <section ref="detailPanel" :style="detailPanelHeight ? { minHeight: detailPanelHeight + 'px' } : undefined">
        <div class="card monitor-v2__panel flex min-h-0 flex-col overflow-hidden !rounded-3xl !border-0 shadow-sm ring-1 ring-gray-900/5">
          <div class="monitor-v2__panel-head border-b px-5 pt-4 sm:px-6">
            <nav class="tabs w-full max-w-md sm:w-auto" role="tablist" :aria-label="t('channelMonitorV2.tabs.aria')" @keydown="onDetailTabKeydown">
              <button
                v-for="item in tabs"
                :key="item.value"
                type="button"
                role="tab"
                class="tab flex-1 sm:flex-none"
                :id="'monitor-detail-tab-' + item.value"
                aria-controls="monitor-detail-content"
                :aria-selected="activeTab === item.value"
                :tabindex="activeTab === item.value ? 0 : -1"
                :class="activeTab === item.value ? 'tab-active' : ''"
                @click="selectDetailTab(item.value)"
              >
                {{ item.label }}
              </button>
            </nav>
          </div>
          <div
            id="monitor-detail-content"
            class="min-w-0 p-4 sm:p-5"
            role="tabpanel"
            :aria-labelledby="'monitor-detail-tab-' + activeTab"
            :aria-busy="tabLoading"
            tabindex="0"
          >
            <div v-if="activeTab === 'models' && modelRows.length" class="table-container border-0">
              <table class="table monitor-table min-w-[720px]">
                <thead>
                  <tr>
                    <th>{{ t('channelMonitorV2.table.platformModel') }}</th>
                    <th>{{ t('channelMonitorV2.metrics.successRate') }}</th>
                    <th>{{ t('channelMonitorV2.metrics.ttftP50') }}</th>
                    <th v-if="showThroughput">{{ t('channelMonitorV2.metrics.tps') }}</th>
                    <th>{{ t('channelMonitorV2.metrics.cacheRate') }}</th>
                    <th v-if="showThroughput">{{ t('channelMonitorV2.metrics.rpm') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="row in modelRows"
                    :key="`${row.platform}:${row.model}`"
                    class="cursor-pointer"
                    @click="drillModel(row)"
                  >
                    <td>
                      <div class="flex items-center gap-2">
                        <span :class="statusDot(row.health)" aria-hidden="true"></span>
                        <div>
                          <span class="monitor-v2__cell-sub block text-xs">{{ row.platform }}</span>
                          <strong class="monitor-v2__cell-name font-semibold">
                            {{ row.model === '__other__' ? t('channelMonitorV2.otherModels') : row.model }}
                          </strong>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span class="block">{{ formatPercent(1 - row.metrics.error_rate) }}</span>
                      <small class="monitor-v2__cell-sub text-xs">{{ t('channelMonitorV2.metrics.errorRateValue', { value: formatPercent(row.metrics.error_rate) }) }}</small>
                    </td>
                    <td>
                      <span class="block">{{ formatMs(row.metrics.ttft.p50_ms) }}</span>
                      <small class="monitor-v2__cell-sub text-xs">{{ latencyDetail(row.metrics.ttft) }}</small>
                    </td>
                    <td v-if="showThroughput" :title="exactTps(row.metrics.tpm)">{{ formatTps(row.metrics.tpm) }}</td>
                    <td>{{ formatPercent(row.metrics.cache_rate) }}</td>
                    <td v-if="showThroughput">{{ formatRate(row.metrics.rpm) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-else-if="activeTab === 'errors' && errorRows.length" class="space-y-3">
              <div
                v-for="row in errorRows"
                :key="row.category"
                class="monitor-v2__error-row rounded-2xl p-4 text-sm"
                :class="row.ignored ? 'opacity-60' : ''"
              >
                <button
                  type="button"
                  class="grid w-full grid-cols-[minmax(100px,200px)_1fr_auto_auto] items-center gap-3 text-left"
                  @click="toggleError(row.category)"
                >
                  <span class="monitor-v2__error-label flex min-w-0 items-center gap-1.5 truncate">
                    <span class="truncate">{{ errorLabel(row.category) }}</span>
                    <span v-if="row.ignored" class="badge badge-gray shrink-0 !px-1.5 !py-0 text-[10px]">{{ t('channelMonitorV2.ignored') }}</span>
                  </span>
                  <span class="monitor-v2__bar">
                    <i
                      class="monitor-v2__bar-fill"
                      :class="row.ignored ? 'monitor-v2__bar-fill--muted' : ''"
                      :style="{ width: `${Math.max(2, row.rate * 100)}%` }"
                    ></i>
                  </span>
                  <small class="monitor-v2__cell-sub w-14 text-right text-xs tabular-nums">{{ formatPercent(row.rate) }}</small>
                  <Icon name="chevronDown" size="sm" :class="['monitor-v2__chevron transition-transform', expandedErrors.has(row.category) ? 'rotate-180' : '']" />
                </button>
                <div v-if="expandedErrors.has(row.category)" class="monitor-v2__error-detail mt-3 space-y-2 border-t pt-3">
                  <p class="monitor-v2__cell-sub text-xs">{{ t('channelMonitorV2.errorDetail.empty') }}</p>
                </div>
              </div>
            </div>

            <div v-else-if="activeTab === 'users' && userRows.length" class="table-container border-0">
              <table class="table monitor-table min-w-[640px]">
                <thead>
                  <tr>
                    <th class="w-16">{{ t('channelMonitorV2.table.rank') }}</th>
                    <th>{{ t('channelMonitorV2.table.user') }}</th>
                    <th>{{ t('channelMonitorV2.metrics.successRate') }}</th>
                    <th>{{ t('channelMonitorV2.metrics.ttftP50') }}</th>
                    <th v-if="showThroughput">{{ t('channelMonitorV2.metrics.tps') }}</th>
                    <th>{{ t('channelMonitorV2.metrics.cacheRate') }}</th>
                    <th v-if="showThroughput">{{ t('channelMonitorV2.metrics.rpm') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="row in userRows"
                    :key="row.user_id || row.display_label"
                    :class="row.is_self ? 'monitor-v2__row--self' : ''"
                  >
                    <td><MonitorRankBadge :rank="row.rank" /></td>
                    <td>
                      <strong
                        class="font-semibold"
                        :class="row.is_self ? 'monitor-v2__row-name--self' : 'monitor-v2__cell-name'"
                      >
                        {{ row.display_label }}
                        <span
                          v-if="row.is_self"
                          class="badge badge-primary ml-2 !px-1.5 !py-0 text-[10px]"
                        >{{ t('channelMonitorV2.currentUser') }}</span>
                      </strong>
                    </td>
                    <td>
                      <span class="block">{{ formatPercent(1 - row.metrics.error_rate) }}</span>
                      <small class="monitor-v2__cell-sub text-xs">{{ t('channelMonitorV2.metrics.errorRateValue', { value: formatPercent(row.metrics.error_rate) }) }}</small>
                    </td>
                    <td>
                      <span class="block">{{ formatMs(row.metrics.ttft.p50_ms) }}</span>
                      <small class="monitor-v2__cell-sub text-xs">{{ latencyDetail(row.metrics.ttft) }}</small>
                    </td>
                    <td v-if="showThroughput" :title="exactTps(row.metrics.tpm)">{{ formatTps(row.metrics.tpm) }}</td>
                    <td>{{ formatPercent(row.metrics.cache_rate) }}</td>
                    <td v-if="showThroughput">{{ formatRate(row.metrics.rpm) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-if="tabError" class="empty-state py-10" role="alert">
              <p class="empty-state-title text-base">{{ t('channelMonitorV2.detailLoadFailed') }}</p>
              <button type="button" class="st-btn st-btn--quiet st-btn--sm" @click="loadTab()">{{ c('action.retry') }}</button>
            </div>
            <div v-else-if="tabLoading && activeRowsEmpty" class="monitor-v2__tab-state empty-state py-10 text-sm" role="status">{{ t('common.loading') }}</div>
            <div v-else-if="activeRowsEmpty" class="empty-state py-10">
              <p class="empty-state-title text-base">
                {{
                  bootstrapActive
                    ? t('channelMonitorV2.bootstrap.title')
                    : t('channelMonitorV2.empty.title')
                }}
              </p>
              <p class="empty-state-description">
                {{
                  bootstrapActive
                    ? t('channelMonitorV2.bootstrap.description')
                    : t('channelMonitorV2.empty.description')
                }}
              </p>
              <button
                v-if="!bootstrapActive"
                type="button"
                class="st-btn st-btn--quiet st-btn--sm"
                @click="loadTab()"
              >
                {{ c('action.retry') }}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  </UserShell>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMiscCopy } from '@/composables/copy/misc'
import { useRoute, useRouter } from 'vue-router'
import UserShell from '@/theme/components/shell/UserShell.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import LoadingSpinner from '@/theme/components/common/LoadingSpinner.vue'
import Select from '@/theme/components/common/Select.vue'
import FilterMultiSelect from '@/theme/components/monitor/FilterMultiSelect.vue'
import MetricCell from '@/theme/components/monitor/MetricCell.vue'
import MonitorRankBadge from '@/theme/components/monitor/MonitorRankBadge.vue'
import MonitorTrendChart from '@/theme/components/monitor/MonitorTrendChart.vue'
import MonitorStatusCards from '@/theme/components/monitor/MonitorStatusCards.vue'
import MonitorStatusList from '@/theme/components/monitor/MonitorStatusList.vue'
import RelayPulseMatrix from '@/theme/components/monitor/RelayPulseMatrix.vue'
import { useAppStore } from '@/stores/app'
import { extractApiErrorMessage } from '@/utils/apiError'
import { isChannelMonitorThroughputHidden, isChannelMonitorUserRankingHidden } from '@/utils/featureFlags'
import * as api from '@/api/channelMonitorV2'
import type {
  HealthState,
  MonitorDimensions,
  MonitorErrorRow,
  MonitorFilter,
  MonitorHealth,
  MonitorMatrixGroupBy,
  MonitorMatrixResponse,
  MonitorModelRow,
  MonitorRange,
  MonitorSnapshot,
  MonitorUserRow,
} from '@/api/channelMonitorV2'
import {
  formatLatencyKpiSecondary,
  formatLatencyPrivacy,
  formatMonitorMs,
  formatMonitorPercent,
  formatMonitorThroughput,
  formatMonitorTokensPerSecond,
  tokensPerSecondFromTpm,
  healthScoreClass,
  monitorErrorCategoryLabel,
  ttftDisplayState,
} from '@/theme/components/monitor/monitorFormat'

type Tab = 'models' | 'errors' | 'users'
type HealthMode = 'overall' | 'success' | 'ttft' | 'cache'
const trendViews = ['cards', 'list', 'pulse', 'line'] as const
type TrendView = typeof trendViews[number]

const route = useRoute()
const router = useRouter()
const appStore = useAppStore()
const { t, te, locale } = useI18n()
const { c } = useMiscCopy()
const showThroughput = computed(() => !isChannelMonitorThroughputHidden())
const showUserRanking = computed(() => !isChannelMonitorUserRankingHidden())

const ranges = computed(() => [
  { value: '90m' as MonitorRange, label: t('channelMonitorV2.ranges.90m') },
  { value: '24h' as MonitorRange, label: t('channelMonitorV2.ranges.24h') },
  { value: '7d' as MonitorRange, label: t('channelMonitorV2.ranges.7d') },
  { value: '30d' as MonitorRange, label: t('channelMonitorV2.ranges.30d') },
])
const tabs = computed(() => {
  const items: Array<{ value: Tab; label: string }> = [
    { value: 'models', label: t('channelMonitorV2.tabs.models') },
    { value: 'errors', label: t('channelMonitorV2.tabs.errors') },
  ]
  if (showUserRanking.value) {
    items.push({ value: 'users', label: t('channelMonitorV2.tabs.users') })
  }
  return items
})
const matrixGroupOptions = computed(() => [
  { value: 'platform' as MonitorMatrixGroupBy, label: t('channelMonitorV2.groupBy.platform') },
  { value: 'platform_group' as MonitorMatrixGroupBy, label: t('channelMonitorV2.groupBy.platformGroup') },
  { value: 'platform_model' as MonitorMatrixGroupBy, label: t('channelMonitorV2.groupBy.platformModel') },
  { value: 'platform_group_model' as MonitorMatrixGroupBy, label: t('channelMonitorV2.groupBy.platformGroupModel') },
])
const healthModeOptions = computed(() => [
  { value: 'overall' as HealthMode, label: t('channelMonitorV2.healthMode.overall') },
  { value: 'success' as HealthMode, label: t('channelMonitorV2.healthMode.success') },
  { value: 'ttft' as HealthMode, label: t('channelMonitorV2.healthMode.ttft') },
  { value: 'cache' as HealthMode, label: t('channelMonitorV2.healthMode.cache') },
])

const filter = ref<MonitorFilter>({
  range: parseRange(route.query.range),
  platforms: csv(route.query.platform),
  groupIds: csv(route.query.group).map(Number).filter(Boolean),
  models: csv(route.query.model),
})
const activeTab = ref<Tab>(parseTab(route.query.tab, showUserRanking.value))
const matrixGroupBy = ref<MonitorMatrixGroupBy>(parseMatrixGroupBy(route.query.group_by))
const healthMode = ref<HealthMode>(parseHealthMode(route.query.health_mode))
const trendView = ref<TrendView>(parseTrendView(route.query.trend_view))
const dimensions = ref<MonitorDimensions>({ platforms: [], groups: [], models: [] })
const snapshot = ref<MonitorSnapshot | null>(null)
const overallState = computed(() => snapshot.value?.health.overall ?? 'unknown')
const overallPill = computed(() => ({ healthy: 'st-pill--ok', warning: 'st-pill--warn', critical: 'st-pill--danger', unknown: '' })[overallState.value])
const matrix = ref<MonitorMatrixResponse | null>(null)
const modelRows = ref<MonitorModelRow[]>([])
const errorRows = ref<MonitorErrorRow[]>([])
const userRows = ref<MonitorUserRow[]>([])
const loading = ref(false)
const tabLoading = ref(true)
const tabError = ref(false)
const detailPanel = ref<HTMLElement | null>(null)
const detailPanelHeight = ref(0)
const refreshing = ref(false)
const loadError = ref(false)
const expandedErrors = ref(new Set<string>())
let controller: AbortController | null = null
let tabController: AbortController | null = null
let sequence = 0
let autoRefreshTimer: number | null = null

const filtersExpanded = ref(false)
const hasDimensionFilter = computed(
  () => filter.value.platforms.length + filter.value.groupIds.length + filter.value.models.length > 0
)
// Full platform catalog (never pruned). Groups/models cascade by selected platforms
// so choosing a platform narrows the other pickers without collapsing platforms.
const platformOptions = computed(() =>
  (dimensions.value.platforms || []).map((item) => ({
    value: item.value,
    label: item.label,
  }))
)
const selectedPlatforms = computed(() => new Set(filter.value.platforms))
const groupOptions = computed(() =>
  (dimensions.value.groups || [])
    .filter(
      (item) =>
        selectedPlatforms.value.size === 0 ||
        !item.platform ||
        selectedPlatforms.value.has(item.platform),
    )
    .map((item) => ({
      value: String(item.id),
      label: item.platform ? `${item.platform} / ${item.name || `#${item.id}`}` : item.name || `#${item.id}`,
    }))
)
const modelOptions = computed(() =>
  (dimensions.value.models || [])
    .filter(
      (item) =>
        selectedPlatforms.value.size === 0 ||
        !item.platform ||
        selectedPlatforms.value.has(item.platform),
    )
    .map((item) => ({
      value: item.value,
      label:
        item.platform && !item.label.includes(item.platform)
          ? `${item.platform} / ${item.label}`
          : item.label,
    }))
)
const selectedGroupIds = computed({
  get: () => filter.value.groupIds.map(String),
  set: (value: string[]) => {
    filter.value.groupIds = value.map(Number).filter((id) => Number.isInteger(id) && id > 0)
  },
})
// Soft-prune group/model selections that fall outside the platform cascade.
// Do NOT wipe when options are temporarily empty (loading); only drop invalid ids.
watch(
  [groupOptions, modelOptions],
  () => {
    if (groupOptions.value.length > 0) {
      const allowed = new Set(groupOptions.value.map((item) => item.value))
      const next = filter.value.groupIds.filter((id) => allowed.has(String(id)))
      if (next.length !== filter.value.groupIds.length) {
        filter.value.groupIds = next
      }
    }
    if (modelOptions.value.length > 0) {
      const allowed = new Set(modelOptions.value.map((item) => item.value))
      const next = filter.value.models.filter((model) => allowed.has(model))
      if (next.length !== filter.value.models.length) {
        filter.value.models = next
      }
    }
  },
  { flush: 'post' },
)
const activeRowsEmpty = computed(() =>
  activeTab.value === 'models'
    ? modelRows.value.length === 0
    : activeTab.value === 'errors'
      ? errorRows.value.length === 0
      : userRows.value.length === 0
)
/** First-upgrade backfill toward 90m/24h/7d/30d; banner hides when backend omits bootstrap. */
const bootstrapActive = computed(() => Boolean(snapshot.value?.coverage?.bootstrap?.active))
const bootstrapPercent = computed(() => {
  const raw = snapshot.value?.coverage?.bootstrap?.progress_percent
  if (typeof raw !== 'number' || Number.isNaN(raw)) return 0
  return Math.min(100, Math.max(0, Math.round(raw)))
})
const matrixRows = computed(() => {
  const items = matrix.value?.items || []
  // platform_group views should only show real groups, never bare platform placeholders.
  if (matrixGroupBy.value === 'platform_group' || matrixGroupBy.value === 'platform_group_model') {
    return items.filter((row) => row.group_id != null && Number(row.group_id) > 0)
  }
  return items
})

function csv(value: unknown) {
  return typeof value === 'string' ? value.split(',').filter(Boolean) : []
}
function parseRange(value: unknown): MonitorRange {
  return ['90m', '24h', '7d', '30d'].includes(String(value)) ? (value as MonitorRange) : '90m'
}
function parseMatrixGroupBy(value: unknown): MonitorMatrixGroupBy {
  const allowed: MonitorMatrixGroupBy[] = [
    'platform',
    'platform_group',
    'platform_model',
    'platform_group_model',
  ]
  return allowed.includes(value as MonitorMatrixGroupBy)
    ? (value as MonitorMatrixGroupBy)
    : 'platform_group'
}
function parseTab(value: unknown, allowUsers: boolean): Tab {
  const allowed: Tab[] = allowUsers ? ['models', 'errors', 'users'] : ['models', 'errors']
  return allowed.includes(value as Tab) ? (value as Tab) : 'models'
}
function parseHealthMode(value: unknown): HealthMode {
  const allowed: HealthMode[] = ['overall', 'success', 'ttft', 'cache']
  return allowed.includes(value as HealthMode) ? (value as HealthMode) : 'overall'
}
function parseTrendView(value: unknown): TrendView {
  return value === 'line' || value === 'pulse' || value === 'list' ? value : 'cards'
}
function syncQuery() {
  void router.replace({
    hash: route.hash,
    query: {
      ...route.query,
      range: filter.value.range,
      platform: filter.value.platforms.join(',') || undefined,
      group: filter.value.groupIds.join(',') || undefined,
      model: filter.value.models.join(',') || undefined,
      group_by: matrixGroupBy.value,
      health_mode: healthMode.value,
      trend_view: trendView.value === 'cards' ? undefined : trendView.value,
      tab: activeTab.value,
    },
  })
}
/** Dimensions catalog: range only — never re-filtered by platform/group/model selection. */
async function loadDimensions(signal?: AbortSignal, id = sequence) {
  const rangeOnly: MonitorFilter = {
    range: filter.value.range,
    platforms: [],
    groupIds: [],
    models: [],
  }
  const next = await api.getDimensions(rangeOnly, false, signal)
  if (id !== sequence) return
  dimensions.value = next
}

async function loadMetrics(signal?: AbortSignal, id = sequence) {
  const [nextSnapshot, nextMatrix] = await Promise.all([
    api.getSnapshot(filter.value, false, signal),
    api.getMatrix(filter.value, matrixGroupBy.value, false, signal),
  ])
  if (id !== sequence) return
  snapshot.value = nextSnapshot
  matrix.value = nextMatrix
  scheduleAutoRefresh()
}

async function reload(silent = true) {
  controller?.abort()
  const request = new AbortController()
  controller = request
  const id = ++sequence
  refreshing.value = true
  if (!silent) loading.value = true
  try {
    // Catalog + metrics in parallel; catalog ignores dimension filters so options never shrink.
    await Promise.all([
      loadDimensions(request.signal, id),
      loadMetrics(request.signal, id),
      loadTab(),
    ])
    loadError.value = false
  } catch (error) {
    if ((error as { name?: string }).name !== 'CanceledError') {
      loadError.value = true
      appStore.showError(extractApiErrorMessage(error, t('channelMonitorV2.loadFailed')))
    }
  } finally {
    if (id === sequence) {
      loading.value = false
      refreshing.value = false
    }
  }
}

/** When only range changes, still refresh dimensions; dimension filters only re-load metrics. */
async function reloadMetricsOnly(silent = true) {
  controller?.abort()
  const request = new AbortController()
  controller = request
  const id = ++sequence
  refreshing.value = true
  if (!silent) loading.value = true
  try {
    await Promise.all([loadMetrics(request.signal, id), loadTab()])
  } catch (error) {
    if ((error as { name?: string }).name !== 'CanceledError') {
      appStore.showError(extractApiErrorMessage(error, t('channelMonitorV2.loadFailed')))
    }
  } finally {
    if (id === sequence) {
      loading.value = false
      refreshing.value = false
    }
  }
}
async function loadTab() {
  tabController?.abort()
  const request = new AbortController()
  tabController = request
  const { signal } = request
  const tab = activeTab.value
  const selectedFilter = filter.value
  tabLoading.value = true
  tabError.value = false
  try {
    if (tab === 'models') {
      const result = await api.getModels(selectedFilter, false, signal)
      if (!signal.aborted) modelRows.value = result.items ?? []
    } else if (tab === 'errors') {
      const result = await api.getErrors(selectedFilter, false, signal)
      if (!signal.aborted) errorRows.value = result.items ?? []
    } else if (showUserRanking.value) {
      const result = await api.getUsers(selectedFilter, false, signal)
      if (!signal.aborted) userRows.value = result.items ?? []
    }
  } catch {
    if (!signal.aborted) tabError.value = true
  } finally {
    if (tabController === request) {
      tabController = null
      tabLoading.value = false
    }
  }
}

function selectDetailTab(tab: Tab) {
  if (activeTab.value === tab) return
  const page = document.scrollingElement
  const bounds = detailPanel.value?.getBoundingClientRect()
  // Keep the current viewport reachable when the next tab has fewer rows.
  if (page && bounds && page.scrollTop > 0) {
    const spaceBelowPanel = page.scrollHeight - page.scrollTop - bounds.bottom
    detailPanelHeight.value = Math.max(0, Math.ceil(page.clientHeight - bounds.top - spaceBelowPanel))
  } else {
    detailPanelHeight.value = 0
  }
  activeTab.value = tab
}

function onDetailTabKeydown(event: KeyboardEvent) {
  const items = tabs.value
  const index = items.findIndex(item => item.value === activeTab.value)
  let nextIndex: number
  switch (event.key) {
    case 'ArrowRight': nextIndex = (index + 1) % items.length; break
    case 'ArrowLeft': nextIndex = (index + items.length - 1) % items.length; break
    case 'Home': nextIndex = 0; break
    case 'End': nextIndex = items.length - 1; break
    default: return
  }
  event.preventDefault()
  const next = items[nextIndex].value
  selectDetailTab(next)
  document.getElementById('monitor-detail-tab-' + next)?.focus({ preventScroll: true })
}
function setRange(value: MonitorRange) {
  filter.value.range = value
}
function clearDimensions() {
  // Replace arrays so deep watch always fires and metrics reload full window.
  filter.value = {
    ...filter.value,
    platforms: [],
    groupIds: [],
    models: [],
  }
}
function scheduleAutoRefresh() {
  if (autoRefreshTimer) {
    window.clearInterval(autoRefreshTimer)
    autoRefreshTimer = null
  }
  // Poll faster while first-upgrade bootstrap is filling 90m→30d so the progress bar moves.
  const seconds = bootstrapActive.value
    ? 10
    : snapshot.value?.config?.refresh_interval_seconds || 300
  autoRefreshTimer = window.setInterval(() => {
    if (!loading.value && !refreshing.value) {
      void reload(true)
    }
  }, Math.max(bootstrapActive.value ? 10 : 60, seconds) * 1000)
}
function drillModel(row: MonitorModelRow) {
  filter.value.platforms = [row.platform]
  filter.value.models = [row.model]
}
function formatRate(value: number) {
  return formatMonitorThroughput(value)
}
function exactRate(value: number) {
  return Intl.NumberFormat(locale.value || undefined, { maximumFractionDigits: 2 }).format(value || 0)
}
function formatTps(tpm: number | null | undefined) {
  return formatMonitorTokensPerSecond(tpm)
}
function exactTps(tpm: number | null | undefined) {
  return Intl.NumberFormat(locale.value || undefined, { maximumFractionDigits: 3 }).format(
    tokensPerSecondFromTpm(tpm),
  )
}
function formatPercent(value: number) {
  return formatMonitorPercent(value)
}
function formatMs(value: number | null) {
  return formatMonitorMs(value)
}
function ttftCellState(state: HealthState | undefined, metric: { p50_ms: number | null; sample_count?: number }) {
  return ttftDisplayState(state, metric)
}
function latencyDetail(metric: {
  p50_ms: number | null
  p90_ms?: number | null
  p95_ms: number | null
  avg_ms?: number | null
}) {
  return formatLatencyPrivacy(metric.p50_ms, metric.p90_ms, metric.avg_ms, metric.p95_ms)
}
/** KPI secondary: AVG · P90 under the P50 primary value. */
function latencyKpiSecondary(metric: {
  p90_ms?: number | null
  p95_ms: number | null
  avg_ms?: number | null
}) {
  return formatLatencyKpiSecondary(metric.avg_ms, metric.p90_ms, metric.p95_ms)
}
function formatTime(value: string) {
  return new Intl.DateTimeFormat(locale.value || undefined, {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}
function statusDot(health?: MonitorHealth | HealthState) {
  if (!health || typeof health === 'string') {
    return `status-dot health-${health || 'unknown'}`
  }
  // Prefer multi-band score when available; otherwise fall back to the coarse
  // overall state for mixed-version/older payloads.
  const klass =
    health.score != null
      ? healthScoreClass(health, 'overall', 0)
      : `health-${health.overall || 'unknown'}`
  return `status-dot ${klass}`
}
function errorLabel(value: string) {
  const key = `channelMonitorV2.errorCategories.${value}`
  return te(key) ? t(key) : monitorErrorCategoryLabel(value)
}
function toggleError(category: string) {
  const next = new Set(expandedErrors.value)
  if (next.has(category)) next.delete(category)
  else next.add(category)
  expandedErrors.value = next
}

let lastRange: MonitorRange = filter.value.range
watch(
  filter,
  () => {
    syncQuery()
    modelRows.value = []
    errorRows.value = []
    userRows.value = []
    const rangeChanged = filter.value.range !== lastRange
    lastRange = filter.value.range
    if (rangeChanged) void reload(true)
    else void reloadMetricsOnly(true)
  },
  { deep: true }
)
watch(matrixGroupBy, () => {
  syncQuery()
  void reloadMetricsOnly(true)
})
watch(healthMode, syncQuery)
watch(trendView, syncQuery)
watch(activeTab, () => {
  syncQuery()
  void loadTab()
})
watch(showUserRanking, (allowed) => {
  if (!allowed && activeTab.value === 'users') {
    activeTab.value = 'models'
  }
})
onMounted(() => void reload(false))
onBeforeUnmount(() => {
  controller?.abort()
  tabController?.abort()
  if (autoRefreshTimer) window.clearInterval(autoRefreshTimer)
})
</script>

<style scoped>
.status-dot {
  display: inline-block;
  height: 0.5rem;
  width: 0.5rem;
  flex: none;
  border-radius: 9999px;
}
/* Multi-stop green → yellow → red score bands (all derived from status tokens) */
.health-score10 { background: var(--st-ok); }
.health-score9  { background: color-mix(in srgb, var(--st-ok) 92%, var(--st-warn)); }
.health-score8  { background: color-mix(in srgb, var(--st-ok) 82%, var(--st-warn)); }
.health-score7  { background: color-mix(in srgb, var(--st-ok) 64%, var(--st-warn)); }
.health-score6  { background: color-mix(in srgb, var(--st-warn) 82%, var(--st-ok)); }
.health-score5  { background: var(--st-warn); }
.health-score4  { background: color-mix(in srgb, var(--st-warn) 74%, var(--st-danger)); }
.health-score3  { background: color-mix(in srgb, var(--st-danger) 70%, var(--st-warn)); }
.health-score2  { background: color-mix(in srgb, var(--st-danger) 86%, var(--st-warn)); }
.health-score1  { background: var(--st-danger); }
.health-score0  { background: color-mix(in srgb, var(--st-danger) 82%, var(--st-ink)); }
.health-healthy  { background: var(--st-ok); }
.health-warning  { background: var(--st-warn); }
.health-critical { background: var(--st-danger); }
.health-unknown  { background: var(--st-ink-3); }
.matrix-select {
  min-width: 10rem;
}
details > summary::-webkit-details-marker {
  display: none;
}
</style>


<style scoped>
.monitor-v2 {
  padding-block: clamp(20px, 3vw, 40px) clamp(48px, 7vw, 88px);
  display: flex;
  flex-direction: column;
  gap: var(--st-console-gap, 16px);
}
.monitor-v2__error {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  border-color: var(--st-danger-soft);
  background: var(--st-danger-soft);
  color: var(--st-danger);
}
.monitor-v2__error-copy { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.monitor-v2__error-title { margin: 0; font-size: 0.92rem; line-height: 1.6; color: var(--st-ink); }

.monitor-v2__toolbar {
  padding: 0;
  background: var(--st-bg);
}
.monitor-v2__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px clamp(14px, 2vw, 20px);
  border-bottom: 1px solid var(--st-line);
}
.monitor-v2__head > button { flex-shrink: 0; min-width: 40px; min-height: 40px; }
.monitor-v2__status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 0.78rem;
  color: var(--st-ink-3);
}
.monitor-toolbar, .monitor-toolbar__primary, .monitor-toolbar__advanced { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.monitor-toolbar__toggle { display: none; }
.monitor-v2__refresh > svg { width: 16px; height: 16px; }
/* —— 旧 Tailwind 色 → 设计令牌：状态点 / 引导条 / 表格与错误面板 —— */
.monitor-v2__status-active { color: var(--st-brand-text); }
.monitor-v2__refresh {
  background: var(--st-bg-soft) !important;
  border-color: var(--st-line) !important;
  color: var(--st-ink-2) !important;
  border-radius: var(--st-r-sm) !important;
}
.monitor-v2__refresh:hover { border-color: var(--st-line-2) !important; color: var(--st-ink) !important; }

.monitor-v2__bootstrap {
  padding: 12px clamp(16px, 2vw, 24px);
  border-bottom: 1px solid var(--st-brand-line);
  background: var(--st-brand-soft);
}
.monitor-v2__bootstrap-title { margin: 0; font-size: 0.84rem; font-weight: 600; color: var(--st-ink); }
.monitor-v2__bootstrap-desc { margin: 2px 0 0; font-size: 0.76rem; line-height: 1.6; color: var(--st-ink-2); }
.monitor-v2__bootstrap-pct { flex: none; font-size: 0.76rem; font-weight: 600; color: var(--st-brand-text); }
.monitor-v2__bootstrap-track {
  margin-top: 10px;
  height: 6px;
  overflow: hidden;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--st-brand) 18%, transparent);
}
.monitor-v2__bootstrap-fill { height: 100%; border-radius: 9999px; background: var(--st-chart-1); }

.monitor-v2__kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 145px), 1fr)); gap: var(--st-console-gap, 16px); }
.monitor-v2__kpi-skeleton { background: var(--st-bg-soft); }
.monitor-v2__chart-skeleton { min-height: 320px; background: var(--st-bg); color: var(--st-ink-3); }
.monitor-v2__panel { background: var(--st-bg) !important; border: 1px solid var(--st-line); }
.monitor-v2__panel-head { border-color: var(--st-line); }
.monitor-v2__cell-name { color: var(--st-ink); }
.monitor-v2__cell-sub { color: var(--st-ink-3); }
.monitor-v2__row--self { background: var(--st-brand-soft); box-shadow: inset 0 0 0 1px var(--st-brand-line); }
.monitor-v2__row-name--self { color: var(--st-brand-text); }
.monitor-v2__error-row { background: var(--st-bg-soft); }
.monitor-v2__error-label { color: var(--st-ink); }
.monitor-v2__bar { display: block; height: 8px; overflow: hidden; border-radius: 9999px; background: var(--st-bg-sink); }
.monitor-v2__bar-fill { display: block; height: 100%; border-radius: 9999px; background: var(--st-danger); }
.monitor-v2__bar-fill--muted { background: var(--st-ink-3); }
.monitor-v2__chevron { color: var(--st-ink-3); }
.monitor-v2__error-detail { border-color: var(--st-line); }
.monitor-v2__tab-state { color: var(--st-ink-3); }
.monitor-v2 :deep(.tabs) { border-radius: var(--st-r-md); }
.monitor-v2 :deep(.tab) { color: var(--st-ink-2); }
.monitor-v2 :deep(.tab-active) {
  background: var(--st-bg-sink) !important;
  color: var(--st-ink) !important;
  box-shadow: inset 0 0 0 1px var(--st-line);
}
.monitor-v2__panel :deep(.monitor-table thead th) {
  background: var(--st-bg-soft) !important;
  color: var(--st-ink-3) !important;
  border-bottom-color: var(--st-line) !important;
}
.monitor-v2__panel :deep(.monitor-table tbody td) {
  color: var(--st-ink-2) !important;
  border-bottom-color: var(--st-line) !important;
}
.monitor-v2__panel :deep(.monitor-table tbody tr:hover) { background: var(--st-bg-soft) !important; }

@media (max-width: 720px) {
  .monitor-v2 { padding-block: 16px clamp(40px, 7vw, 64px); }
  .monitor-toolbar, .monitor-toolbar__primary, .monitor-toolbar__advanced { width: 100%; }
  .monitor-toolbar__toggle { display: inline-flex; min-height: 34px; }
  .monitor-toolbar__advanced:not(.is-expanded) { display: none; }
  .monitor-v2__kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .monitor-v2__kpis :deep(.monitor-metric) { min-height: 0 !important; padding: 9px !important; gap: 4px; border-radius: var(--st-r-md) !important; }
  .monitor-v2__kpis :deep(.monitor-metric__value) { font-size: 1rem; }
  .monitor-v2__kpis :deep(.monitor-metric__detail) { display: none; }
  .monitor-v2__kpi-skeleton { height: 58px; }
  .monitor-v2__head > button { min-width: 44px; min-height: 44px; }
  .monitor-v2__status { font-size: 0.82rem; }
  .monitor-v2 :deep(.badge) { font-size: 12px; }
  .monitor-v2 :deep(.tab) { font-size: 12px; }
  .monitor-v2 :deep(.empty-state-description) { font-size: 0.85rem; }
  .monitor-v2__error .st-btn { min-height: 44px; }
}
</style>
