<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useUserCoreCopy } from '@/composables/copy/userCore'
import ModelIcon from '@/theme/components/common/ModelIcon.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import type { UsageLog } from '@/types'
import { formatCostFixed, formatDateTime, formatNumberLocaleString } from '@/utils/format'

const props = defineProps<{
  data: UsageLog[]
  loading: boolean
  failed?: boolean
}>()

const emit = defineEmits<{ retry: [] }>()
const { t, locale } = useI18n()
const { c } = useUserCoreCopy()

const rows = computed(() => props.data.slice(0, 12).map((log) => ({
  id: log.id,
  model: log.model,
  timestamp: log.created_at,
  date: formatDateTime(log.created_at, undefined, locale.value),
  compactDate: formatDateTime(log.created_at, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, locale.value),
  tokens: formatNumberLocaleString(log.input_tokens + log.output_tokens),
  actualCost: formatCostFixed(log.actual_cost),
  standardCost: formatCostFixed(log.total_cost),
})))
</script>

<template>
  <article class="dash-recent st-card st-card--pad">
    <header class="dash-recent__head">
      <h2 class="st-display-3">{{ c('usercore.dash.recentTitle') }}</h2>
      <RouterLink to="/usage" class="dash-recent__all">
        {{ c('usercore.viewAll') }}
        <Icon name="arrowRight" size="xs" aria-hidden="true" />
      </RouterLink>
    </header>

    <div v-if="loading" class="dash-recent__skeleton" role="status">
      <span class="sr-only">{{ c('usercore.loading') }}</span>
      <span v-for="i in 4" :key="i" class="st-skeleton dash-recent__skeleton-row" aria-hidden="true"></span>
    </div>

    <div v-else-if="failed" class="dash-recent__state">
      <p class="dash-recent__state-title dash-recent__error" role="alert">{{ t('usage.failedToLoad') }}</p>
      <button type="button" class="st-btn st-btn--primary st-btn--sm" @click="emit('retry')">
        {{ c('usercore.retry') }}
      </button>
    </div>

    <div v-else-if="!rows.length" class="dash-recent__state">
      <p class="dash-recent__state-title">{{ c('usercore.dash.recentEmpty') }}</p>
      <p>{{ c('usercore.dash.recentEmptyHint') }}</p>
      <RouterLink to="/keys" class="st-btn st-btn--primary st-btn--sm">
        {{ c('usercore.dash.quickKeyTitle') }}
      </RouterLink>
    </div>

    <ul v-else class="dash-recent__list" role="list" tabindex="0" :aria-label="c('usercore.dash.recentTitle')">
      <li v-for="row in rows" :key="row.id" class="dash-recent__row">
        <span class="dash-recent__icon" aria-hidden="true"><ModelIcon :model="row.model" size="18px" /></span>
        <span class="dash-recent__model" :title="row.model">{{ row.model }}</span>
        <time class="dash-recent__time st-num" :datetime="row.date ? row.timestamp : undefined" :title="row.date">
          <span class="dash-recent__time-full">{{ row.date || '—' }}</span>
          <span class="dash-recent__time-compact">{{ row.compactDate || '—' }}</span>
        </time>
        <span class="dash-recent__tokens st-num">{{ row.tokens }} {{ t('dashboard.tokens') }}</span>
        <span class="dash-recent__cost st-num">
          <span :title="c('usercore.actual')"><span class="sr-only">{{ c('usercore.actual') }} </span>${{ row.actualCost }}</span>
          <span class="dash-recent__cost-secondary">
            <span class="dash-recent__cost-separator" aria-hidden="true">/</span>
            <span class="dash-recent__cost-standard" :title="c('usercore.standard')"><span class="sr-only">{{ c('usercore.standard') }} </span>${{ row.standardCost }}</span>
          </span>
        </span>
      </li>
    </ul>
  </article>
</template>

<style scoped>
.dash-recent {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  min-height: 0;
  container-type: inline-size;
}

.dash-recent__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  min-height: 41px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--st-line);
}

.dash-recent__all {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--st-brand-text);
  font-size: 0.8rem;
  text-decoration: none;
}

.dash-recent__all:hover { text-decoration: underline; }
.dash-recent__all:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }

.dash-recent__list,
.dash-recent__skeleton {
  display: grid;
  align-content: start;
  gap: 5px 10px;
}

.dash-recent__list {
  /* 让费用的 sr-only 标签随列表裁切，避免延长文档的滚动范围。 */
  position: relative;
  grid-template-columns: 28px minmax(0, 1fr) max-content max-content max-content;
  min-height: 0;
  max-block-size: 17rem;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.dash-recent__list:focus-visible { outline: 2px solid var(--st-brand-text); outline-offset: 2px; }

.dash-recent__row {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  align-items: center;
  min-height: 42px;
  padding: 5px 8px;
  border-radius: var(--st-r-md);
  background: var(--st-bg-soft);
}

.dash-recent__icon {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: var(--st-r-sm);
  background: var(--st-bg);
}

.dash-recent__icon :deep(path[fill='#000000']) { fill: var(--st-ink); }

.dash-recent__model {
  overflow: hidden;
  color: var(--st-ink);
  font-size: 0.85rem;
  font-weight: 550;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dash-recent__time,
.dash-recent__tokens,
.dash-recent__cost-standard {
  color: var(--st-ink-2);
  font-size: 0.74rem;
  font-weight: 400;
}

.dash-recent__time-compact { display: none; }
.dash-recent__tokens { text-align: end; }

.dash-recent__cost {
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: 4px;
  color: var(--st-brand-text);
  font-size: 0.82rem;
  font-weight: 600;
  white-space: nowrap;
}

.dash-recent__cost-secondary { display: inline-flex; align-items: baseline; gap: 4px; }
.dash-recent__cost-separator { color: var(--st-ink-3); font-weight: 400; }
.dash-recent__skeleton-row { height: 42px; }

.dash-recent__state {
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 18px 8px;
  color: var(--st-ink-2);
  font-size: 0.82rem;
  text-align: center;
}

.dash-recent__state-title { color: var(--st-ink); font-size: 0.9rem; font-weight: 600; }
.dash-recent__error { color: var(--st-danger); }

@container (max-width: 35rem) {
  .dash-recent__list {
    grid-template-columns: 28px minmax(0, 1fr) fit-content(50%);
    grid-auto-rows: max-content;
    column-gap: 8px;
  }
  .dash-recent__row {
    grid-template-rows: min-content min-content;
    align-items: start;
    line-height: 1.4;
    align-content: center;
    row-gap: 2px;
    min-height: 52px;
    padding: 7px 8px;
  }
  .dash-recent__icon { grid-area: 1 / 1 / 3 / 2; align-self: center; }
  .dash-recent__model { grid-area: 1 / 2; }
  .dash-recent__cost { grid-area: 1 / 3; flex-wrap: wrap; gap: 0 4px; }
  .dash-recent__time { grid-area: 2 / 2; }
  .dash-recent__tokens { grid-area: 2 / 3; }
  .dash-recent__time, .dash-recent__tokens { overflow-wrap: anywhere; }
  .dash-recent__time-full { display: none; }
  .dash-recent__time-compact { display: inline; }
  .dash-recent__skeleton-row { height: 52px; }
}
</style>