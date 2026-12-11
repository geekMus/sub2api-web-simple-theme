<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import Icon from '@/theme/components/icons/Icon.vue'
import { formatCurrency } from '@/utils/format'

const props = defineProps<{ available?: number; frozen?: number }>()
const { t } = useI18n()
const open = ref(false)

const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

/** 登录态恢复阶段 user.balance 可能尚未就绪：用占位符，不显示错误的 $0.00 */
const availableText = computed(() => (isAmount(props.available) ? formatCurrency(props.available) : '—'))
const frozenText = computed(() => (isAmount(props.frozen) ? formatCurrency(props.frozen) : '—'))
const totalText = computed(() => {
  if (!isAmount(props.available)) {
    return '—'
  }
  return formatCurrency(props.available + (isAmount(props.frozen) ? props.frozen : 0))
})
</script>

<template>
  <PopoverRoot v-model:open="open" :modal="false">
    <PopoverTrigger as-child>
      <button
        type="button"
        class="cb__trigger"
        :class="{ 'cb__trigger--open': open }"
        :aria-label="t('common.availableBalance') + ' ' + availableText"
      >
        <Icon class="cb__icon" name="creditCard" size="sm" aria-hidden="true" />
        <span class="cb__label">{{ t('common.balance') }}</span>
        <span class="cb__amount st-num">{{ availableText }}</span>
        <Icon class="cb__chevron" name="chevronDown" size="xs" aria-hidden="true" />
      </button>
    </PopoverTrigger>

    <PopoverPortal>
      <PopoverContent
        as-child
        align="end"
        :side-offset="8"
        :collision-padding="8"
      >
        <dl class="cb__details" :aria-label="t('common.balance')">
        <div class="cb__row">
          <dt>{{ t('common.availableBalance') }}</dt>
          <dd class="st-num">{{ availableText }}</dd>
        </div>
        <div class="cb__row">
          <dt>{{ t('common.frozenBalance') }}</dt>
          <dd class="st-num">{{ frozenText }}</dd>
        </div>
        <div class="cb__row cb__row--total">
          <dt>{{ t('common.totalBalance') }}</dt>
          <dd class="st-num">{{ totalText }}</dd>
        </div>
        </dl>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<style scoped>
.cb__trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 196px;
  height: var(--cc-top-block-height);
  padding: 0 12px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-1);
  color: var(--st-ink);
  font-family: inherit;
  font-size: 0.82rem;
  cursor: pointer;
  white-space: nowrap;
}
.cb__trigger:hover,
.cb__trigger--open { border-color: var(--st-line-2); background: var(--st-bg-soft); }
.cb__trigger:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.cb__icon { flex: none; color: var(--st-brand-text); }
.cb__label, .cb__chevron { flex: none; color: var(--st-ink-2); }
.cb__chevron { transition: transform var(--st-t-fast) var(--st-ease); }
.cb__trigger--open .cb__chevron { transform: rotate(180deg); }
.cb__amount { overflow: hidden; font-weight: 650; text-overflow: ellipsis; }

.cb__details {
  z-index: 95;
  display: grid;
  gap: 10px;
  width: min(240px, calc(100vw - 32px));
  margin: 0;
  padding: 14px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
  font-size: 0.82rem;
  transform-origin: top right;
}
.cb__details[data-state='open'] { animation: cb-pop-in 140ms var(--st-ease); }
.cb__details[data-state='closed'] { animation: cb-pop-out 90ms ease both; }
@keyframes cb-pop-in {
  from { opacity: 0; transform: translateY(-4px) scale(0.98); }
  to { opacity: 1; transform: none; }
}
@keyframes cb-pop-out {
  from { opacity: 1; }
  to { opacity: 0; transform: translateY(-2px) scale(0.99); }
}
@media (prefers-reduced-motion: reduce) {
  .cb__details[data-state] { animation: none; }
  .cb__chevron { transition: none; }
}
.cb__row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  color: var(--st-ink-2);
}
.cb__row dd { margin: 0; color: var(--st-ink); font-weight: 600; text-align: end; overflow-wrap: anywhere; }
.cb__row dt { flex-shrink: 0; }
.cb__row--total { padding-top: 10px; border-top: 1px solid var(--st-line); }
</style>
