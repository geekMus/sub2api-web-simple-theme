<script setup lang="ts">
import { computed } from 'vue'
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot } from 'reka-ui'
import Icon from '@/theme/components/icons/Icon.vue'

export interface ContextMenuItem {
  key: string
  label: string
  /** 图标名（Icon 组件），可选 */
  icon?: string
  danger?: boolean
  disabled?: boolean
  /** 在该项之前画一条分隔线（用于操作分组） */
  separated?: boolean
}

type IconName = InstanceType<typeof Icon>['$props']['name']
const iconOf = (item: ContextMenuItem) => (item.icon ?? '') as IconName

const props = defineProps<{
  open: boolean
  x: number
  y: number
  items: ContextMenuItem[]
}>()
const emit = defineEmits<{ (e: 'select', key: string): void; (e: 'close'): void }>()

// Both right-click and bulk actions supply viewport coordinates. Reka positions the menu
// against this virtual anchor and keeps focus, keyboard navigation and dismissal in one layer.
const reference = computed(() => {
  const rect = new DOMRect(props.x, props.y, 0, 0)
  return { getBoundingClientRect: () => rect }
})

function onOpenChange(open: boolean) {
  if (!open) emit('close')
}

function select(event: Event, key: string) {
  event.preventDefault()
  emit('select', key)
}
</script>

<template>
  <DropdownMenuRoot :open="open" :modal="false" @update:open="onOpenChange">
    <DropdownMenuPortal>
      <DropdownMenuContent
        :reference="reference"
        :side-offset="0"
        :collision-padding="8"
        align="start"
        loop
        class="ctx"
        @contextmenu.prevent
        @close-auto-focus.prevent
      >
        <template v-for="(item, index) in items" :key="item.key">
          <div v-if="item.separated && index > 0" class="ctx__sep" aria-hidden="true"></div>
          <DropdownMenuItem
            as="button"
            type="button"
            class="ctx__item"
            :class="{ 'ctx__item--danger': item.danger, 'ctx__item--disabled': item.disabled }"
            :disabled="item.disabled"
            @select="select($event, item.key)"
          >
            <Icon v-if="item.icon" :name="iconOf(item)" size="xs" class="ctx__ico" aria-hidden="true" />
            <span class="ctx__label">{{ item.label }}</span>
          </DropdownMenuItem>
        </template>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<style scoped>
:global(.ctx) {
  z-index: 200;
  min-width: 176px;
  padding: 6px;
  border: 1px solid var(--st-line);
  border-radius: 12px;
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
  transform-origin: var(--reka-dropdown-menu-content-transform-origin, top left);
  outline: none;
}
.ctx__item {
  display: flex; align-items: center; gap: 8px; width: 100%; min-height: 34px;
  padding: 7px 10px; border: 0; border-radius: 8px; background: none;
  font-family: inherit; font-size: 0.84rem; color: var(--st-ink-2);
  text-align: left; cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.ctx__item:hover:not(:disabled), .ctx__item[data-highlighted]:not([data-disabled]) { background: var(--st-bg-soft); color: var(--st-ink); }
.ctx__item:focus { outline: none; }
.ctx__item:focus-visible { outline: 2px solid var(--st-brand); outline-offset: -2px; }
.ctx__item--danger { color: var(--st-danger); }
.ctx__item--danger:hover:not(:disabled), .ctx__item--danger[data-highlighted]:not([data-disabled]) { background: var(--st-danger-soft); }
.ctx__item--disabled { opacity: 0.45; cursor: not-allowed; }
.ctx__label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ctx__ico { flex: none; color: var(--st-ink-3); }
.ctx__item:hover:not(:disabled) .ctx__ico { color: var(--st-ink-2); }
.ctx__sep { height: 1px; margin: 4px 6px; background: var(--st-line); }

:global(.ctx[data-state="open"]) { animation: ctx-enter 140ms var(--st-ease) both; }
:global(.ctx[data-state="closed"]) { animation: ctx-leave 90ms ease both; }
@keyframes ctx-enter { from { opacity: 0; transform: scale(0.97); } to { opacity: 1; transform: scale(1); } }
@keyframes ctx-leave { from { opacity: 1; } to { opacity: 0; transform: scale(0.98); } }
@media (prefers-reduced-motion: reduce) { :global(.ctx[data-state]) { animation: none; } }
</style>
