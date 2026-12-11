<template>
  <svg
    v-if="iconInfo"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
    fill="currentColor"
    fill-rule="evenodd"
    aria-hidden="true"
    :class="{ 'st-brand-icon--on-dark': useLightIconInDark }"
    :style="brandStyle"
  >
    <path
      v-for="(p, idx) in iconInfo.paths"
      :key="idx"
      :d="p"
      :fill="pathFill"
    />
  </svg>
  <span
    v-else
    class="inline-flex items-center justify-center font-bold text-ui-2"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.5)}px` }"
  >
    {{ fallbackText }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Provider } from '@/api/admin/channelMonitor'
import { getProviderIcon, needsLightIconInDark } from './providerIcons'

const props = withDefaults(defineProps<{
  provider: Provider | string
  size?: number
  /** 按供应商品牌色渲染；默认关闭，保持 currentColor 单色 */
  brand?: boolean
}>(), {
  size: 20,
  brand: false,
})

const iconInfo = computed(() => getProviderIcon(props.provider))

const brandColor = computed(() => (props.brand ? iconInfo.value?.color : undefined))

/** 与 ModelIcon 共用同一套暗色提亮判定与 CSS 规则 */
const useLightIconInDark = computed(() => needsLightIconInDark(brandColor.value))

const brandStyle = computed(() =>
  brandColor.value ? { '--st-brand-icon-color': brandColor.value } : undefined,
)

const pathFill = computed(() => (brandColor.value ? 'var(--st-brand-icon-color)' : 'currentColor'))

const fallbackText = computed(() =>
  (props.provider || '?').charAt(0).toUpperCase()
)
</script>