/**
 * useKeyColumns —— API 密钥卡片的字段显隐设置
 * -------------------------------------------------------------
 * 从 KeysView 抽出的列配置：列定义、本地持久化、版本迁移与显隐判断。
 * 页面只负责渲染；设置逻辑集中在这里，便于单独调整默认值。
 */
import { computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Column } from '@/theme/components/common/types'

export function useKeyColumns() {
  const { t } = useI18n()

  const allColumns = computed<Column[]>(() => [
    { key: 'name', label: t('common.name'), sortable: true },
    { key: 'id', label: t('keys.id'), sortable: true },
    { key: 'key', label: t('keys.apiKey'), sortable: false },
    { key: 'group', label: t('keys.group'), sortable: true },
    { key: 'current_concurrency', label: t('keys.currentConcurrency'), sortable: true },
    { key: 'usage', label: t('keys.usage'), sortable: false },
    { key: 'rate_limit', label: t('keys.rateLimitColumn'), sortable: false },
    { key: 'expires_at', label: t('keys.expiresAt'), sortable: true },
    { key: 'status', label: t('common.status'), sortable: true },
    { key: 'last_used_at', label: t('keys.lastUsedAt'), sortable: true },
    { key: 'last_used_ip', label: t('keys.lastUsedIP'), sortable: false },
    { key: 'created_at', label: t('keys.created'), sortable: true },
    { key: 'actions', label: t('common.actions'), sortable: false }
  ])

  const ALWAYS_VISIBLE_COLUMNS = new Set(['name', 'actions'])
  /** 默认全部勾选：卡片上所有字段一开始都应可见 */
  const DEFAULT_HIDDEN_COLUMNS: string[] = []
  const HIDDEN_COLUMNS_KEY = 'api-key-hidden-columns'
  const COLUMN_SETTINGS_VERSION_KEY = 'api-key-column-settings-version'
  /** v4：把此前版本默认隐藏的 id / rate_limit / last_used_at / last_used_ip 恢复为可见 */
  const COLUMN_SETTINGS_VERSION = 4
  const VERSION_NEW_HIDDEN_COLUMNS: Record<number, string[]> = {
    2: ['last_used_ip'],
    3: ['id'],
    4: [],
  }

  const toggleableColumns = computed(() =>
    allColumns.value.filter((col) => !ALWAYS_VISIBLE_COLUMNS.has(col.key))
  )

  const hiddenColumns = reactive<Set<string>>(new Set())

  const saveColumnsToStorage = () => {
    try {
      localStorage.setItem(HIDDEN_COLUMNS_KEY, JSON.stringify([...hiddenColumns]))
      localStorage.setItem(COLUMN_SETTINGS_VERSION_KEY, String(COLUMN_SETTINGS_VERSION))
    } catch (error) {
      console.error('Failed to save API key table columns:', error)
    }
  }

  const loadSavedColumns = () => {
    hiddenColumns.clear()
    try {
      const saved = localStorage.getItem(HIDDEN_COLUMNS_KEY)
      const storedVersionRaw = Number(localStorage.getItem(COLUMN_SETTINGS_VERSION_KEY) ?? '1')
      if (saved) {
        const parsed = JSON.parse(saved) as string[]
        const validColumnKeys = new Set(allColumns.value.map((col) => col.key))
        // v4：默认全选，老用户的隐藏偏好一次性清空，避免"默认隐藏"遗留
        if (storedVersionRaw < 4) {
          hiddenColumns.clear()
          saveColumnsToStorage()
          return
        }
        parsed
          .filter((key) =>
            typeof key === 'string' &&
            validColumnKeys.has(key) &&
            !ALWAYS_VISIBLE_COLUMNS.has(key)
          )
          .forEach((key) => hiddenColumns.add(key))
        const storedVersion = Number(localStorage.getItem(COLUMN_SETTINGS_VERSION_KEY) ?? '1')
        if (storedVersion < COLUMN_SETTINGS_VERSION) {
          for (let v = storedVersion + 1; v <= COLUMN_SETTINGS_VERSION; v++) {
            for (const key of VERSION_NEW_HIDDEN_COLUMNS[v] ?? []) {
              if (validColumnKeys.has(key) && !ALWAYS_VISIBLE_COLUMNS.has(key)) {
                hiddenColumns.add(key)
              }
            }
          }
          saveColumnsToStorage()
        } else {
          localStorage.setItem(COLUMN_SETTINGS_VERSION_KEY, String(COLUMN_SETTINGS_VERSION))
        }
      } else {
        DEFAULT_HIDDEN_COLUMNS.forEach((key) => hiddenColumns.add(key))
        localStorage.setItem(COLUMN_SETTINGS_VERSION_KEY, String(COLUMN_SETTINGS_VERSION))
      }
    } catch (error) {
      console.error('Failed to load API key table columns:', error)
      DEFAULT_HIDDEN_COLUMNS.forEach((key) => hiddenColumns.add(key))
    }
  }

  const toggleColumn = (key: string) => {
    if (ALWAYS_VISIBLE_COLUMNS.has(key)) return
    if (hiddenColumns.has(key)) {
      hiddenColumns.delete(key)
    } else {
      hiddenColumns.add(key)
    }
    saveColumnsToStorage()
  }

  const isColumnVisible = (key: string) => !hiddenColumns.has(key)

  const columns = computed<Column[]>(() =>
    allColumns.value.filter((col) => ALWAYS_VISIBLE_COLUMNS.has(col.key) || !hiddenColumns.has(col.key))
  )

  /** 恢复默认显示字段（卡片默认全部显示） */
  const resetColumns = () => {
    hiddenColumns.clear()
    saveColumnsToStorage()
  }

  const isDefaultColumns = computed(() => hiddenColumns.size === 0)

  return { allColumns, toggleableColumns, columns, isColumnVisible, toggleColumn, loadSavedColumns, resetColumns, isDefaultColumns }
}
