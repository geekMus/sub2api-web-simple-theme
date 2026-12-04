<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import ContextMenu from '@/theme/components/user/common/ContextMenu.vue'
import { useContextMenu, type UserContextMenuItem } from '@/theme/composables/useUserContextMenu'

const { state, closeMenu, selectItem } = useContextMenu()
const items = computed<UserContextMenuItem[]>(() => state.items)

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
    :items="items"
    @select="selectItem"
    @close="closeMenu"
  />
</template>
