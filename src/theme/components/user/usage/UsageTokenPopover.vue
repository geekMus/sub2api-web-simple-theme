<template>
  <PopoverRoot :open="open" @update:open="(v) => (open = v)">
    <PopoverTrigger as-child>
      <button
        type="button"
        class="ulog-info"
        :aria-label="t('usage.tokenDetails')"
        @mouseenter="showOnHover"
        @mouseleave="hideOnHover"
        @blur="hideOnHover"
      >
        <Icon name="infoCircle" size="xs" :stroke-width="3" aria-hidden="true" />
      </button>
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        class="ulog-pop"
        side="top"
        :side-offset="8"
        align="end"
        :collision-padding="10"
        @mouseenter="cancelHide"
        @mouseleave="hideSoon"
        @open-auto-focus.prevent
      >
        <p class="ulog-pop__title">{{ t('usage.tokenDetails') }}</p>
        <dl class="ulog-pop__rows">
          <div v-for="row in rows" :key="row.key" class="ulog-pop__row">
            <dt>{{ row.label }}</dt>
            <dd class="st-num">{{ row.value }}</dd>
          </div>
        </dl>
        <dl class="ulog-pop__rows ulog-pop__rows--total">
          <div class="ulog-pop__row">
            <dt>{{ t('usage.totalTokens') }}</dt>
            <dd class="st-num ulog-pop__strong">{{ n(total) }}</dd>
          </div>
        </dl>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import type { UsageLog } from '@/types'
import Icon from '@/theme/components/icons/Icon.vue'
import { textInputTokens, textOutputTokens } from '@/utils/imageUsage'

const props = defineProps<{ log: UsageLog }>()
const { t, n } = useI18n()

/* 悬浮即展开，点击也能固定；移开一小段时间后收起，
   给「从图标移到弹层」留出过渡时间，避免闪断。 */
const open = ref(false)
let hideTimer: ReturnType<typeof setTimeout> | null = null

function cancelHide() {
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
}
function show() {
  cancelHide()
  open.value = true
}
function hideSoon() {
  cancelHide()
  hideTimer = setTimeout(() => {
    open.value = false
    hideTimer = null
  }, 120)
}

/**
 * 触摸设备没有真正的 hover：移动端点一次会先合成 mouseenter + focus，再派发 click。
 * 若在 hover / focus 里就把面板打开，紧接着 click 又被 trigger 切换掉 ——
 * 第一次点击只会闪一下、要再点一次才显示（实测事件序列就是
 * mouseenter…focus…click，点两次才 open）。
 * 所以只在真正支持 hover 的设备上接 hover 与失焦收起；
 * 键盘用户按 Enter / Space 走的是 click，依然能打开。
 */
const hoverCapable =
  typeof window === 'undefined' || typeof window.matchMedia !== 'function'
    ? true
    : window.matchMedia('(hover: hover)').matches

function showOnHover(): void {
  if (hoverCapable) show()
}

function hideOnHover(): void {
  if (hoverCapable) hideSoon()
}
onBeforeUnmount(cancelHide)

/** 明细行：只展示有值的项，避免一堆 0 */
const rows = computed(() => {
  const log = props.log
  const list = [
    { key: 'input', label: t('admin.usage.inputTokens'), value: textInputTokens(log) },
    { key: 'output', label: t('admin.usage.outputTokens'), value: textOutputTokens(log) },
    { key: 'cache-read', label: t('admin.usage.cacheReadTokens'), value: log.cache_read_tokens },
    { key: 'cache-write', label: t('admin.usage.cacheCreationTokens'), value: log.cache_creation_tokens },
    { key: 'image-input', label: t('usage.imageInputTokens'), value: log.image_input_tokens ?? 0 },
    { key: 'image-output', label: t('usage.imageOutputTokens'), value: log.image_output_tokens ?? 0 },
  ]
  return list.filter((row) => row.value > 0).map((row) => ({ ...row, value: n(row.value) }))
})

const total = computed(() => {
  const log = props.log
  return (
    textInputTokens(log) +
    textOutputTokens(log) +
    (log.cache_read_tokens ?? 0) +
    (log.cache_creation_tokens ?? 0) +
    (log.image_input_tokens ?? 0) +
    (log.image_output_tokens ?? 0)
  )
})
</script>
