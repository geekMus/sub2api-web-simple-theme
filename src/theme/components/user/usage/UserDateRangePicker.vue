<script setup lang="ts">
import { parseDate } from '@internationalized/date'
import {
  PopoverClose,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
  RangeCalendarCell,
  RangeCalendarCellTrigger,
  RangeCalendarGrid,
  RangeCalendarGridBody,
  RangeCalendarGridHead,
  RangeCalendarGridRow,
  RangeCalendarHeadCell,
  RangeCalendarHeader,
  RangeCalendarHeading,
  RangeCalendarNext,
  RangeCalendarPrev,
  RangeCalendarRoot,
  type DateRange,
} from 'reka-ui'
import { computed, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from '@/theme/components/icons/Icon.vue'
import { clampUsageDateRange, getUsageDateBounds, isUsageRangeWithinBounds, type UsageDateRange } from './usageDateRange'

const props = defineProps<UsageDateRange & { active: boolean }>()
const emit = defineEmits<{ change: [range: UsageDateRange] }>()

const { locale } = useI18n()
const isZh = computed(() => locale.value.toLowerCase().startsWith('zh'))
function lc(zh: string, en: string): string {
  return isZh.value ? zh : en
}

const isOpen = shallowRef(false)
const bounds = shallowRef(getUsageDateBounds())
const draft = shallowRef<DateRange>({ start: undefined, end: undefined })
const minimumDate = computed(() => parseDate(bounds.value.startDate))
const maximumDate = computed(() => parseDate(bounds.value.endDate))
const draftStart = computed(() => draft.value.start?.toString())
const draftEnd = computed(() => draft.value.end?.toString())
const draftRange = computed<UsageDateRange | undefined>(() => {
  if (!draftStart.value || !draftEnd.value) return undefined
  return { startDate: draftStart.value, endDate: draftEnd.value }
})
const isValidRange = computed(() => !!draftRange.value && isUsageRangeWithinBounds(draftRange.value, bounds.value))
const displayValue = computed(() => props.startDate === props.endDate
  ? props.startDate
  : props.startDate + ' – ' + props.endDate)

function setOpen(open: boolean) {
  if (open) {
    bounds.value = getUsageDateBounds()
    const selected = clampUsageDateRange(props, bounds.value)
    draft.value = { start: parseDate(selected.startDate), end: parseDate(selected.endDate) }
  }
  isOpen.value = open
}

function focusCalendar(event: Event) {
  event.preventDefault()
  if (!(event.target instanceof HTMLElement)) return
  event.target.querySelector<HTMLElement>('.udr__day[tabindex="0"]')?.focus({ preventScroll: true })
}

function applyCustom() {
  bounds.value = getUsageDateBounds()
  const range = draftRange.value
  if (!range || !isValidRange.value) return
  emit('change', range)
  isOpen.value = false
}
</script>

<template>
  <div class="udr">
    <PopoverRoot :open="isOpen" @update:open="setOpen">
      <PopoverTrigger
        class="st-btn udr__trigger"
        :data-active="active || undefined"
        :aria-label="lc('自定义日期范围', 'Custom date range') + ' ' + displayValue"
      >
        <Icon name="calendar" size="sm" class="udr__icon" aria-hidden="true" />
        <span class="udr__value">{{ displayValue }}</span>
        <Icon name="chevronDown" size="xs" class="udr__chevron" aria-hidden="true" />
      </PopoverTrigger>

      <PopoverPortal>
        <PopoverContent
          class="udr__panel"
          :aria-label="lc('自定义日期范围', 'Custom date range')"
          align="start"
          :side-offset="8"
          :collision-padding="12"
          @open-auto-focus="focusCalendar"
        >
          <div class="udr__dates" aria-live="polite">
            <div class="udr__date">
              <span class="udr__label">{{ lc('开始日期', 'Start date') }}</span>
              <span class="udr__date-value">{{ draftStart ?? '—' }}</span>
            </div>
            <div class="udr__date">
              <span class="udr__label">{{ lc('结束日期', 'End date') }}</span>
              <span class="udr__date-value">{{ draftEnd ?? lc('选择日期', 'Pick a date') }}</span>
            </div>
          </div>

          <div class="udr__body">
          <RangeCalendarRoot
            v-slot="{ grid, weekDays }"
            v-model="draft"
            class="udr__calendar"
            :default-placeholder="draft.end ?? maximumDate"
            :locale="locale"
            :calendar-label="lc('用量日期范围', 'Usage date range')"
            :min-value="minimumDate"
            :max-value="maximumDate"
            weekday-format="short"
            disable-days-outside-current-view
            prevent-deselect
          >
            <RangeCalendarHeader class="udr__month">
              <RangeCalendarPrev class="udr__nav" :aria-label="lc('上个月', 'Previous month')">
                <Icon name="chevronLeft" size="sm" aria-hidden="true" />
              </RangeCalendarPrev>
              <RangeCalendarHeading class="udr__month-label" />
              <RangeCalendarNext class="udr__nav" :aria-label="lc('下个月', 'Next month')">
                <Icon name="chevronRight" size="sm" aria-hidden="true" />
              </RangeCalendarNext>
            </RangeCalendarHeader>

            <RangeCalendarGrid v-for="month in grid" :key="month.value.toString()" class="udr__grid">
              <RangeCalendarGridHead>
                <RangeCalendarGridRow>
                  <RangeCalendarHeadCell v-for="day in weekDays" :key="day" class="udr__weekday">
                    {{ day }}
                  </RangeCalendarHeadCell>
                </RangeCalendarGridRow>
              </RangeCalendarGridHead>
              <RangeCalendarGridBody>
                <RangeCalendarGridRow v-for="week in month.rows" :key="week[0].toString()">
                  <RangeCalendarCell v-for="day in week" :key="day.toString()" :date="day" class="udr__cell">
                    <RangeCalendarCellTrigger :day="day" :month="month.value" class="udr__day" />
                  </RangeCalendarCell>
                </RangeCalendarGridRow>
              </RangeCalendarGridBody>
            </RangeCalendarGrid>
          </RangeCalendarRoot>
          </div>

          <div class="udr__footer">
            <p class="udr__bounds">
              {{ lc('可选日期', 'Available dates') }}
              <span class="udr__value">{{ bounds.startDate }} – {{ bounds.endDate }}</span>
            </p>
            <div class="udr__actions">
              <PopoverClose class="st-btn st-btn--sm st-btn--ghost">{{ lc('取消', 'Cancel') }}</PopoverClose>
              <button type="button" class="st-btn st-btn--sm st-btn--primary" :disabled="!isValidRange" @click="applyCustom">
                {{ lc('应用', 'Apply') }}
              </button>
            </div>
          </div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </div>
</template>

<style scoped>
.udr { display: flex; }
.udr__trigger { height: 36px; padding-inline: 11px; gap: 7px; font-size: 0.78rem; }
.udr__trigger[data-active], .udr__trigger[data-state="open"] {
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
}
.udr__icon, .udr__chevron { flex: none; }
.udr__chevron { color: var(--st-ink-3); }
.udr__trigger[data-state="open"] .udr__chevron { transform: rotate(180deg); }
.udr__value, .udr__date-value, .udr__day { font-variant-numeric: tabular-nums; }

/* Reka renders its content root in a portal, outside this component's scope. */
:global(.udr__panel) {
  z-index: 46;
  display: flex;
  flex-direction: column;
  width: min(320px, calc(100vw - 24px));
  max-height: var(--reka-popover-content-available-height, 100dvh);
  overflow: hidden;
  border: 1px solid var(--st-line-2);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  color: var(--st-ink);
  box-shadow: var(--st-shadow-3);
  font-family: var(--st-font-body);
}
.udr__dates { flex: none; display: grid; grid-template-columns: 1fr 1fr; background: var(--st-bg-soft); border-bottom: 1px solid var(--st-line); }
.udr__date { display: grid; gap: 3px; min-width: 0; padding: 12px 14px; }
.udr__date + .udr__date { border-inline-start: 1px solid var(--st-line); }
.udr__label { color: var(--st-ink-2); font-size: 0.72rem; }
.udr__date-value { color: var(--st-ink); font-size: 0.86rem; font-weight: 600; }

.udr__body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.udr__calendar { padding: 8px 12px 10px; }
.udr__month { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 4px; }
.udr__month-label { font-size: 0.89rem; font-weight: 650; }
.udr__nav {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: var(--st-r-sm);
  color: var(--st-ink-2);
}
.udr__nav:not(:disabled):hover { background: var(--st-bg-soft); color: var(--st-ink); }
.udr__nav:disabled { color: var(--st-ink-3); opacity: 0.45; }
.udr__nav:focus-visible, .udr__day:focus-visible { outline: 2px solid var(--st-brand-text); outline-offset: -2px; }
.udr__grid { width: 100%; table-layout: fixed; border-collapse: collapse; }
.udr__weekday { height: 27px; color: var(--st-ink-2); font-size: 0.71rem; font-weight: 500; text-align: center; }
.udr__cell { padding: 2px 0; }
.udr__day {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 34px;
  font-size: 0.82rem;
  cursor: pointer;
  user-select: none;
}
.udr__day[data-highlighted], .udr__day[data-selected] { background: var(--st-brand-soft); color: var(--st-brand-text); }
.udr__day[data-highlighted-start], .udr__day[data-selection-start] { border-start-start-radius: var(--st-r-sm); border-end-start-radius: var(--st-r-sm); }
.udr__day[data-highlighted-end], .udr__day[data-selection-end] { border-start-end-radius: var(--st-r-sm); border-end-end-radius: var(--st-r-sm); }
.udr__day[data-selection-start], .udr__day[data-selection-end] { background: var(--st-brand); color: var(--st-brand-ink); font-weight: 650; }
.udr__day[data-selected]:focus-visible { outline-color: var(--st-ink); }
.udr__day:is([data-selection-start], [data-selection-end]):focus-visible { outline-color: var(--st-brand-ink); }
.udr__day:not([data-disabled], [data-highlighted], [data-selected]):hover { border-radius: var(--st-r-sm); background: var(--st-bg-soft); }
.udr__day[data-disabled] { color: var(--st-ink-3); opacity: 0.52; cursor: default; }
.udr__day[data-outside-view] { visibility: hidden; }
.udr__day[data-today]::after {
  content: '';
  position: absolute;
  bottom: 4px;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: currentColor;
}

.udr__footer { display: grid; gap: 9px; border-top: 1px solid var(--st-line); padding: 10px 12px 12px; }
.udr__bounds { display: flex; flex-wrap: wrap; gap: 4px 8px; margin: 0; color: var(--st-ink-2); font-size: 0.72rem; }
.udr__actions { display: flex; justify-content: flex-end; gap: 6px; }

@media (max-width: 639px) {
  .udr__trigger { width: 100%; justify-content: flex-start; }
  .udr__chevron { margin-inline-start: auto; }
  .udr__trigger, .udr__nav, .udr__actions .st-btn { min-height: 44px; }
  .udr__day { min-height: 38px; }
}
</style>
