<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { onClickOutside } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import Icon from '@/theme/components/icons/Icon.vue'
import { formatCurrency } from '@/utils/format'

const { available, frozen = 0 } = defineProps<{ available: number; frozen?: number }>()
const { t } = useI18n()
const balance = useTemplateRef<HTMLDetailsElement>('balance')

function close() {
  if (balance.value) balance.value.open = false
}

function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget
  if (!(next instanceof Node) || !balance.value?.contains(next)) close()
}

function onEscape(event: KeyboardEvent) {
  if (!balance.value?.open) return
  event.stopPropagation()
  close()
}

onClickOutside(balance, close)
</script>

<template>
  <details ref="balance" class="cb" @focusout="onFocusOut" @keydown.esc="onEscape">
    <summary class="cb__trigger" :aria-label="t('common.availableBalance') + ' ' + formatCurrency(available)">
      <Icon class="cb__icon" name="creditCard" size="sm" aria-hidden="true" />
      <span class="cb__label">{{ t('common.balance') }}</span>
      <span class="cb__amount st-num">{{ formatCurrency(available) }}</span>
      <Icon class="cb__chevron" name="chevronDown" size="xs" aria-hidden="true" />
    </summary>
    <dl class="cb__details">
      <div class="cb__row">
        <dt>{{ t('common.availableBalance') }}</dt>
        <dd class="st-num">{{ formatCurrency(available) }}</dd>
      </div>
      <div class="cb__row">
        <dt>{{ t('common.frozenBalance') }}</dt>
        <dd class="st-num">{{ formatCurrency(frozen) }}</dd>
      </div>
      <div class="cb__row cb__row--total">
        <dt>{{ t('common.totalBalance') }}</dt>
        <dd class="st-num">{{ formatCurrency(available + frozen) }}</dd>
      </div>
    </dl>
  </details>
</template>

<style scoped>
.cb { position: relative; min-width: 0; max-width: 196px; }
.cb__trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  height: var(--cc-top-block-height);
  padding: 0 12px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-1);
  color: var(--st-ink);
  font-size: 0.82rem;
  cursor: pointer;
  list-style: none;
  white-space: nowrap;
}
.cb__trigger::-webkit-details-marker { display: none; }
.cb__trigger:hover,
.cb[open] .cb__trigger { border-color: var(--st-line-2); background: var(--st-bg-soft); }
.cb__trigger:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.cb__icon { flex: none; color: var(--st-brand-text); }
.cb__label, .cb__chevron { flex: none; color: var(--st-ink-2); }
.cb[open] .cb__chevron { transform: rotate(180deg); }
.cb:not([open]) .cb__details { display: none; }
.cb__amount { overflow: hidden; font-weight: 650; text-overflow: ellipsis; }
.cb__details {
  position: absolute;
  z-index: 85;
  inset-block-start: calc(100% + 8px);
  inset-inline-end: 0;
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
