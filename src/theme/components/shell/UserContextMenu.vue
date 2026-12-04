<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import ContextMenu from '@/theme/components/user/common/ContextMenu.vue'
import {
  getClipboardTarget,
  useContextMenu,
  type UserContextMenuItem,
} from '@/theme/composables/useUserContextMenu'
import { useClipboard } from '@/composables/useClipboard'
import { useAppStore } from '@/stores/app'

const { state, closeMenu, selectItem } = useContextMenu()
const { locale } = useI18n()
const { copyToClipboard } = useClipboard()
const appStore = useAppStore()
const lc = (zh: string, en: string) => (String(locale.value ?? '').toLowerCase().startsWith('zh') ? zh : en)

/**
 * 标准剪贴板三项放在所有菜单最前面（和系统右键菜单一致）：
 * 剪切 / 复制 / 粘贴，按当前选区与可编辑目标决定是否可用。
 */
const clipboardItems = computed<UserContextMenuItem[]>(() => {
  const clip = state.clipboard
  return [
    { key: '__cut', label: lc('剪切', 'Cut'), icon: 'scissors', disabled: !clip.canCut },
    { key: '__copy', label: lc('复制', 'Copy'), icon: 'copy', disabled: !clip.canCopy },
    { key: '__paste', label: lc('粘贴', 'Paste'), icon: 'clipboard', disabled: !clip.canPaste },
  ]
})

const displayItems = computed<UserContextMenuItem[]>(() => {
  const contextual = state.items.map((item, index) =>
    index === 0 ? { ...item, separated: true } : item,
  )
  return [...clipboardItems.value, ...contextual]
})

async function copySelection() {
  if (!state.clipboard.copyText) return
  await copyToClipboard(state.clipboard.copyText, lc('已复制', 'Copied'))
}

async function cutSelection() {
  const target = getClipboardTarget()
  const text = state.clipboard.copyText
  if (!target || !text) return

  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    if (target.readOnly || target.disabled) return
    await copyToClipboard(text, lc('已剪切', 'Cut'))
    const start = target.selectionStart ?? state.clipboard.selectionStart
    const end = target.selectionEnd ?? state.clipboard.selectionEnd
    target.focus({ preventScroll: true })
    target.setRangeText('', start, end, 'end')
    target.dispatchEvent(new Event('input', { bubbles: true }))
    return
  }

  if (target.isContentEditable) {
    target.focus({ preventScroll: true })
    try {
      document.execCommand('cut')
    } catch {
      // 浏览器拒绝剪贴板操作时保持原样
    }
  }
}

async function pasteSelection() {
  const target = getClipboardTarget()
  if (!target) return

  let text = ''
  try {
    text = await navigator.clipboard.readText()
  } catch {
    appStore.showError(lc('无法读取剪贴板，请使用 Ctrl+V 粘贴', 'Cannot read clipboard. Press Ctrl+V instead.'))
    return
  }
  if (!text) return

  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    if (target.readOnly || target.disabled) return
    const start = target.selectionStart ?? 0
    const end = target.selectionEnd ?? start
    target.focus({ preventScroll: true })
    target.setRangeText(text, start, end, 'end')
    target.dispatchEvent(new Event('input', { bubbles: true }))
    return
  }

  if (target.isContentEditable) {
    target.focus({ preventScroll: true })
    try {
      document.execCommand('insertText', false, text)
    } catch {
      // 浏览器拒绝时保持原样
    }
  }
}

function onSelect(key: string) {
  switch (key) {
    case '__cut':
      void cutSelection()
      break
    case '__copy':
      void copySelection()
      break
    case '__paste':
      void pasteSelection()
      break
    default:
      selectItem(key)
  }
}

function closeOnViewportChange() {
  if (state.open) closeMenu()
}

onMounted(() => {
  // 滚动/缩放后虚拟锚点会漂移，直接收起，和系统右键菜单一致
  window.addEventListener('scroll', closeOnViewportChange, true)
  window.addEventListener('resize', closeOnViewportChange)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', closeOnViewportChange, true)
  window.removeEventListener('resize', closeOnViewportChange)
})
</script>

<template>
  <ContextMenu
    :open="state.open"
    :x="state.x"
    :y="state.y"
    :items="displayItems"
    @select="onSelect"
    @close="closeMenu"
  />
</template>
