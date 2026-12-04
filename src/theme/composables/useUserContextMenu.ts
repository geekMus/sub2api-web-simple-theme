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

export interface ClipboardContext {
  copyText: string
  canCopy: boolean
  canCut: boolean
  canPaste: boolean
  selectionStart: number
  selectionEnd: number
}

interface UserContextMenuState {
  open: boolean
  x: number
  y: number
  items: UserContextMenuItem[]
  clipboard: ClipboardContext
}

const EMPTY_CLIPBOARD: ClipboardContext = {
  copyText: '',
  canCopy: false,
  canCut: false,
  canPaste: false,
  selectionStart: 0,
  selectionEnd: 0,
}

const state = reactive<UserContextMenuState>({
  open: false,
  x: 0,
  y: 0,
  items: [],
  clipboard: { ...EMPTY_CLIPBOARD },
})
let selectHandler: ((key: string) => void) | null = null
let clipboardTarget: HTMLElement | null = null

const EDITABLE_SELECTOR = 'input, textarea, [contenteditable="true"], [contenteditable=""]'

function readClipboardContext(target: EventTarget | null): ClipboardContext {
  const element = target instanceof Element ? target : null
  const editable = element?.closest(EDITABLE_SELECTOR) as HTMLElement | null
  clipboardTarget = editable

  if (editable instanceof HTMLInputElement || editable instanceof HTMLTextAreaElement) {
    const start = editable.selectionStart ?? 0
    const end = editable.selectionEnd ?? start
    const copyText = editable.value.slice(start, end)
    const usable = !editable.readOnly && !editable.disabled
    return {
      copyText,
      canCopy: copyText.length > 0,
      canCut: usable && copyText.length > 0,
      canPaste: usable,
      selectionStart: start,
      selectionEnd: end,
    }
  }

  if (editable) {
    const selection = window.getSelection?.()
    const copyText = selection?.toString() ?? ''
    const insideEditable = !!selection?.anchorNode && editable.contains(selection.anchorNode)
    return {
      copyText,
      canCopy: copyText.length > 0,
      canCut: copyText.length > 0 && insideEditable,
      canPaste: true,
      selectionStart: 0,
      selectionEnd: 0,
    }
  }

  const copyText = window.getSelection?.()?.toString() ?? ''
  return {
    copyText,
    canCopy: copyText.length > 0,
    canCut: false,
    canPaste: false,
    selectionStart: 0,
    selectionEnd: 0,
  }
}

/**
 * 控制台统一定制右键菜单的状态。
 * 行/卡片右键时调用 openMenu 传入自己的菜单项；空白处由 ConsoleShell 兜底。
 * 打开时顺便记录选区与可编辑目标，供「剪切 / 复制 / 粘贴」使用。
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
    state.clipboard = readClipboardContext(event.target)
    selectHandler = onSelect
    state.open = true
  }

  function closeMenu() {
    state.open = false
    state.items = []
    state.clipboard = { ...EMPTY_CLIPBOARD }
    selectHandler = null
    clipboardTarget = null
  }

  function selectItem(key: string) {
    const handler = selectHandler
    closeMenu()
    handler?.(key)
  }

  return { state, openMenu, closeMenu, selectItem }
}

/** 当前右键命中的可编辑元素（input / textarea / contenteditable）。 */
export function getClipboardTarget(): HTMLElement | null {
  return clipboardTarget
}
