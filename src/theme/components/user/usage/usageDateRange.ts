import { formatDateLocalInput } from '@/utils/format'

export interface UsageDateRange {
  startDate: string
  endDate: string
}

const DEFAULT_LOOKBACK_DAYS = 7
const PRESET_DAYS = { today: 1, '24h': 2, '7d': 7 } as const

export type UsageDatePreset = keyof typeof PRESET_DAYS

const configuredLookback = String(import.meta.env.VITE_USAGE_LOOKBACK_DAYS ?? '').trim()
const configuredDays = Number(configuredLookback)
const lookbackDays = /^\d+$/.test(configuredLookback) && Number.isSafeInteger(configuredDays) && configuredDays > 0
  ? configuredDays
  : DEFAULT_LOOKBACK_DAYS

function getDateDaysAgo(days: number, now: Date): Date {
  const date = new Date(now)
  date.setDate(date.getDate() - days)
  return date
}

function getLookbackDays(now: Date): number {
  // The date filter uses four-digit ISO years for both the calendar and the API.
  return getDateDaysAgo(lookbackDays - 1, now).getFullYear() >= 1000 ? lookbackDays : DEFAULT_LOOKBACK_DAYS
}

export function getUsageDateBounds(now = new Date()): UsageDateRange {
  return {
    startDate: formatDateLocalInput(getDateDaysAgo(getLookbackDays(now) - 1, now)),
    endDate: formatDateLocalInput(now),
  }
}

export function isUsagePresetAvailable(preset: UsageDatePreset, now = new Date()): boolean {
  return PRESET_DAYS[preset] <= getLookbackDays(now)
}

export function getUsagePresetDates(preset: UsageDatePreset, now = new Date()): UsageDateRange {
  const days = Math.min(PRESET_DAYS[preset], getLookbackDays(now))
  return { startDate: formatDateLocalInput(getDateDaysAgo(days - 1, now)), endDate: formatDateLocalInput(now) }
}

export function isUsageRangeWithinBounds(range: UsageDateRange, bounds: UsageDateRange): boolean {
  return range.startDate >= bounds.startDate
    && range.endDate <= bounds.endDate
    && range.startDate <= range.endDate
}

export function clampUsageDateRange(range: UsageDateRange, bounds = getUsageDateBounds()): UsageDateRange {
  const start = range.startDate
  const end = range.endDate
  const clampDay = (date: string) => {
    if (date < bounds.startDate) return bounds.startDate
    if (date > bounds.endDate) return bounds.endDate
    return date
  }
  return start <= end
    ? { startDate: clampDay(start), endDate: clampDay(end) }
    : { startDate: clampDay(end), endDate: clampDay(start) }
}
