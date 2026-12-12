<template>
  <UserShell>
    <section class="st-section--tight ch">
      <div class="st-shell ch__layout">
        <aside class="ch__filters st-card">
          <div class="flex items-start justify-between gap-2.5">
            <div class="ch__filters-copy">
              <span class="ch__filters-title">{{ lc('筛选', 'Filters') }}</span>
              <span class="ch__filters-sub">{{ lc('按平台和分组筛选渠道', 'Narrow channels by platform and group') }}</span>
            </div>
            <button v-if="hasActiveFilters" type="button" class="ch__reset" @click="resetFilters">
              <Icon name="refresh" size="xs" aria-hidden="true" />
              {{ lc('重置', 'Reset') }}
            </button>
          </div>

          <ChannelFilterFields
            :platform-filter="platformFilter"
            :group-filter="groupFilter"
            class="ch__filters-body"
            @update:platform-filter="selectPlatform"
            @update:group-filter="selectGroup"
            :platform-all-count="platformAllCount"
            :group-all-count="groupAllCount"
            :platform-options="platformOptions"
            :group-options="groupOptions"
          />
        </aside>

        <div class="ch__main">
          <header class="ch__toolbar">
            <div class="flex flex-col gap-0.5">
              <span class="ch__count st-num" aria-live="polite">
                {{ filteredCards.length === 1
                  ? lc('1 个结果', '1 result')
                  : lc(`${filteredCards.length} 个结果`, `${filteredCards.length} results`) }}
              </span>
              <span class="ch__hint">{{ lc('悬停或点击模型，查看原价与分组价', 'Hover or click a model to compare list price with your group price') }}</span>
            </div>
            <div class="ch__tools">
              <label class="ch__search">
                <Icon name="search" size="sm" aria-hidden="true" />
                <input
                  v-model="searchQuery"
                  type="search"
                  :aria-label="t('availableChannels.searchPlaceholder')"
                  :placeholder="t('availableChannels.searchPlaceholder')"
                />
              </label>
              <button
                type="button"
                class="st-btn st-btn--quiet ch__refresh"
                :disabled="loading"
                :aria-label="c('ch.refresh')"
                :title="c('ch.refresh')"
                @click="loadChannels"
              >
                <Icon name="refresh" size="sm" :class="{ 'ch__spin': loading }" aria-hidden="true" />
              </button>
              <PopoverRoot v-model:open="filtersOpen">
                <PopoverTrigger as-child>
                  <button type="button" class="st-btn st-btn--quiet ch__filters-toggle">
                    <Icon name="filter" size="sm" aria-hidden="true" />
                    {{ lc('筛选', 'Filters') }}
                  </button>
                </PopoverTrigger>
                <PopoverPortal>
                  <PopoverContent class="ch-filter-popover" align="end" :side-offset="8" :collision-padding="12">
                    <div class="flex items-start justify-between gap-2.5">
                      <div class="ch-filter-popover__copy">
                        <span class="ch-filter-popover__title">{{ lc('筛选', 'Filters') }}</span>
                        <span class="ch-filter-popover__sub">{{ lc('按平台和分组筛选渠道', 'Narrow channels by platform and group') }}</span>
                      </div>
                      <PopoverClose as-child>
                        <button type="button" class="ch-filter-popover__close" :aria-label="lc('关闭筛选', 'Close filters')">
                          <Icon name="x" size="sm" aria-hidden="true" />
                        </button>
                      </PopoverClose>
                    </div>
                    <div class="ch-filter-popover__body">
                      <ChannelFilterFields
                        :platform-filter="platformFilter"
                        :group-filter="groupFilter"
                        @update:platform-filter="selectPlatform"
                        @update:group-filter="selectGroup"
                        :platform-all-count="platformAllCount"
                        :group-all-count="groupAllCount"
                        :platform-options="platformOptions"
                        :group-options="groupOptions"
                      />
                    </div>
                    <div v-if="hasActiveFilters" class="flex items-center justify-end gap-2 pt-0.5">
                      <button type="button" class="st-btn st-btn--quiet st-btn--sm" @click="resetFilters">
                        <Icon name="refresh" size="xs" aria-hidden="true" />
                        {{ lc('重置', 'Reset') }}
                      </button>
                    </div>
                  </PopoverContent>
                </PopoverPortal>
              </PopoverRoot>
            </div>
          </header>

          <div v-if="loadError" class="ch__state st-card st-card--pad" role="alert">
            <Icon name="exclamationCircle" size="lg" aria-hidden="true" />
            <p>{{ c('ch.loadFailed') }}</p>
            <button type="button" class="st-btn st-btn--primary st-btn--sm" @click="loadChannels">
              {{ c('action.retry') }}
            </button>
          </div>

          <div v-else-if="showSkeleton" class="ch__grid" aria-busy="true">
            <article v-for="i in 6" :key="`ch-skeleton-${i}`" class="st-card ch-card ch-card--sk st-skeleton-delay" aria-hidden="true">
              <span class="ch-card__head">
                <span class="st-skeleton ch-card__icon"></span>
                <span class="ch-card__title">
                  <span class="st-skeleton ch__skel ch__skel--title"></span>
                  <span class="st-skeleton ch__skel ch__skel--desc"></span>
                </span>
                <span class="st-skeleton ch__skel ch__skel--badge"></span>
              </span>
              <span class="st-skeleton ch__skel w-full h-7"></span>
              <span class="st-skeleton ch__skel w-full h-16"></span>
            </article>
          </div>

          <div v-else-if="filteredCards.length" class="ch__grid">
            <article v-for="card in filteredCards" :key="card.key" class="st-card ch-card">
              <header class="ch-card__head">
                <span class="ch-card__icon" :style="{ '--accent': platformAccentColor(displayPlatform(card.section)) }">
                  <span v-if="displayPlatform(card.section) === 'domestic'" class="ch-card__domestic-mark" aria-hidden="true">国</span>
                  <PlatformIcon v-else :platform="displayPlatform(card.section) as GroupPlatform" size="sm" />
                </span>
                <div class="ch-card__title">
                  <span class="ch-card__name-line">
                    <h2 :title="card.channel.name">{{ card.channel.name }}</h2>
                    <span
                      class="ch-card__platform"
                      :style="{ '--accent': platformAccentColor(displayPlatform(card.section)) }"
                    >
                      {{ displayPlatformLabel(card.section) }}
                    </span>
                  </span>
                  <p v-if="card.channel.description" class="ch-card__desc" :title="card.channel.description">
                    {{ card.channel.description }}
                  </p>
                </div>
              </header>

              <div class="ch-card__section">
                <div class="ch-card__section-head">
                  <span class="ch-card__section-label">{{ lc('我可访问的分组', 'Groups I can use') }}</span>
                  <span class="ch-card__section-count st-num">{{ card.section.groups.length }}</span>
                </div>
                <div v-if="card.section.groups.length" class="ch-card__groups">
                  <span
                    v-for="group in sortedGroups(card.section.groups)"
                    :key="group.id"
                    class="ch-group"
                    :style="{ '--accent': platformAccentColor(displayPlatform(card.section)) }"
                    :title="`${group.name} · ${formatRate(rateOf(group.id, group.rate_multiplier))}x`"
                  >
                    <i class="ch-group__dot" aria-hidden="true"></i>
                    <span class="ch-group__name">{{ group.name }}</span>
                    <span v-if="group.is_exclusive" class="ch-group__tag ch-group__tag--exclusive">{{ lc('专属', 'Exclusive') }}</span>
                    <span v-if="group.subscription_type === 'subscription'" class="ch-group__tag ch-group__tag--sub">{{ lc('订阅', 'Subscription') }}</span>
                    <span
                      v-if="groupHasPeakRate(group)"
                      class="ch-group__tag ch-group__tag--peak"
                      :title="peakRateTitle(group)"
                    >{{ lc('峰值', 'Peak') }} ×{{ formatRate(group.peak_rate_multiplier) }}</span>
                    <b class="ch-group__rate st-num">{{ formatRate(rateOf(group.id, group.rate_multiplier)) }}x</b>
                  </span>
                </div>
                <p v-else class="ch-card__muted">{{ lc('暂无可用分组', 'No groups') }}</p>
              </div>

              <div class="ch-card__section ch-card__section--models">
                <div class="ch-card__section-head">
                  <span class="ch-card__section-label">{{ lc('支持模型', 'Supported models') }}</span>
                  <span class="ch-card__section-count st-num">{{ card.section.supported_models.length }}</span>
                </div>
                <div v-if="card.section.supported_models.length" class="ch-card__models">
                  <button
                    v-for="model in visibleModels(card)"
                    :key="model.name"
                    type="button"
                    class="ch-model"
                    :class="{ 'ch-model--active': isPricingOpen(card, model) }"
                    :style="{ '--accent': platformAccentColor(displayPlatform(card.section)) }"
                    :aria-expanded="isPricingOpen(card, model)"
                    aria-controls="ch-model-pricing"
                    :aria-describedby="isPricingOpen(card, model) ? 'ch-model-pricing' : undefined"
                    @click="onModelClick($event, card, model)"
                    @mouseenter="onModelEnter($event, card, model)"
                    @mouseleave="onModelLeave"
                    @focus="onModelFocus($event, card, model)"
                    @blur="onModelLeave"
                  >
                    <ModelIcon :model="model.name" size="14px" />
                    <span class="ch-model__name">{{ model.name }}</span>
                  </button>
                  <button
                    v-if="card.section.supported_models.length > MODEL_FOLD_LIMIT"
                    type="button"
                    class="ch-model ch-model--more"
                    @click="toggleModels(card)"
                  >
                    {{ isExpanded(card)
                      ? lc('收起', 'Show less')
                      : lc(`展开全部 ${card.section.supported_models.length} 个`, `Show all ${card.section.supported_models.length}`) }}
                  </button>
                </div>
                <p v-else class="ch-card__muted">{{ t('availableChannels.noModels') }}</p>
              </div>
            </article>
          </div>

          <div v-else class="ch__state st-card st-card--pad">
            <Icon name="inbox" size="lg" aria-hidden="true" />
            <p>{{ hasActiveFilters ? lc('没有符合筛选条件的渠道', 'No channels match these filters') : t('availableChannels.empty') }}</p>
            <button v-if="hasActiveFilters" type="button" class="st-btn st-btn--quiet st-btn--sm" @click="resetFilters">
              {{ lc('清除筛选', 'Clear filters') }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- 模型价格：hover / focus 预览，点击固定；Teleport 避免被卡片裁切 -->
    <Teleport to="body">
      <div
        v-show="pricingModel"
        id="ch-model-pricing"
        ref="pricingEl"
        class="ch__pricing"
        :class="{ 'is-pinned': pricingPinned }"
        :style="pricingStyle"
        role="tooltip"
        @mouseenter="onPricingEnter"
        @mouseleave="onPricingLeave"
      >
        <template v-if="pricingModel">
          <div class="ch__pricing-head">
            <span
              class="ch__pricing-mark"
              :style="{ '--accent': platformAccentColor(displayPlatform(pricingModel.section)) }"
              aria-hidden="true"
            >
              <ModelIcon :model="pricingModel.model.name" size="16px" />
            </span>
            <div class="ch__pricing-title">
            <button
              type="button"
              class="ch__pricing-name ch__pricing-name--copy"
              :class="{ 'is-copied': pricingCopied }"
              :title="pricingCopied ? lc('已复制', 'Copied') : lc('点击复制模型名', 'Click to copy model name')"
              :aria-label="pricingCopied ? lc('已复制', 'Copied') : lc('复制模型名 ' + pricingModel.model.name, 'Copy model name ' + pricingModel.model.name)"
              @click="copyPricingName"
            >
              <span class="ch__pricing-name-text" :class="{ 'ch__pricing-name-text--hidden': pricingCopied }">{{ pricingModel.model.name }}</span>
              <Icon
                name="copy"
                size="xs"
                class="ch__pricing-name-icon"
                :class="{ 'ch__pricing-name-icon--hidden': pricingCopied }"
                aria-hidden="true"
              />
              <span v-if="pricingCopied" class="ch__pricing-name-copied" role="status" aria-live="polite">
                <Icon name="check" size="xs" aria-hidden="true" />
                {{ lc('已复制', 'Copied') }}
              </span>
            </button>
            <div class="ch__pricing-tags">
              <span
                class="ch__pricing-tag ch__pricing-tag--platform"
                :style="{ '--accent': platformAccentColor(displayPlatform(pricingModel.section)) }"
              >
                <PlatformIcon
                  v-if="displayPlatform(pricingModel.section) !== 'domestic'"
                  :platform="displayPlatform(pricingModel.section) as GroupPlatform"
                  size="xs"
                />
                <span v-else class="ch__pricing-tag-glyph" aria-hidden="true">国</span>
                {{ displayPlatformLabel(pricingModel.section) }}
              </span>
              <span v-if="pricingModeLabel" class="ch__pricing-tag">{{ pricingModeLabel }}</span>
            </div>
            </div>
          </div>
          <div class="ch__pricing-body">
            <template v-if="pricingModel.model.pricing && pricingLines.length">
              <div
                v-if="hasMultipleRates"
                class="ch__pricing-rates"
                role="group"
                :aria-label="lc('切换倍率', 'Switch multiplier')"
              >
                <button
                  v-for="entry in pricingRates"
                  :key="entry.rate"
                  type="button"
                  class="ch__pricing-rate-chip"
                  :class="{ 'is-active': entry.rate === activeRate }"
                  :aria-pressed="entry.rate === activeRate"
                  :title="rateGroupsLabel(entry)"
                  @click="selectRate(entry.rate)"
                >×{{ formatRate(entry.rate) }}</button>
              </div>
              <table class="ch__pricing-table">
                <thead>
                  <tr>
                    <th scope="col">{{ lc('类型', 'Type') }}</th>
                    <th scope="col" class="ch__pricing-col--num">{{ t('availableChannels.pricing.originalPrice') }}</th>
                    <th scope="col">
                      {{ t('availableChannels.pricing.currentPrice') }}
                      <em v-if="activeRate !== 1" class="ch__pricing-table-rate">×{{ formatRate(activeRate) }}</em>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="line in pricingLines" :key="line.key">
                    <th scope="row" class="ch__pricing-label">{{ line.label }}</th>
                    <td class="ch__pricing-original" :class="{ 'is-marked': activeRate !== 1 }">
                      {{ formatPricingLine(line, 1) }}<span class="ch__pricing-unit-inline">{{ priceUnitSuffix(line) }}</span>
                    </td>
                    <td class="ch__pricing-current">
                      {{ formatPricingLine(line, activeRate) }}<span class="ch__pricing-unit-inline">{{ priceUnitSuffix(line) }}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
              <p v-if="groupRatesFailed" class="ch__pricing-warn">{{ lc('未能读取你的专属倍率，当前价按分组默认倍率计算', 'Could not load your rates; current price uses the group default') }}</p>
              <p v-if="activeRate !== 1" class="ch__pricing-hint">{{ lc('当前价 = 原价 × 你的倍率', 'Current price = list × your multiplier') }}</p>
              <p class="ch__pricing-pin" :class="{ 'is-pinned': pricingPinned }">
                {{ pricingPinned
                  ? lc('已固定 · 点击空白处或按 Esc 关闭', 'Pinned · click outside or press Esc')
                  : lc('点击名称复制；点击模型固定', 'Click the name to copy; click the model to pin') }}
              </p>
            </template>
            <p v-else class="ch__pricing-empty">{{ lc('暂无定价信息', 'No pricing info') }}</p>
          </div>
        </template>
      </div>
    </Teleport>
  </UserShell>
</template>

<script setup lang="ts">
import { useSkeleton } from '@/composables/useSkeleton'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { PopoverClose, PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import UserShell from '@/theme/components/shell/UserShell.vue'
import ChannelFilterFields from '@/theme/components/user/channels/ChannelFilterFields.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import PlatformIcon from '@/theme/components/common/PlatformIcon.vue'
import ModelIcon from '@/theme/components/common/ModelIcon.vue'
import userChannelsAPI, {
  type UserAvailableChannel,
  type UserAvailableGroup,
  type UserChannelPlatformSection,
  type UserSupportedModel,
} from '@/api/channels'
import { useBoundaryFloating } from '@/composables/useBoundaryFloating'
import userGroupsAPI from '@/api/groups'
import { useAppStore } from '@/stores/app'
import { extractApiErrorMessage } from '@/utils/apiError'
import { platformLabel, platformAccentColor } from '@/utils/platformColors'
import { formatScaled } from '@/utils/pricing'
import { getPlatformSpec } from '@/constants/platformCatalog'
import { hasPeakRate as groupHasPeakRate, formatPeakRateWindow, serverTimezoneLabel } from '@/utils/peak-rate'
import { useMiscCopy } from '@/composables/copy/misc'
import { useClipboard } from '@/composables/useClipboard'
import type { GroupPlatform } from '@/types'

const { t, locale } = useI18n()
const { c } = useMiscCopy()
const { copyToClipboard } = useClipboard()
const appStore = useAppStore()

const isZh = computed(() => {
  const raw = (locale as unknown as { value?: unknown })?.value ?? locale
  return String(raw ?? '').toLowerCase().startsWith('zh')
})
function lc(zh: string, en: string): string {
  return isZh.value ? zh : en
}

/* ---- 模型价格：hover / focus 预览，点击固定 ---- */
interface PricingRateEntry {
  rate: number
  groupNames: string[]
}

interface PricingLine {
  key: string
  label: string
  value: number
  kind: 'token' | 'request'
}

const pricingModel = ref<{ model: UserSupportedModel; section: UserChannelPlatformSection } | null>(null)
const pricingTrigger = ref<HTMLElement | null>(null)
const pricingPinned = ref(false)
const pricingOpenKey = ref('')
const pricingHovered = ref(false)
const pricingCopied = ref(false)
let pricingHideTimer: ReturnType<typeof setTimeout> | null = null
let pricingCopiedTimer: ReturnType<typeof setTimeout> | null = null

const {
  floatingRef: pricingEl,
  position: pricingPosition,
  maxHeight: pricingMaxHeight,
} = useBoundaryFloating(pricingTrigger, {
  placement: 'bottom-start',
  offsetPx: 8,
  maxHeightRatio: 0.8,
})

const pricingStyle = computed<Record<string, string>>(() => ({
  position: 'fixed',
  top: pricingPosition.value.y + 'px',
  left: pricingPosition.value.x + 'px',
  maxHeight: pricingMaxHeight.value ? pricingMaxHeight.value + 'px' : '',
  overflowY: pricingMaxHeight.value ? 'auto' : '',
}))

function pricingKey(card: CardEntry, model: UserSupportedModel): string {
  return card.key + '::' + model.name
}

function isPricingOpen(card: CardEntry, model: UserSupportedModel): boolean {
  return pricingOpenKey.value === pricingKey(card, model)
}

function showPricing(event: Event, card: CardEntry, model: UserSupportedModel) {
  cancelScheduledHide()
  pricingTrigger.value = event.currentTarget as HTMLElement | null
  pricingModel.value = { model, section: card.section }
  pricingOpenKey.value = pricingKey(card, model)
  pricingRate.value = null
  pricingCopied.value = false
  if (pricingCopiedTimer) {
    clearTimeout(pricingCopiedTimer)
    pricingCopiedTimer = null
  }
}

function hidePricing() {
  cancelScheduledHide()
  pricingHovered.value = false
  pricingModel.value = null
  pricingTrigger.value = null
  pricingPinned.value = false
  pricingOpenKey.value = ''
  pricingRate.value = null
  pricingCopied.value = false
  if (pricingCopiedTimer) {
    clearTimeout(pricingCopiedTimer)
    pricingCopiedTimer = null
  }
}

function cancelScheduledHide() {
  if (!pricingHideTimer) return
  clearTimeout(pricingHideTimer)
  pricingHideTimer = null
}

/** 给鼠标留一点时间从标签移入浮层（两者之间有 8px 间距）。 */
function scheduleHide() {
  if (pricingPinned.value || pricingHovered.value) return
  cancelScheduledHide()
  pricingHideTimer = setTimeout(() => {
    pricingHideTimer = null
    if (!pricingPinned.value && !pricingHovered.value) hidePricing()
  }, 160)
}

function onModelEnter(event: Event, card: CardEntry, model: UserSupportedModel) {
  if (pricingPinned.value) return
  showPricing(event, card, model)
}

function onModelFocus(event: Event, card: CardEntry, model: UserSupportedModel) {
  showPricing(event, card, model)
}

function onModelLeave() {
  scheduleHide()
}

function onPricingEnter() {
  pricingHovered.value = true
  cancelScheduledHide()
}

function onPricingLeave() {
  pricingHovered.value = false
  scheduleHide()
}

async function copyPricingName() {
  const name = pricingModel.value?.model.name
  if (!name) return
  const ok = await copyToClipboard(name, lc('已复制', 'Copied'), { silent: true })
  if (!ok) return
  pricingCopied.value = true
  if (pricingCopiedTimer) clearTimeout(pricingCopiedTimer)
  pricingCopiedTimer = setTimeout(() => {
    pricingCopied.value = false
    pricingCopiedTimer = null
  }, 1800)
}

function onModelClick(event: Event, card: CardEntry, model: UserSupportedModel) {
  if (pricingPinned.value && isPricingOpen(card, model)) {
    hidePricing()
    return
  }
  showPricing(event, card, model)
  pricingPinned.value = true
}

function onDocumentPointerDown(event: PointerEvent) {
  if (!pricingPinned.value) return
  const target = event.target as Node | null
  if (!target) return
  if (pricingEl.value?.contains(target) || pricingTrigger.value?.contains(target)) return
  hidePricing()
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !pricingModel.value) return
  const trigger = pricingTrigger.value
  hidePricing()
  // 关闭后把焦点还给页面，避免标签保留 :focus-visible 的强调描边。
  if (trigger && document.activeElement === trigger) trigger.blur()
}

const pricingModeLabel = computed(() => {
  const pricing = pricingModel.value?.model.pricing
  return pricing ? billingModeText(pricing.billing_mode) : ''
})

const pricingLines = computed<PricingLine[]>(() => {
  const pricing = pricingModel.value?.model.pricing
  if (!pricing) return []
  const lines: PricingLine[] = []
  const push = (key: string, label: string, value: number | null | undefined, kind: PricingLine['kind']) => {
    if (value == null) return
    lines.push({ key, label, value, kind })
  }
  if (pricing.billing_mode === 'image') {
    push('imageOutput', t('availableChannels.pricing.imageOutputPrice'), pricing.image_output_price ?? pricing.per_request_price, 'request')
    return lines
  }
  if (pricing.billing_mode === 'video') {
    push('video', t('availableChannels.pricing.videoPrice'), pricing.per_request_price, 'request')
    return lines
  }
  if (pricing.billing_mode === 'per_request') {
    push('request', t('availableChannels.pricing.perRequestPrice'), pricing.per_request_price, 'request')
    return lines
  }
  push('input', t('availableChannels.pricing.inputPrice'), pricing.input_price, 'token')
  push('output', t('availableChannels.pricing.outputPrice'), pricing.output_price, 'token')
  push('cacheWrite5m', t('availableChannels.pricing.cacheWrite5mPrice'), pricing.cache_write_price, 'token')
  push('cacheWrite1h', t('availableChannels.pricing.cacheWrite1hPrice'), pricing.cache_write_1h_price, 'token')
  push('cacheWrite12h', t('availableChannels.pricing.cacheWrite12hPrice'), pricing.cache_write_12h_price, 'token')
  push('cacheRead', t('availableChannels.pricing.cacheReadPrice'), pricing.cache_read_price, 'token')
  if (pricing.image_input_price != null && pricing.image_input_price > 0) {
    push('imageInput', t('availableChannels.pricing.imageInputPrice'), pricing.image_input_price, 'token')
  }
  if (pricing.image_output_price != null && pricing.image_output_price > 0) {
    push('imageOutput', t('availableChannels.pricing.imageOutputPrice'), pricing.image_output_price, 'token')
  }
  return lines
})

const pricingRates = computed<PricingRateEntry[]>(() => {
  const section = pricingModel.value?.section
  const map = new Map<number, string[]>()
  for (const group of section?.groups ?? []) {
    const rate = Math.round(rateOf(group.id, group.rate_multiplier) * 1000) / 1000
    map.set(rate, [...(map.get(rate) ?? []), group.name])
  }
  if (!map.size) return [{ rate: 1, groupNames: [] }]
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rate, groupNames]) => ({ rate, groupNames }))
})

/** 浮层里选中的倍率；null 表示回到该渠道的最低倍率。 */
const pricingRate = ref<number | null>(null)

const activeRateEntry = computed<PricingRateEntry | null>(() => {
  const list = pricingRates.value
  if (!list.length) return null
  return list.find(entry => entry.rate === pricingRate.value) ?? list[0]
})

const activeRate = computed(() => activeRateEntry.value?.rate ?? 1)

const hasMultipleRates = computed(() => pricingRates.value.length > 1)

function selectRate(rate: number) {
  pricingRate.value = rate
}

function rateGroupsLabel(entry: PricingRateEntry): string {
  return entry.groupNames.length ? entry.groupNames.join(' / ') : lc('未绑定分组', 'No group')
}

function formatPricingLine(line: PricingLine, rate: number): string {
  return line.kind === 'token' ? formatPrice(line.value * rate) : formatScaled(line.value * rate, 1)
}

/** 价格单位跟着数字走：只有 Token 价需要补 /1M，按次 / 媒体价的标签已说明单位。 */
function priceUnitSuffix(line: PricingLine): string {
  return line.kind === 'token' ? '/1M' : ''
}

const PRICE_SCALE = 1_000_000

function formatPrice(value: number | null | undefined): string {
  if (value == null) return '—'
  const scaled = Number(value) * PRICE_SCALE
  if (!Number.isFinite(scaled)) return '—'
  if (scaled === 0) return '$0'
  const fixed = scaled >= 1 ? scaled.toFixed(2) : scaled.toFixed(4)
  return '$' + fixed.replace(/0+$/, '').replace(/\.$/, '')
}

function billingModeText(mode: string | null | undefined): string {
  switch (mode) {
    case 'per_request':
      return t('availableChannels.pricing.billingModePerRequest')
    case 'image':
      return t('availableChannels.pricing.billingModeImage')
    case 'video':
      return t('availableChannels.pricing.billingModeVideo')
    default:
      return t('availableChannels.pricing.billingModeToken')
  }
}

const channels = ref<UserAvailableChannel[]>([])
const userGroupRates = ref<Record<number, number>>({})
const groupRatesFailed = ref(false)
const loading = ref(false)
const loadError = ref(false)
const searchQuery = ref('')
const filtersOpen = ref(false)

const { showSkeleton } = useSkeleton(computed(() => loading.value && channels.value.length === 0))

interface CardEntry {
  key: string
  channel: UserAvailableChannel
  section: UserChannelPlatformSection
}

/**
 * 搜索过滤（沿用原规则）：
 * - 命中渠道名/描述 → 保留整个渠道的所有平台
 * - 否则按 platform/group/model 匹配，只保留命中的平台子视图
 */
const searchedCards = computed<CardEntry[]>(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const cards: CardEntry[] = []
  for (const channel of channels.value) {
    const channelHit = channel.name.toLowerCase().includes(q) || (channel.description || '').toLowerCase().includes(q)
    for (const section of channel.platforms) {
      const sectionHit = !q
        || channelHit
        || section.platform.toLowerCase().includes(q)
        || section.groups.some(group => group.name.toLowerCase().includes(q))
        || section.supported_models.some(model => model.name.toLowerCase().includes(q))
      if (!sectionHit) continue
      cards.push({ key: channel.name + '::' + section.platform, channel, section })
    }
  }
  return cards
})

const platformFilter = ref<string>('all')
const groupFilter = ref<number | 'all'>('all')

/**
 * 后端部分国模分组（如 GM1/GM2/GM3）把 platform 配成了 openai。
 * 这类分组只能按实际支持的模型名识别，并归入“国模”筛选。
 */
const DOMESTIC_MODEL_PATTERN = /^(deepseek|kimi|moonshot|glm|zhipu|minimax|qwen|hunyuan|doubao|ernie|baichuan|step[-_]|spark|yi[-_])/i

function isDomesticModelName(name: string): boolean {
  return DOMESTIC_MODEL_PATTERN.test(name.trim().replace(/^(?:\[[^\]]*]\s*)+/, ''))
}

function isDomesticSection(section: UserChannelPlatformSection): boolean {
  if (getPlatformSpec(section.platform)?.cn_provider) return true
  if (section.groups.some(group => /\bGM\d*\b|国模/i.test(group.name))) return true
  if (!section.supported_models.length) return false
  return section.supported_models.every(model => isDomesticModelName(model.name))
}

/** GM 国模分组在接口里是 openai 平台，展示与筛选时归并为“国模”。 */
function displayPlatform(section: UserChannelPlatformSection): string {
  return section.platform === 'openai' && isDomesticSection(section) ? 'domestic' : section.platform
}

function displayPlatformLabel(section: UserChannelPlatformSection): string {
  return displayPlatform(section) === 'domestic' ? lc('国模', 'Chinese AI') : platformLabel(section.platform)
}

function rateOf(groupId: number, fallback: number): number {
  const rate = userGroupRates.value[groupId]
  return typeof rate === 'number' ? rate : fallback
}

function formatRate(rate: number): string {
  return Number.isInteger(rate) ? String(rate) : String(Math.round(rate * 100) / 100)
}

type FilterKey = 'platform' | 'group'

function cardMatches(card: CardEntry, skip?: FilterKey): boolean {
  const groups = card.section.groups
  if (skip !== 'platform' && platformFilter.value !== 'all' && displayPlatform(card.section) !== platformFilter.value) return false
  if (skip !== 'group' && groupFilter.value !== 'all' && !groups.some(group => group.id === groupFilter.value)) return false
  return true
}

const filteredCards = computed(() => searchedCards.value.filter(card => cardMatches(card)))

/**
 * 计数 = 点击该选项后会看到的结果数：
 * 与另一个筛选组合为空时，点击会清空另一项，所以按「清空后」的数量算。
 */
function platformChipCount(value: string): number {
  const cards = searchedCards.value.filter(card => displayPlatform(card.section) === value)
  const groupId = groupFilter.value
  if (groupId === 'all') return cards.length
  const compatible = cards.some(card => card.section.groups.some(group => group.id === groupId))
  return compatible ? cards.filter(card => card.section.groups.some(group => group.id === groupId)).length : cards.length
}

function groupChipCount(groupId: number): number {
  const cards = searchedCards.value.filter(card => card.section.groups.some(group => group.id === groupId))
  const platform = platformFilter.value
  if (platform === 'all') return cards.length
  const compatible = cards.some(card => displayPlatform(card.section) === platform)
  return compatible ? cards.filter(card => displayPlatform(card.section) === platform).length : cards.length
}

const platformOptions = computed(() => {
  const buckets = new Map<string, { value: string; label: string; icon: GroupPlatform }>()
  for (const card of searchedCards.value) {
    const value = displayPlatform(card.section)
    if (buckets.has(value)) continue
    buckets.set(value, {
      value,
      label: value === 'domestic' ? lc('国模', 'Chinese AI') : platformLabel(value),
      icon: (value === 'domestic' ? 'deepseek' : value) as GroupPlatform,
    })
  }
  return [...buckets.values()]
    .sort((a, b) => a.label.localeCompare(b.label, isZh.value ? 'zh-CN' : 'en'))
    .map(option => ({
      ...option,
      count: platformChipCount(option.value),
    }))
})

const platformAllCount = computed(() => {
  const groupId = groupFilter.value
  return groupId === 'all'
    ? searchedCards.value.length
    : searchedCards.value.filter(card => card.section.groups.some(group => group.id === groupId)).length
})

const allGroupOptions = computed(() => {
  const map = new Map<number, UserAvailableGroup>()
  for (const card of searchedCards.value) {
    for (const group of card.section.groups) {
      if (!map.has(group.id)) map.set(group.id, group)
    }
  }
  return [...map.values()]
    .map(group => ({
      id: group.id,
      name: group.name,
      platform: group.platform,
      rate: rateOf(group.id, group.rate_multiplier),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, isZh.value ? 'zh-CN' : 'en'))
})

const groupOptions = computed(() => allGroupOptions.value.map(option => ({
  ...option,
  count: groupChipCount(option.id),
})))

const groupAllCount = computed(() => (platformFilter.value === 'all'
  ? searchedCards.value.length
  : searchedCards.value.filter(card => displayPlatform(card.section) === platformFilter.value).length))

// 数据刷新或搜索词变化后，如果已选项已经不存在，回到"全部"，避免停在不可能命中的筛选状态。
watch(platformOptions, (options) => {
  if (platformFilter.value === 'all') return
  const current = options.find(option => option.value === platformFilter.value)
  if (!current || current.count === 0) platformFilter.value = 'all'
})

watch(groupOptions, (options) => {
  if (groupFilter.value === 'all') return
  const current = options.find(option => option.id === groupFilter.value)
  if (!current || current.count === 0) groupFilter.value = 'all'
})

const hasActiveFilters = computed(
  () => Boolean(searchQuery.value.trim()) || platformFilter.value !== 'all' || groupFilter.value !== 'all',
)

function resetFilters() {
  searchQuery.value = ''
  platformFilter.value = 'all'
  groupFilter.value = 'all'
}

/**
 * 平台与分组是两个独立筛选：切换其中一个时保留仍然成立的另一个；
 * 组合为空则把另一个回到「全部」，避免出现点了没反应的禁用按钮。
 */
function selectPlatform(value: string) {
  platformFilter.value = value
  if (groupFilter.value === 'all') return
  const groupId = groupFilter.value
  const stillVisible = searchedCards.value.some(card =>
    displayPlatform(card.section) === value && card.section.groups.some(group => group.id === groupId),
  )
  if (!stillVisible) groupFilter.value = 'all'
}

function selectGroup(value: number | 'all') {
  groupFilter.value = value
  if (value === 'all' || platformFilter.value === 'all') return
  const stillVisible = searchedCards.value.some(card =>
    displayPlatform(card.section) === platformFilter.value && card.section.groups.some(group => group.id === value),
  )
  if (!stillVisible) platformFilter.value = 'all'
}

function peakRateTitle(group: UserAvailableGroup): string {
  return formatPeakRateWindow(group, serverTimezoneLabel(appStore.cachedPublicSettings?.server_utc_offset))
}

function sortedGroups(groups: UserAvailableGroup[]): UserAvailableGroup[] {
  return [...groups].sort((a, b) => a.name.localeCompare(b.name, isZh.value ? 'zh-CN' : 'en'))
}

const MODEL_FOLD_LIMIT = 8
const expandedCards = ref<Set<string>>(new Set())

function isExpanded(card: CardEntry): boolean {
  return expandedCards.value.has(card.key)
}

function toggleModels(card: CardEntry) {
  const next = new Set(expandedCards.value)
  if (next.has(card.key)) next.delete(card.key)
  else next.add(card.key)
  expandedCards.value = next
}

function visibleModels(card: CardEntry): UserSupportedModel[] {
  if (isExpanded(card) || card.section.supported_models.length <= MODEL_FOLD_LIMIT) return card.section.supported_models
  return card.section.supported_models.slice(0, MODEL_FOLD_LIMIT)
}

async function loadChannels() {
  loading.value = true
  loadError.value = false
  try {
    const [list, rates] = await Promise.all([
      userChannelsAPI.getAvailable(),
      userGroupsAPI.getUserGroupRates().catch((err: unknown) => {
        console.error('Failed to load user group rates:', err)
        groupRatesFailed.value = true
        return {} as Record<number, number>
      }),
    ])
    channels.value = list
    userGroupRates.value = rates
    groupRatesFailed.value = false
  } catch (err: unknown) {
    loadError.value = true
    appStore.showError(extractApiErrorMessage(err, t('common.error')))
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadChannels()
  document.addEventListener('pointerdown', onDocumentPointerDown, true)
  document.addEventListener('keydown', onDocumentKeydown)
})

onBeforeUnmount(() => {
  cancelScheduledHide()
  if (pricingCopiedTimer) clearTimeout(pricingCopiedTimer)
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  document.removeEventListener('keydown', onDocumentKeydown)
})
</script>

<style scoped>
.ch { padding-top: clamp(10px, 1.2vw, 16px); }
.ch__layout {
  display: grid;
  grid-template-columns: 268px minmax(0, 1fr);
  align-items: start;
  gap: 18px;
}

/* ---- 左侧筛选 ---- */
.ch__filters {
  --ch-filter-top: var(--cc-desktop-top, 14px);
  position: sticky;
  top: var(--ch-filter-top);
  display: flex;
  flex-direction: column;
  gap: 14px;
  /* 占满视口剩余高度，底边与左侧栏对齐；内容超出时整栏滚动。 */
  height: calc(100dvh - var(--ch-filter-top) - var(--cc-top-inset, 14px));
  padding: 16px;
  overflow-y: auto;
}

.ch__filters-copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.ch__filters-title { color: var(--st-ink); font-size: 0.92rem; font-weight: 700; letter-spacing: -0.01em; }
.ch__filters-sub { color: var(--st-ink-2); font-size: 0.75rem; line-height: 1.45; }
.ch__reset {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 4px;
  padding: 4px 7px;
  border: 1px solid var(--st-line);
  border-radius: 8px;
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
  font-size: 0.7rem;
  cursor: pointer;
}
.ch__reset:hover { color: var(--st-ink); border-color: var(--st-line-2); }
.ch__filters-body { display: flex; flex: 1 1 auto; flex-direction: column; gap: 17px; min-height: 0; }

/* 移动端筛选菜单：Reka Popover，锚定在「筛选」按钮上 */
.ch-filter-popover {
  z-index: 80;
  display: flex;
  flex-direction: column;
  gap: 15px;
  width: min(340px, calc(100vw - 24px));
  max-height: min(70dvh, 520px);
  overflow: hidden;
  padding: 14px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
}
.ch-filter-popover:focus { outline: none; }

.ch-filter-popover__copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.ch-filter-popover__title { color: var(--st-ink); font-size: 0.92rem; font-weight: 700; }
.ch-filter-popover__sub { color: var(--st-ink-3); font-size: 0.72rem; line-height: 1.45; }
.ch-filter-popover__close {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 1px solid var(--st-line);
  border-radius: 8px;
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
  cursor: pointer;
}
.ch-filter-popover__close:hover { color: var(--st-ink); border-color: var(--st-line-2); }
.ch-filter-popover__close:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }

/* ---- 右侧主区 ---- */
.ch__main { min-width: 0; }
.ch__toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 14px; margin-bottom: 14px; }

.ch__count { color: var(--st-ink); font-size: 0.9rem; font-weight: 650; }
.ch__hint { color: var(--st-ink-2); font-size: 0.74rem; }
.ch__tools { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ch__search {
  display: flex;
  align-items: center;
  gap: 8px;
  width: min(34vw, 300px);
  min-width: 190px;
  min-height: 40px;
  padding-inline: 12px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-sm);
  background: var(--st-bg);
  color: var(--st-ink-3);
}
.ch__search:focus-within { border-color: var(--st-brand); box-shadow: 0 0 0 3px var(--st-brand-soft); }
.ch__search input { flex: 1; min-width: 0; height: 100%; border: 0; outline: none; background: transparent; color: var(--st-ink); font-size: 0.84rem; }
.ch__search input::placeholder { color: var(--st-ink-3); }
.ch__refresh { flex: none; width: 40px; min-height: 40px; padding: 0; border-radius: var(--st-r-sm); }
.ch__filters-toggle { display: none; }
.ch__spin { animation: ch-spin 900ms linear infinite; }
@keyframes ch-spin { to { transform: rotate(360deg); } }

/* ---- 卡片瀑布流：列数随宽度自适应，卡片按列补位，不按行等高留空 ---- */
.ch__grid { column-width: 320px; column-gap: 14px; }
.ch-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
  min-width: 0;
  margin-bottom: 14px;
  padding: 16px;
  break-inside: avoid;
  transition: border-color var(--st-t) var(--st-ease), box-shadow var(--st-t) var(--st-ease);
}
.ch-card:hover { border-color: var(--st-line-2); box-shadow: var(--st-shadow-2), var(--st-edge); }
.ch-card--sk { pointer-events: none; }
.ch-card__head { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
.ch-card__icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 38px;
  height: 38px;
  border: 1px solid color-mix(in srgb, var(--accent) 26%, var(--st-line));
  border-radius: 11px;
  background: color-mix(in srgb, var(--accent) 10%, var(--st-bg-soft));
  color: var(--accent);
}
.ch-card__domestic-mark {
  font-size: 16px;
  font-weight: 700;
  line-height: 1;
}
.ch-card__title { display: flex; flex: 1 1 auto; flex-direction: column; gap: 4px; min-width: 0; }
.ch-card__name-line { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; min-width: 0; }
.ch-card__name-line h2 {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  color: var(--st-ink);
  font-size: 1rem;
  font-weight: 650;
  letter-spacing: -0.015em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ch-card__platform {
  flex: none;
  padding: 2px 7px;
  border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--st-line));
  border-radius: 6px;
  background: color-mix(in srgb, var(--accent) 8%, var(--st-bg));
  color: var(--st-ink-2);
  font-size: 0.66rem;
  font-weight: 600;
}
.ch-card__desc {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  color: var(--st-ink-2);
  font-size: 0.78rem;
  line-height: 1.5;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
}
.ch-card__section { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.ch-card__section--models { padding-top: 12px; border-top: 1px solid var(--st-line); }
.ch-card__section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ch-card__section-label { color: var(--st-ink-2); font-size: 0.66rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
.ch-card__section-count { color: var(--st-ink-2); font-size: 0.72rem; }
.ch-card__groups { display: flex; flex-wrap: wrap; gap: 5px; min-width: 0; }
.ch-card__muted { margin: 0; color: var(--st-ink-2); font-size: 0.78rem; }

.ch-group {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  padding: 3px 5px 3px 7px;
  border: 1px solid color-mix(in srgb, var(--accent) 26%, var(--st-line));
  border-radius: 8px;
  background: color-mix(in srgb, var(--accent) 7%, var(--st-bg-soft));
  color: var(--st-ink-2);
  font-size: 0.75rem;
  line-height: 1.4;
}
.ch-group__dot { flex: none; width: 5px; height: 5px; border-radius: 50%; background: var(--accent); }
.ch-group__name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ch-group__tag {
  flex: none;
  padding: 0 4px;
  border: 1px solid var(--st-line);
  border-radius: 4px;
  color: var(--st-ink-2);
  font-size: 0.6rem;
  font-weight: 600;
  line-height: 1.6;
  white-space: nowrap;
}
.ch-group__tag--exclusive {
  border-color: color-mix(in srgb, var(--st-brand) 45%, var(--st-line));
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
}
.ch-group__tag--peak {
  border-color: color-mix(in srgb, var(--st-warn) 45%, var(--st-line));
  background: var(--st-warn-soft);
  color: var(--st-warn);
}
.ch-group__rate {
  flex: none;
  padding: 0 5px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--accent) 18%, transparent);
  color: var(--accent);
  font-size: 0.66rem;
  font-weight: 700;
}

.ch-card__models { display: flex; flex-wrap: wrap; gap: 5px; min-width: 0; }
.ch-model {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  padding: 3px 7px;
  border: 1px solid var(--st-line);
  border-radius: 7px;
  background: var(--st-bg);
  color: var(--st-ink-2);
  font-family: var(--st-font-mono);
  font-size: 0.75rem;
  line-height: 1.45;
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease),
    background-color var(--st-t-fast) var(--st-ease), transform var(--st-t-fast) var(--st-ease);
}
.ch-model__name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ch-model:hover,
.ch-model:focus-visible,
.ch-model--active {
  border-color: color-mix(in srgb, var(--accent) 50%, transparent);
  background: color-mix(in srgb, var(--accent) 10%, var(--st-bg));
  color: var(--accent);
}
.ch-model:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--accent) 55%, transparent);
  outline-offset: 2px;
}
.ch-model--active { box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 22%, transparent); }
.ch-model:active { transform: scale(0.97); }
.ch-model--more {
  border-color: transparent;
  background: transparent;
  color: var(--accent);
  font-family: inherit;
  font-size: 0.72rem;
  padding-inline: 4px;
}
.ch-model--more:hover {
  border-color: transparent;
  background: transparent;
  text-decoration: underline;
}

.ch__state { display: grid; justify-items: center; gap: 10px; padding: 36px 16px; text-align: center; color: var(--st-ink-3); font-size: 0.88rem; }
.ch__skel { display: block; border-radius: 6px; }
.ch__skel--title { width: min(100%, 150px); height: 18px; }
.ch__skel--desc { width: min(100%, 220px); height: 13px; }
.ch__skel--badge { flex: none; width: 52px; height: 22px; border-radius: 6px; }



/* ---- 模型价格浮层（hover / click） ---- */
.ch__pricing {
  z-index: 100000030;
  width: 340px;
  max-width: 340px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
  overflow: hidden;
  pointer-events: auto;
}
.ch__pricing-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--st-line);
  background: var(--st-bg-soft);
}
.ch__pricing-mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 1px solid color-mix(in srgb, var(--accent) 26%, var(--st-line));
  border-radius: 9px;
  background: color-mix(in srgb, var(--accent) 10%, var(--st-bg));
}
.ch__pricing-title { display: flex; flex: 1 1 auto; flex-direction: column; gap: 4px; min-width: 0; }
.ch__pricing-tags { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; }
.ch__pricing-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--st-ink) 6%, var(--st-bg));
  color: var(--st-ink-2);
  font-size: 0.64rem;
  font-weight: 550;
  line-height: 1.5;
  white-space: nowrap;
}
.ch__pricing-tag--platform {
  background: color-mix(in srgb, var(--accent) 10%, var(--st-bg));
  color: var(--accent);
}
.ch__pricing-tag-glyph { font-size: 0.6rem; font-weight: 700; }
.ch__pricing-name {
  min-width: 0;
  color: var(--st-ink);
  font-family: var(--st-font-display);
  font-size: 0.86rem;
  font-weight: 650;
  letter-spacing: -0.01em;
}
.ch__pricing-name--copy {
  position: relative;
  display: inline-flex;
  flex: 0 1 auto;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: 100%;
  padding: 1px 4px;
  margin-inline: -4px;
  border: 0;
  border-radius: 6px;
  background: none;
  color: var(--st-ink);
  text-align: start;
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease);
}
.ch__pricing-name--copy:hover { color: var(--st-brand-text); background: var(--st-brand-soft); }
.ch__pricing-name--copy:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 1px; }
.ch__pricing-name--copy.is-copied { color: var(--st-brand-text); background: var(--st-brand-soft); overflow: visible; }
.ch__pricing-name-text {
  display: inline-block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ch__pricing-name-text--hidden { visibility: hidden; }
.ch__pricing-name-icon { flex: none; color: var(--st-ink-3); }
.ch__pricing-name--copy:hover .ch__pricing-name-icon { color: var(--st-brand-text); }
.ch__pricing-name-icon--hidden { visibility: hidden; }
.ch__pricing-name-copied {
  position: absolute;
  inset-inline-start: 4px;
  top: 50%;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  transform: translateY(-50%);
  color: var(--st-brand-text);
  font-size: 0.72rem;
  font-weight: 550;
  white-space: nowrap;
  pointer-events: none;
}
.ch__pricing-body { display: flex; flex-direction: column; gap: 9px; padding: 10px 14px 12px; }
.ch__pricing-rates { display: flex; flex-wrap: wrap; gap: 5px; }
.ch__pricing-rate-chip {
  min-height: 24px;
  padding: 0 8px;
  border: 1px solid var(--st-line);
  border-radius: 7px;
  background: var(--st-bg);
  color: var(--st-ink-2);
  font-size: 0.7rem;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease),
    background-color var(--st-t-fast) var(--st-ease);
}
.ch__pricing-rate-chip:hover { color: var(--st-ink); border-color: var(--st-line-2); }
.ch__pricing-rate-chip:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.ch__pricing-rate-chip.is-active {
  border-color: color-mix(in srgb, var(--st-brand) 42%, var(--st-line));
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
}
.ch__pricing-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.ch__pricing-table thead th {
  padding: 0 0 6px;
  border-bottom: 1px solid var(--st-line);
  color: var(--st-ink-3);
  font-size: 0.62rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-align: right;
  text-transform: uppercase;
  white-space: nowrap;
}
.ch__pricing-table thead th:first-child { text-align: left; }
.ch__pricing-table thead th:not(:first-child),
.ch__pricing-table tbody td { padding-inline-start: 14px; }
.ch__pricing-table tbody th { font-weight: 500; text-align: left; }
.ch__pricing-table tbody th,
.ch__pricing-table tbody td {
  padding-top: 6px;
  padding-bottom: 6px;
  border-bottom: 1px solid color-mix(in srgb, var(--st-line) 60%, transparent);
}
.ch__pricing-table tbody tr:last-child th,
.ch__pricing-table tbody tr:last-child td { border-bottom: 0; }
.ch__pricing-table-rate {
  margin-inline-start: 3px;
  color: var(--st-brand-text);
  font-style: normal;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: none;
}
.ch__pricing-label { color: var(--st-ink-2); font-size: 0.74rem; }
.ch__pricing-original { color: var(--st-ink-2); font-size: 0.74rem; text-align: right; }
.ch__pricing-original.is-marked {
  color: var(--st-ink-3);
  text-decoration: line-through;
  text-decoration-color: color-mix(in srgb, var(--st-ink-3) 70%, transparent);
}
.ch__pricing-current { color: var(--st-brand-text); font-size: 0.78rem; font-weight: 700; text-align: right; }
.ch__pricing-unit-inline {
  margin-inline-start: 4px;
  color: var(--st-ink-3);
  font-size: 0.62rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
}
.ch__pricing-warn { margin: 0; color: var(--st-warn); font-size: 0.66rem; line-height: 1.45; }
.ch__pricing-hint { margin: 0; color: var(--st-ink-2); font-size: 0.66rem; line-height: 1.45; }
.ch__pricing-pin {
  margin: 2px 0 0;
  padding-top: 8px;
  border-top: 1px dashed var(--st-line);
  color: var(--st-ink-3);
  font-size: 0.66rem;
  font-weight: 500;
  line-height: 1.4;
}
.ch__pricing-pin.is-pinned { color: var(--st-brand-text); font-weight: 600; }
.ch__pricing-empty { margin: 0; color: var(--st-ink-2); font-size: 0.78rem; }

@media (max-width: 1100px) {
  .ch__layout { grid-template-columns: 238px minmax(0, 1fr); gap: 14px; }
}

@media (max-width: 900px) {
  .ch__layout { grid-template-columns: minmax(0, 1fr); }
  .ch__filters { display: none; }
  .ch__filters-toggle { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding-inline: 12px; }

  .ch__search { flex: 1 1 200px; width: auto; }
  .ch__tools { flex: 1 1 100%; }
}

@media (max-width: 640px) {
  .ch__toolbar { align-items: stretch; }
  .ch__tools { flex-wrap: wrap; }
  .ch__search { order: -1; flex-basis: 100%; }
  .ch__refresh, .ch__filters-toggle { min-height: 44px; }
  .ch__refresh { width: 44px; }
  .ch__grid { column-gap: 10px; }
  .ch-card { margin-bottom: 10px; padding: 13px; }
}
</style>
