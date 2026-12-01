<template>
  <article class="dash-recent st-card st-card--pad">
    <header class="dash-recent__head">
      <h2 class="st-display-3">{{ t('dashboard.recentUsage') }}</h2>
      <router-link v-if="!loading && data.length" to="/usage" class="dash-recent__all">
        {{ t('dashboard.viewAllUsage') }}
        <Icon name="arrowRight" size="xs" aria-hidden="true" />
      </router-link>
    </header>

    <div v-if="loading" class="dash-recent__list" aria-busy="true">
      <span v-for="i in 5" :key="i" class="st-skeleton dash-recent__skeleton-row"></span>
    </div>

    <div v-else-if="!data.length" class="dash-recent__empty">
      <p>{{ t('dashboard.noUsageRecords') }}</p>
      <p>{{ t('dashboard.startUsingApi') }}</p>
      <router-link to="/keys" class="st-btn st-btn--primary st-btn--sm">{{ t('dashboard.createApiKey') }}</router-link>
    </div>

    <ul v-else ref="list" class="dash-recent__list">
      <li v-for="log in data.slice(0, visibleRows)" :key="log.id" class="dash-recent__row">
        <span class="dash-recent__icon" aria-hidden="true"><ModelIcon :model="log.model" size="20px" /></span>
        <p class="dash-recent__model" :title="log.model">{{ log.model }}</p>
        <time class="dash-recent__detail" :datetime="log.created_at">{{ formatDateTime(log.created_at) }}</time>
        <p class="dash-recent__cost st-num">
          <span :title="t('dashboard.actual')">${{ formatCost(log.actual_cost) }}</span>
          <span class="dash-recent__detail" :title="t('dashboard.standard')"> / ${{ formatCost(log.total_cost) }}</span>
        </p>
        <p class="dash-recent__detail st-num">{{ formatNumber(log.input_tokens + log.output_tokens) }} tokens</p>
      </li>
    </ul>
  </article>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ModelIcon from '@/theme/components/common/ModelIcon.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import { formatCostFixed as formatCost, formatDateTime, formatNumberLocaleString as formatNumber } from '@/utils/format'
import type { UsageLog } from '@/types'

defineProps<{
  data: UsageLog[]
  loading: boolean
}>()
const { t } = useI18n()
const list = ref<HTMLUListElement | null>(null)
const visibleRows = ref(1)

watch(list, (element, _, onCleanup) => {
  const row = element?.firstElementChild
  if (!element || !row) return
  const observer = new ResizeObserver(() => {
    const gap = parseFloat(getComputedStyle(element).rowGap)
    const rowHeight = row.getBoundingClientRect().height
    if (rowHeight) visibleRows.value = Math.max(1, Math.floor((element.clientHeight + gap) / (rowHeight + gap)))
  })
  observer.observe(element)
  observer.observe(row)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })
</script>

<style scoped>
.dash-recent { display: flex; flex-direction: column; gap: 14px; min-width: 0; min-height: 0; box-shadow: var(--st-shadow-2); }
.dash-recent__head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding-bottom: 12px; border-bottom: 1px solid var(--st-line); }
.dash-recent__list { display: grid; grid-auto-rows: max-content; align-content: start; overflow: auto; min-height: 0; gap: 8px; margin: 0; padding: 0; list-style: none; }
ul.dash-recent__list { flex: 1; grid-template-columns: auto minmax(8rem, 1fr) repeat(3, max-content); gap: 6px 12px; overflow-y: hidden; }
.dash-recent__row {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  white-space: nowrap;
  align-items: center;
  min-height: 44px;
  padding: 6px 10px;
  border-radius: var(--st-r-md);
  background: var(--st-bg-soft);
}
.dash-recent__row:hover { background: color-mix(in srgb, var(--st-brand) 6%, var(--st-bg-soft)); }
.dash-recent__icon { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; background: var(--st-bg); }
.dark .dash-recent__icon :deep(.model-icon path) { fill: var(--st-ink); }
.dash-recent__model { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.86rem; font-weight: 550; color: var(--st-ink); }
.dash-recent__row > :last-child { min-width: 5.5rem; text-align: end; }
.dash-recent__cost { font-size: 0.84rem; font-weight: 600; color: var(--st-brand-text); }
.dash-recent__detail { font-size: 0.76rem; font-weight: 400; color: var(--st-ink-2); }
.dash-recent__all { display: inline-flex; align-items: center; gap: 5px; margin-inline-start: auto; font-size: 0.76rem; color: var(--st-brand-text); text-decoration: none; }
.dash-recent__all:hover { text-decoration: underline; }
.dash-recent__skeleton-row { height: 44px; }
.dash-recent__empty { display: grid; justify-items: center; gap: 8px; padding: 26px 12px; text-align: center; color: var(--st-ink-2); }

.dark .dash-recent {
  --recent-line: color-mix(in srgb, var(--st-line) 70%, var(--st-bg));
  border-color: var(--recent-line);
  box-shadow: var(--st-shadow-1);
}
.dark .dash-recent__head { border-bottom-color: var(--recent-line); }
.dark ul.dash-recent__list { row-gap: 0; }
.dark .dash-recent__row {
  position: relative;
  border-radius: 0;
  background: color-mix(in srgb, var(--st-bg-soft) 65%, var(--st-bg));
}
.dark .dash-recent__row:first-child { border-start-start-radius: var(--st-r-md); border-start-end-radius: var(--st-r-md); }
.dark .dash-recent__row:last-child { border-end-start-radius: var(--st-r-md); border-end-end-radius: var(--st-r-md); }
.dark .dash-recent__row + .dash-recent__row::before {
  content: '';
  position: absolute;
  inset: 0 10px auto;
  border-top: 1px solid var(--recent-line);
  pointer-events: none;
}
.dark .dash-recent__row:hover { background: color-mix(in srgb, var(--st-brand) 6%, var(--st-bg-soft)); }

@media (max-width: 1023px) {
  ul.dash-recent__list { flex: none; height: min(42dvh, 18rem); }
}
@media (max-width: 480px) {
  .dash-recent__row { gap: 8px; padding: 8px; }
  .dash-recent__icon { width: 26px; height: 26px; }
}
</style>
