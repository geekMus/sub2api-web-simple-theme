<template>
  <PopoverRoot :open="open" @update:open="(v) => (open = v)">
    <PopoverTrigger as-child>
      <button
        type="button"
        class="ulog-info"
        :aria-label="t('usage.costDetails')"
        @mouseenter="showOnHover"
        @mouseleave="hideOnHover"
        @blur="hideOnHover"
      >
        <Icon name="infoCircle" size="xs" :stroke-width="3" aria-hidden="true" />
      </button>
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        class="ulog-pop ulog-pop--cost"
        side="top"
        :side-offset="8"
        align="end"
        :collision-padding="10"
        @mouseenter="cancelHide"
        @mouseleave="hideSoon"
        @open-auto-focus.prevent
      >
        <p class="ulog-pop__title">{{ t('usage.costDetails') }}</p>

        <!-- 各项费用 -->
        <dl class="ulog-pop__rows">
          <div v-for="row in costRows" :key="row.key" class="ulog-pop__row">
            <dt>{{ row.label }}</dt>
            <dd class="st-num">{{ row.value }}</dd>
          </div>
        </dl>

        <!-- 单价（仅按 token 计费时展示） -->
        <dl v-if="priceRows.length" class="ulog-pop__rows ulog-pop__rows--sep">
          <div v-for="row in priceRows" :key="row.key" class="ulog-pop__row">
            <dt>{{ row.label }}</dt>
            <dd class="st-num ulog-pop__price">{{ row.value }}</dd>
          </div>
        </dl>

        <!-- 档位 / 倍率 / 原始 / 实付 -->
        <dl class="ulog-pop__rows ulog-pop__rows--sep">
          <div v-if="serviceTier" class="ulog-pop__row">
            <dt>{{ t('usage.serviceTier') }}</dt>
            <dd class="ulog-pop__tier">{{ serviceTier }}</dd>
          </div>
          <div v-if="hasMultiplier" class="ulog-pop__row">
            <dt>{{ t('usage.rateMultiplier') }}</dt>
            <dd class="st-num ulog-pop__mult">{{ multiplierText }}</dd>
          </div>
          <div class="ulog-pop__row">
            <dt>{{ t('usage.original') }}</dt>
            <dd class="st-num">{{ money(log.total_cost, 8) }}</dd>
          </div>
          <div class="ulog-pop__row">
            <dt>{{ t('usage.userBilled') }}</dt>
            <dd class="st-num ulog-pop__actual">{{ money(log.actual_cost, 8) }}</dd>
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
import { isImageUsage } from '@/utils/billingMode'
import { formatTokenPricePerMillion } from '@/utils/usagePricing'
import { textInputTokens, textOutputTokens } from '@/utils/imageUsage'

const props = defineProps<{ log: UsageLog }>()
const { t } = useI18n()

/* 与 Token 明细一致：悬浮即展开，移开短暂延迟后收起。 */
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

/** 与表格里的金额格式保持一致 */
function money(value: number | null | undefined, digits: number): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return '$' + value.toFixed(digits)
}

const costRows = computed(() => {
  const log = props.log
  const list = [
    { key: 'input', label: t('admin.usage.inputCost'), value: log.input_cost },
    { key: 'output', label: t('admin.usage.outputCost'), value: log.output_cost },
    { key: 'cache-read', label: t('admin.usage.cacheReadCost'), value: log.cache_read_cost },
    { key: 'cache-write', label: t('admin.usage.cacheCreationCost'), value: log.cache_creation_cost },
    { key: 'image-input', label: t('usage.imageInputCost'), value: log.image_input_cost ?? 0 },
    { key: 'image-output', label: t('usage.imageOutputCost'), value: log.image_output_cost ?? 0 },
  ]
  return list
    .filter((row) => Number(row.value) > 0)
    .map((row) => ({ ...row, value: money(Number(row.value), 8) }))
})

/** 单价只在按 token 计费时才有意义 */
const priceRows = computed(() => {
  const log = props.log
  if (isImageUsage(log)) return []
  const rows: Array<{ key: string; label: string; value: string }> = []
  const inputTokens = textInputTokens(log)
  if (inputTokens > 0 && log.input_cost > 0) {
    rows.push({
      key: 'input-price',
      label: t('usage.inputTokenPrice'),
      value: formatTokenPricePerMillion(log.input_cost, inputTokens) + ' ' + t('usage.perMillionTokens'),
    })
  }
  const outputTokens = textOutputTokens(log)
  if (outputTokens > 0 && log.output_cost > 0) {
    rows.push({
      key: 'output-price',
      label: t('usage.outputTokenPrice'),
      value: formatTokenPricePerMillion(log.output_cost, outputTokens) + ' ' + t('usage.perMillionTokens'),
    })
  }
  return rows
})

const serviceTier = computed(() => {
  const tier = props.log.service_tier
  if (!tier) return ''
  const key = 'usage.serviceTier' + tier.charAt(0).toUpperCase() + tier.slice(1).toLowerCase()
  const translated = t(key)
  // 没有对应翻译时直接显示原始值，避免露出 key
  return translated === key ? tier : translated
})

const hasMultiplier = computed(
  () => Number.isFinite(props.log.rate_multiplier) && props.log.rate_multiplier !== 1
)
const multiplierText = computed(() => props.log.rate_multiplier.toFixed(2) + 'x')
</script>
