<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuRoot, DropdownMenuTrigger } from 'reka-ui'
import { setLocale, availableLocales } from '@/i18n'

withDefaults(defineProps<{ block?: boolean }>(), { block: false })

const { locale } = useI18n()
const switching = shallowRef(false)
const open = shallowRef(false)
const currentLocaleCode = computed(() => locale.value || 'zh')
const currentName = computed(() => availableLocales.find(item => item.code === currentLocaleCode.value)?.name ?? '中文')
const label = computed(() => (currentLocaleCode.value === 'zh' ? '切换语言' : 'Switch language'))

async function select(code: string) {
  if (switching.value) return
  if (code === currentLocaleCode.value) {
    open.value = false
    return
  }
  switching.value = true
  try {
    await setLocale(code)
  } finally {
    switching.value = false
    open.value = false
  }
}
</script>

<template>
  <div class="ls" :class="{ 'ls--open': open, 'ls--block': block }">
    <DropdownMenuRoot v-model:open="open" :modal="false">
      <DropdownMenuTrigger
        class="ls__trigger"
        :aria-label="label"
        :title="label"
        :disabled="switching"
        @click.stop
      >
        <svg class="ls__ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 5.5h8" />
          <path d="M8 3.5v2" />
          <path d="M5.5 5.5c.6 3.2 2.8 5.9 5.8 7.4" />
          <path d="M10.5 5.5c-.6 3.2-2.8 5.9-5.8 7.4" />
          <path d="M12.5 20.5l3.8-9.5 3.8 9.5" />
          <path d="M13.8 17.2h5.6" />
        </svg>
        <span class="ls__cur">{{ currentName }}</span>
        <svg class="ls__chev" viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M5.5 7.5l4.5 4.5 4.5-4.5" />
        </svg>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        as-child
        align="end"
        :side-offset="8"
        :collision-padding="12"
        position-strategy="fixed"
        loop
        @click.stop
      >
        <div class="ls__menu">
          <DropdownMenuRadioGroup :model-value="currentLocaleCode">
            <DropdownMenuRadioItem
              v-for="item in availableLocales"
              :key="item.code"
              as="button"
              type="button"
              class="ls__opt"
              :class="{ 'ls__opt--on': item.code === currentLocaleCode }"
              :value="item.code"
              :disabled="switching"
              @select.prevent="select(item.code)"
            >
              <span class="ls__opt-name">{{ item.name }}</span>
              <svg v-if="item.code === currentLocaleCode" class="ls__check" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 8.5l3.2 3L13 4.5" />
              </svg>
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </div>
      </DropdownMenuContent>
    </DropdownMenuRoot>
  </div>
</template>

<style scoped>
.ls { position: relative; display: inline-flex; }

/* ---- 触发按钮：图标 + 当前语言 + 小箭头，胶囊形态 ---- */
.ls__trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 9px 0 8px;
  border: 1px solid var(--st-line);
  border-radius: 999px;
  background: var(--st-bg-sink);
  color: var(--st-ink-2);
  font-family: inherit;
  font-size: 0.76rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease);
}
.ls__trigger:hover { color: var(--st-ink); border-color: var(--st-line-2); }
.ls__trigger:disabled { opacity: 0.6; cursor: default; }
.ls__trigger:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.ls--open .ls__trigger { color: var(--st-ink); border-color: var(--st-line-2); background: var(--st-bg); }
.ls--open .ls__chev { transform: rotate(180deg); }
.ls__ico { flex: none; }
.ls__cur { line-height: 1; }
.ls__chev { flex: none; color: var(--st-ink-3); transition: transform var(--st-t) var(--st-ease); }

/* 块级形态：撑满一行，下拉与触发器同宽，避免错位与溢出 */
.ls--block { display: flex; width: 100%; }
.ls--block .ls__trigger { flex: 1 1 auto; width: 100%; height: 40px; justify-content: space-between; padding-inline: 12px; border-radius: 10px; font-size: 0.86rem; }

/* ---- 下拉菜单 ---- */
:global(.ls__menu) {
  z-index: 70;
  min-width: var(--reka-dropdown-menu-trigger-width, 148px);
  max-height: min(70dvh, var(--reka-dropdown-menu-content-available-height, 70dvh));
  overflow-y: auto;
  outline: none;
  user-select: none;
  margin: 0;
  padding: 5px;
  list-style: none;
  border: 1px solid var(--st-line);
  border-radius: 12px;
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
}
:global(.ls--block .ls__menu) { width: var(--reka-dropdown-menu-trigger-width); }
.ls__opt {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-height: 34px;
  padding: 7px 10px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--st-ink-2);
  font-family: inherit;
  font-size: 0.84rem;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.ls__opt:hover, .ls__opt[data-highlighted] { background: var(--st-bg-soft); color: var(--st-ink); }
.ls__opt--on { color: var(--st-ink); font-weight: 600; }
.ls__check { flex: none; color: var(--st-brand-text); }

:global(.ls__menu[data-state='open']) { animation: ls-open 180ms cubic-bezier(0.16, 1, 0.3, 1); }
:global(.ls__menu[data-state='closed']) { animation: ls-close 110ms ease both; }
@keyframes ls-open { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }
@keyframes ls-close { to { opacity: 0; transform: translateY(-3px) scale(0.99); } }

@media (prefers-reduced-motion: reduce) {
  :global(.ls__menu[data-state]) { animation: none; }
  .ls__chev { transition: none; }
}
</style>
