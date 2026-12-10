import { getPersistedPageSize } from '@/composables/usePersistedPageSize'

/**
 * 用户端表格默认每页条数。
 *
 * 通用表格默认值是 20（见 src/utils/tablePreferences.ts），管理端也在用，不能改全局。
 * 用户端列表偏扫读，用更小的 10 起步。
 */
export const USER_TABLE_DEFAULT_PAGE_SIZE = 10

/** 与 usePersistedPageSize 内部的存储键一致：有值说明用户手动改过每页条数。 */
const PAGE_SIZE_STORAGE_KEY = 'table-page-size'

/**
 * 用户端表格的初始每页条数：用户手动改过就沿用其选择，否则用 10。
 *
 * 不能直接用 `getPersistedPageSize(10)`：该函数的 fallback 参数会被后台配置的
 * 通用默认值覆盖，传进去不生效，所以这里自己判断「有没有用户偏好」。
 */
export function getUserTablePageSize(): number {
  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage.getItem(PAGE_SIZE_STORAGE_KEY) === null) return USER_TABLE_DEFAULT_PAGE_SIZE
    } catch {
      // 隐私模式下读不到存储，按默认值处理
      return USER_TABLE_DEFAULT_PAGE_SIZE
    }
  }
  return getPersistedPageSize()
}
