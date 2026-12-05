<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import PlatformIcon from '@/theme/components/common/PlatformIcon.vue'
import { platformAccentColor } from '@/utils/platformColors'
import type { GroupPlatform } from '@/types'

interface PlatformFilterOption {
  value: string
  label: string
  count: number
  enabled: boolean
  icon?: GroupPlatform
}

interface GroupFilterOption {
  id: number
  name: string
  count: number
  enabled: boolean
  platform: GroupPlatform
}

const props = defineProps<{
  platformFilter: string
  groupFilter: number | 'all'
  platformAllCount: number
  groupAllCount: number
  platformOptions: PlatformFilterOption[]
  groupOptions: GroupFilterOption[]
}>()

const emit = defineEmits<{
  (e: 'update:platformFilter', value: string): void
  (e: 'update:groupFilter', value: number | 'all'): void
}>()

const { locale } = useI18n()
const isZh = computed(() => String((locale as unknown as { value?: unknown })?.value ?? locale ?? '').toLowerCase().startsWith('zh'))
function lc(zh: string, en: string): string {
  return isZh.value ? zh : en
}

function accent(option: GroupFilterOption): string {
  return platformAccentColor(option.platform)
}
</script>

<template>
  <div class="chf">
    <div class="chf__block">
      <span class="chf__label">{{ lc('平台', 'Platform') }}</span>
      <div class="chf__options">
        <button
          type="button"
          class="chf__chip"
          :class="{ 'is-on': props.platformFilter === 'all' }"
          @click="emit('update:platformFilter', 'all')"
        >
          {{ lc('全部', 'All') }}
          <b class="st-num">{{ props.platformAllCount }}</b>
        </button>
        <button
          v-for="option in props.platformOptions"
          :key="`platform-${option.value}`"
          type="button"
          class="chf__chip"
          :class="{ 'is-on': props.platformFilter === option.value }"
          :disabled="!option.enabled"
          @click="emit('update:platformFilter', option.value)"
        >
          <span v-if="option.value === 'domestic'" class="chf__glyph" aria-hidden="true">国</span>
          <PlatformIcon v-else-if="option.icon" :platform="option.icon" size="xs" />
          {{ option.label }}
          <b class="st-num">{{ option.count }}</b>
        </button>
      </div>
    </div>

    <div class="chf__block">
      <span class="chf__label">{{ lc('分组', 'Group') }}</span>
      <div class="chf__options chf__options--stack">
        <button
          type="button"
          class="chf__chip chf__chip--wide"
          :class="{ 'is-on': props.groupFilter === 'all' }"
          @click="emit('update:groupFilter', 'all')"
        >
          <span class="chf__dot chf__dot--all" aria-hidden="true"></span>
          {{ lc('全部分组', 'All groups') }}
          <b class="st-num">{{ props.groupAllCount }}</b>
        </button>
        <button
          v-for="option in props.groupOptions"
          :key="`group-${option.id}`"
          type="button"
          class="chf__chip chf__chip--wide"
          :class="{ 'is-on': props.groupFilter === option.id }"
          :style="{ '--chip-accent': accent(option) }"
          :disabled="!option.enabled"
          :title="option.name"
          @click="emit('update:groupFilter', option.id)"
        >
          <span class="chf__dot" aria-hidden="true"></span>
          <span class="chf__name">{{ option.name }}</span>
          <b class="st-num">{{ option.count }}</b>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chf { display: flex; flex-direction: column; gap: 17px; min-height: 0; }
.chf__block { display: flex; flex-direction: column; gap: 8px; min-height: 0; }
.chf__label {
  color: var(--st-ink-3);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.11em;
  text-transform: uppercase;
}
.chf__options { display: flex; flex-wrap: wrap; gap: 5px; }
.chf__options--stack { flex-direction: column; flex-wrap: nowrap; max-height: 230px; overflow-y: auto; padding-right: 2px; }
.chf__chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  min-height: 28px;
  padding: 4px 8px;
  border: 1px solid var(--st-line);
  border-radius: 8px;
  background: var(--st-bg);
  color: var(--st-ink-2);
  font-family: inherit;
  font-size: 0.74rem;
  line-height: 1.2;
  text-align: left;
  cursor: pointer;
  transition: border-color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.chf__chip b { color: var(--st-ink-3); font-size: 0.66rem; font-weight: 600; }
.chf__chip:hover { border-color: var(--st-line-2); background: var(--st-bg-soft); }
.chf__chip.is-on {
  border-color: color-mix(in srgb, var(--st-brand) 52%, var(--st-line));
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
}
.chf__chip.is-on b { color: var(--st-brand-text); }
.chf__chip:disabled { opacity: 0.34; cursor: not-allowed; }
.chf__chip:disabled:hover { background: var(--st-bg); border-color: var(--st-line); }
.chf__glyph {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--st-brand) 24%, transparent);
  color: var(--st-brand-text);
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
}
.chf__chip--wide { justify-content: flex-start; width: 100%; }
.chf__chip--wide b { margin-inline-start: auto; }
.chf__dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--chip-accent, var(--st-brand));
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--chip-accent, var(--st-brand)) 16%, transparent);
}
.chf__dot--all { background: var(--st-ink-3); box-shadow: none; }
.chf__name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
</style>
