/**
 * usePopoverFocusGuard —— 弹层自动聚焦守卫
 * -------------------------------------------------------------
 * 背景：Reka 的 Popover / Dialog 打开时默认会把焦点移进内容区。
 * 如果弹层里有搜索框，用鼠标或手指点开就会立刻聚焦输入框，
 * 手机上直接弹软键盘，把内容顶上去。
 *
 * 用法（触发器 + 内容区各挂一个事件）：
 *   const { onTriggerPointerDown, onTriggerKeydown, onOpenAutoFocus } = usePopoverFocusGuard()
 *   <PopoverTrigger as-child>
 *     <button @pointerdown.capture="onTriggerPointerDown" @keydown.capture="onTriggerKeydown" />
 *   </PopoverTrigger>
 *   <PopoverContent @open-auto-focus="onOpenAutoFocus">…</PopoverContent>
 *
 * 行为：指针（鼠标 / 触摸）打开 → 不抢焦点；键盘（Enter / 空格 / 方向键 / Home / End）
 * 打开 → 保留默认聚焦，保证键盘用户可以直接输入。
 */

const KEYBOARD_OPEN_KEYS = ['Enter', ' ', 'ArrowDown', 'ArrowUp', 'Home', 'End']

export function usePopoverFocusGuard() {
  let openedByKeyboard = false

  const onTriggerPointerDown = (): void => {
    openedByKeyboard = false
  }

  const onTriggerKeydown = (event: KeyboardEvent): void => {
    if (KEYBOARD_OPEN_KEYS.includes(event.key)) openedByKeyboard = true
  }

  const onOpenAutoFocus = (event: Event): void => {
    if (!openedByKeyboard) event.preventDefault()
    openedByKeyboard = false
  }

  /** 弹层关闭时把标记复位，避免上一次键盘打开影响下一次指针打开 */
  const reset = (): void => {
    openedByKeyboard = false
  }

  return { onTriggerPointerDown, onTriggerKeydown, onOpenAutoFocus, reset }
}
