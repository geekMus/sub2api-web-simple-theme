import { reactive } from 'vue'

export interface UserContextMenuItem {
  key: string
  label: string
  /** Icon 组件里的图标名 */
  icon?: string
  danger?: boolean
  disabled?: boolean
  /** 在这一项前画分组分隔线 */
  separated?: boolean
}

interface UserContextMenuState {
  open: boolean
  x: number
  y: number
  items: UserContextMenuItem[]
}

const state = reactive<UserContextMenuState>({ open: false, x: 0, y: 0, items: [] })
let selectHandler: ((key: string) => void) | null = null

/**
 * 控制台统一定制右键菜单的状态。
 * 行/卡片右键时调用 openMenu 传入自己的菜单项；空白处由 ConsoleShell 兜底。
 */
export function useContextMenu() {
  function openMenu(
    event: MouseEvent,
    items: UserContextMenuItem[],
    onSelect: (key: string) => void,
  ) {
    if (!items.length) return
    event.preventDefault()
    state.x = event.clientX
    state.y = event.clientY
    state.items = items
    selectHandler = onSelect
    state.open = true
  }

  function closeMenu() {
    state.open = false
    state.items = []
    selectHandler = null
  }

  function selectItem(key: string) {
    const handler = selectHandler
    closeMenu()
    handler?.(key)
  }

  return { state, openMenu, closeMenu, selectItem }
}
