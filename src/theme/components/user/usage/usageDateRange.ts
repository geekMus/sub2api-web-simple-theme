import { formatDateLocalInput } from '@/utils/format'

export interface UsageDateRange {
  startDate: string
  endDate: string
}

const RETAINED_USAGE_DAYS = 7

export function getUsageDateBounds(now = new Date()): UsageDateRange {
  const oldest = new Date(now)
  oldest.setDate(oldest.getDate() - (RETAINED_USAGE_DAYS - 1))
  return { startDate: formatDateLocalInput(oldest), endDate: formatDateLocalInput(now) }
}

export function getUsagePresetDates(preset: 'today' | '24h' | '7d', now = new Date()): UsageDateRange {
  const bounds = getUsageDateBounds(now)
  if (preset === '7d') return bounds
  if (preset === 'today') return { startDate: bounds.endDate, endDate: bounds.endDate }
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  return { startDate: formatDateLocalInput(yesterday), endDate: bounds.endDate }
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
