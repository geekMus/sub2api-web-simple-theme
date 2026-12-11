<template>
  <CollapsibleRoot v-model:open="open" class="filters">
    <div class="filters__head">
      <span class="filters__hint">{{ open ? c('plaza.filterTitle') : c('plaza.filterCollapsed') }}</span>
      <button
        v-if="hasActive"
        type="button"
        class="st-btn st-btn--ghost st-btn--sm filters__reset"
        @click="$emit('reset')"
      >
        {{ c('action.clearFilters') }}
      </button>
      <CollapsibleTrigger class="st-btn st-btn--quiet st-btn--sm filters__toggle">
        {{ open ? c('action.collapse') : c('plaza.filterTitle') }}
      </CollapsibleTrigger>
    </div>

    <CollapsibleContent class="filters__body" force-mount>
    <div class="filters__row">
      <span class="filters__label">{{ c('plaza.filter.platform') }}</span>
      <div class="filters__rail st-scrollbar-none" role="group" aria-label="platform">
        <SegmentedControl :model-value="platform" layout="scroll" :label="c('plaza.filter.platform')"
          :options="['all', ...platforms].map(p => ({ value: p, label: p === 'all' ? t('modelPlaza.filters.all') : p, disabled: p !== 'all' && !platformEnabled(p) }))"
          @update:model-value="$emit('update:platform', $event)">
          <template #option="{ option }">
            <PlatformIcon v-if="option.value !== 'all'" :platform="option.value as GroupPlatform" size="xs" />
            {{ option.label }}
          </template>
        </SegmentedControl>
      </div>
    </div>

    <div class="filters__row">
      <span class="filters__label">{{ c('plaza.filter.group') }}</span>
      <div class="filters__rail st-scrollbar-none" role="group" aria-label="group">
        <SegmentedControl :model-value="groupId" layout="scroll" :label="c('plaza.filter.group')"
          :options="[{ value: 'all' as const, label: t('modelPlaza.filters.all') }, ...groups.map(g => ({ value: g.id, label: g.name, disabled: !groupEnabled(g) }))]"
          @update:model-value="$emit('update:groupId', $event)" />
      </div>
    </div>

    <div class="filters__row">
      <span class="filters__label">{{ c('plaza.filter.rate') }}</span>
      <div class="filters__rail st-scrollbar-none" role="group" aria-label="rate">
        <SegmentedControl :model-value="rate" layout="scroll" :label="c('plaza.filter.rate')"
          :options="[{ value: 'all' as const, label: t('modelPlaza.filters.all') }, ...rates.map(r => ({ value: r, label: `${r}x`, disabled: !rateEnabled(r) }))]"
          @update:model-value="$emit('update:rate', $event)" />
      </div>
    </div>

    <div class="filters__row filters__row--search">
      <span class="filters__label">{{ c('plaza.filter.search') }}</span>
      <div class="filters__search">
        <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" />
          <path d="M13 13l4 4" stroke-linecap="round" />
        </svg>
        <input
          :value="search"
          type="text"
          class="filters__input"
          :placeholder="c('plaza.searchPlaceholder')"
          @input="$emit('update:search', ($event.target as HTMLInputElement).value)"
        />
        <button v-if="search" type="button" class="filters__clear" :aria-label="c('action.clearSearch')" @click="$emit('update:search', '')">
          <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M5 5l10 10M15 5L5 15" stroke-linecap="round" />
          </svg>
        </button>
      </div>
    </div>
    </CollapsibleContent>
  </CollapsibleRoot>
</template>

<script setup lang="ts">
import SegmentedControl from '@/theme/components/common/SegmentedControl.vue'
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PlatformIcon from '@/theme/components/common/PlatformIcon.vue'
import { useMiscCopy } from '@/composables/copy/misc'
import type { GroupPlatform } from '@/types'

const props = defineProps<{
  /** 数据中出现的平台（去重排序后）。 */
  platforms: string[]
  /** 全量分组（含平台与生效倍率），三个维度的置灰联动由此推导。 */
  groups: Array<{ id: number; name: string; platform: string; rate: number }>
  /** 全量生效倍率去重升序。 */
  rates: number[]
  platform: string
  groupId: number | 'all'
  rate: number | 'all'
  /** 模型名搜索词（纯前端过滤）。 */
  search: string
}>()

defineEmits<{
  'update:platform': [value: string]
  'update:groupId': [value: number | 'all']
  'update:rate': [value: number | 'all']
  'update:search': [value: string]
  reset: []
}>()

const { t } = useI18n()
const { c } = useMiscCopy()

/** 手机端默认收起筛选，只留一行入口。 */
const open = ref(false)

/** 任一维度偏离「全部」即可一键重置。 */
const hasActive = computed(
  () => props.platform !== 'all' || props.groupId !== 'all' || props.rate !== 'all' || props.search !== ''
)

/**
 * 三个维度互为约束（faceted）：某选项可点 ⟺ 在「其他两维」当前选择下仍有分组命中。
 * 「全部」永远可点，作为解除本维约束的出口；可点项组合恒有结果，无需选择修正。
 */
function platformEnabled(p: string): boolean {
  return props.groups.some(
    (g) =>
      g.platform === p &&
      (props.groupId === 'all' || g.id === props.groupId) &&
      (props.rate === 'all' || g.rate === props.rate)
  )
}

function groupEnabled(g: { platform: string; rate: number }): boolean {
  return (
    (props.platform === 'all' || g.platform === props.platform) &&
    (props.rate === 'all' || g.rate === props.rate)
  )
}

function rateEnabled(r: number): boolean {
  return props.groups.some(
    (g) =>
      g.rate === r &&
      (props.platform === 'all' || g.platform === props.platform) &&
      (props.groupId === 'all' || g.id === props.groupId)
  )
}
</script>

<style scoped>
.filters {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: clamp(14px, 1.8vw, 20px);
  border-radius: var(--st-r-lg);
  border: 1px solid var(--st-line);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-1);
}

.filters__head { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 22px; }
.filters__toggle { display: none; }
.filters__hint {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--st-ink-3);
}
.filters__reset { height: 28px; padding-inline: 10px; }

.filters__row {
  display: grid;
  grid-template-columns: 62px minmax(0, 1fr);
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.filters__label {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--st-ink-3);
}

.filters__rail {
  min-width: 0;
  overflow-x: auto;
  scroll-snap-type: x proximity;
  padding-block: 2px;
  mask-image: linear-gradient(90deg, #000 0, #000 calc(100% - 14px), transparent 100%);
  -webkit-mask-image: linear-gradient(90deg, #000 0, #000 calc(100% - 14px), transparent 100%);
}
.filters__rail :deep(.st-seg__item) { scroll-snap-align: start; }

.filters__row--search { margin-top: 2px; }
.filters__search {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding-inline: 14px;
  border-radius: 999px;
  border: 1px solid var(--st-line-2);
  background: var(--st-bg);
  color: var(--st-ink-3);
  transition: border-color var(--st-t) var(--st-ease), box-shadow var(--st-t) var(--st-ease);
}
.filters__search:focus-within { border-color: var(--st-brand-text); box-shadow: 0 0 0 4px var(--st-brand-soft); }
.filters__input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--st-ink);
  font-size: 0.88rem;
}
.filters__input::placeholder { color: var(--st-ink-3); }
.filters__clear {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 50%;
  background: var(--st-bg-sink);
  color: var(--st-ink-2);
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.filters__clear:hover { background: var(--st-brand-soft); color: var(--st-ink); }

/* 手机端收起 / 展开交给 CollapsibleContent 做高度过渡；桌面端始终展开。 */
.filters__body { overflow: hidden; }
.filters__body[data-state='closed'] { display: none; }
.filters__body[data-state='open'] { display: block; }
.filters__body[data-state='open'] { animation: filters-expand 200ms cubic-bezier(0.32, 0.72, 0, 1); }
.filters__body[data-state='closed'] { animation: filters-collapse 160ms cubic-bezier(0.32, 0.72, 0, 1); }
@keyframes filters-expand {
  from { height: 0; }
  to { height: var(--reka-collapsible-content-height); }
}
@keyframes filters-collapse {
  from { height: var(--reka-collapsible-content-height); }
  to { height: 0; }
}

@media (min-width: 900px) {
  .filters { position: sticky; top: 72px; z-index: 6; }
}

@media (min-width: 721px) {
  .filters__body { display: block !important; height: auto !important; overflow: visible !important; animation: none !important; }
}

@media (prefers-reduced-motion: reduce) {
  .filters__body[data-state] { animation: none; }
}

@media (max-width: 720px) {
  .filters__rail :deep(.st-seg--scroll) { flex-wrap: wrap; max-width: 100%; }
  .filters { padding: 14px; border-radius: var(--st-r-md); }
  .filters__rail { overflow-x: visible; mask-image: none; -webkit-mask-image: none; }
  .filters__toggle { display: inline-flex; }
  .filters__row { grid-template-columns: minmax(0, 1fr); gap: 7px; }
  .filters__label { font-size: 12px; }
  .filters__hint { font-size: 12px; }
  .filters__search { height: 46px; }
  .filters__clear { width: 44px; height: 44px; }
  .filters__reset { min-height: 44px; }
}
</style>
