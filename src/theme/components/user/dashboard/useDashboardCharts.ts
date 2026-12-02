import { onBeforeUnmount, shallowRef, watch } from 'vue'
import { usageAPI } from '@/api/usage'
import type { ModelStat, TrendDataPoint } from '@/types'
import { formatDateLocalInput } from '@/utils/format'

export type DashboardChartRange = 'today' | 'yesterday' | 'last7Days'
export type DashboardChartGranularity = 'day' | 'hour'

export function getDashboardDateRange(range: DashboardChartRange) {
  const end = new Date()
  if (range === 'yesterday') end.setDate(end.getDate() - 1)
  const start = new Date(end)
  if (range === 'last7Days') start.setDate(start.getDate() - 6)
  return { start_date: formatDateLocalInput(start), end_date: formatDateLocalInput(end) }
}

export function useDashboardCharts() {
  const range = shallowRef<DashboardChartRange>('last7Days')
  const granularity = shallowRef<DashboardChartGranularity>('day')
  const trend = shallowRef<TrendDataPoint[]>([])
  const models = shallowRef<ModelStat[]>([])
  const loading = shallowRef(true)
  const failed = shallowRef(false)
  let requestId = 0

  async function load() {
    const id = ++requestId
    loading.value = true
    failed.value = false
    try {
      const snapshot = await usageAPI.getDashboardSnapshotV2({
        ...getDashboardDateRange(range.value),
        granularity: granularity.value,
        include_trend: true,
        include_model_stats: true,
        include_group_stats: false,
      })
      if (id !== requestId) return
      trend.value = snapshot.trend ?? []
      models.value = snapshot.models ?? []
    } catch {
      if (id === requestId) failed.value = true
    } finally {
      if (id === requestId) loading.value = false
    }
  }

  watch([range, granularity], load, { immediate: true })
  onBeforeUnmount(() => { requestId += 1 })

  return { range, granularity, trend, models, loading, failed, load }
}
