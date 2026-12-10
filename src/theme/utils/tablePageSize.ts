import { normalizeTablePageSize } from '@/utils/tablePreferences'

export const USER_TABLE_DEFAULT_PAGE_SIZE = 10

// 用户端偏好与上游管理端的通用分页记录隔离。
const USER_PAGE_SIZE_STORAGE_KEY = 'user-table-page-size'

export function normalizeUserTablePageSize(size: number): number {
  if (!Number.isInteger(size) || size < 5 || size === USER_TABLE_DEFAULT_PAGE_SIZE) {
    return USER_TABLE_DEFAULT_PAGE_SIZE
  }
  return normalizeTablePageSize(size)
}

export function getUserTablePageSize(): number {
  if (typeof window === 'undefined') return USER_TABLE_DEFAULT_PAGE_SIZE
  try {
    const stored = window.localStorage.getItem(USER_PAGE_SIZE_STORAGE_KEY)
    return stored === null ? USER_TABLE_DEFAULT_PAGE_SIZE : normalizeUserTablePageSize(Number(stored))
  } catch {
    return USER_TABLE_DEFAULT_PAGE_SIZE
  }
}

export function setUserTablePageSize(size: number): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(USER_PAGE_SIZE_STORAGE_KEY, String(size))
  } catch {
    // The current page still honors the choice when storage is unavailable.
  }
}
