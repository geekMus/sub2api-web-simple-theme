<template>
  <UserShell>
    <section class="st-section--tight ch">
      <div class="st-shell ch__layout">
        <aside class="ch__filters st-card" :class="{ 'ch__filters--open': filtersOpen }">
          <div class="ch__filters-head">
            <div class="ch__filters-copy">
              <span class="ch__filters-title">{{ lc('筛选', 'Filters') }}</span>
              <span class="ch__filters-sub">{{ lc('按平台和分组筛选渠道', 'Narrow channels by platform and group') }}</span>
            </div>
            <div class="ch__filters-head-actions">
              <button v-if="hasActiveFilters" type="button" class="ch__reset" @click="resetFilters">
                <Icon name="refresh" size="xs" aria-hidden="true" />
                {{ lc('重置', 'Reset') }}
              </button>
              <button
                type="button"
                class="ch__filters-close"
                :aria-label="lc('收起筛选', 'Close filters')"
                @click="filtersOpen = false"
              >
                <Icon name="x" size="sm" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div class="ch__filters-body">
            <div class="ch__filter-block">
              <span class="ch__filter-label">{{ lc('平台', 'Platform') }}</span>
              <div class="ch__filter-options">
                <button
                  type="button"
                  class="ch__filter-chip"
                  :class="{ 'is-on': platformFilter === 'all' }"
                  @click="platformFilter = 'all'"
                >
                  {{ lc('全部', 'All') }}
                  <b class="st-num">{{ platformAllCount }}</b>
                </button>
                <button
                  v-for="option in platformOptions"
                  :key="`platform-${option.value}`"
                  type="button"
                  class="ch__filter-chip"
                  :class="{ 'is-on': platformFilter === option.value }"
                  :disabled="!option.enabled"
                  @click="platformFilter = option.value"
                >
                  <span v-if="option.value === 'domestic'" class="ch__filter-glyph" aria-hidden="true">国</span>
                  <PlatformIcon v-else :platform="option.icon" size="xs" />
                  {{ option.label }}
                  <b class="st-num">{{ option.count }}</b>
                </button>
              </div>
            </div>

            <div class="ch__filter-block">
              <span class="ch__filter-label">{{ lc('分组', 'Group') }}</span>
              <div class="ch__filter-options ch__filter-options--stack">
                <button
                  type="button"
                  class="ch__filter-chip ch__filter-chip--wide"
                  :class="{ 'is-on': groupFilter === 'all' }"
                  @click="groupFilter = 'all'"
                >
                  <span class="ch__filter-dot ch__filter-dot--all" aria-hidden="true"></span>
                  {{ lc('全部分组', 'All groups') }}
                  <b class="st-num">{{ groupAllCount }}</b>
                </button>
                <button
                  v-for="option in groupOptions"
                  :key="`group-${option.id}`"
                  type="button"
                  class="ch__filter-chip ch__filter-chip--wide"
                  :class="{ 'is-on': groupFilter === option.id }"
                  :style="{ '--chip-accent': platformAccentColor(option.platform) }"
                  :disabled="!option.enabled"
                  :title="option.name"
                  @click="groupFilter = option.id"
                >
                  <span class="ch__filter-dot" aria-hidden="true"></span>
                  <span class="ch__filter-name">{{ option.name }}</span>
                  <b class="st-num">{{ option.count }}</b>
                </button>
              </div>
            </div>

          </div>
        </aside>

        <div class="ch__main">
          <header class="ch__toolbar">
            <div class="ch__heading">
              <span class="ch__count st-num">
                {{ filteredCards.length === 1
                  ? lc('1 个渠道平台', '1 channel platform')
                  : lc(`${filteredCards.length} 个渠道平台`, `${filteredCards.length} channel platforms`) }}
              </span>
              <span class="ch__hint">{{ lc('点击模型标签即可复制模型名', 'Click a model chip to copy its ID') }}</span>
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
              <button
                type="button"
                class="st-btn st-btn--quiet ch__filters-toggle"
                :aria-expanded="filtersOpen"
                @click="filtersOpen = !filtersOpen"
              >
                <Icon name="filter" size="sm" aria-hidden="true" />
                {{ lc('筛选', 'Filters') }}
              </button>
            </div>
          </header>

          <div v-if="loadError" class="ch__state st-card st-card--pad" role="alert">
            <Icon name="exclamationCircle" size="lg" aria-hidden="true" />
            <p>{{ c('ch.loadFailed') }}</p>
            <button type="button" class="st-btn st-btn--primary st-btn--sm" @click="loadChannels">
              {{ c('action.retry') }}
            </button>
          </div>

          <div v-else-if="showSkeleton" class="ch__grid" aria-busy="true" aria-live="polite">
            <article v-for="i in 6" :key="`ch-skeleton-${i}`" class="st-card ch-card ch-card--sk" aria-hidden="true">
              <span class="ch-card__head">
                <span class="st-skeleton ch-card__icon"></span>
                <span class="ch-card__title">
                  <span class="st-skeleton ch__skel ch__skel--title"></span>
                  <span class="st-skeleton ch__skel ch__skel--desc"></span>
                </span>
                <span class="st-skeleton ch__skel ch__skel--badge"></span>
              </span>
              <span class="st-skeleton ch__skel ch__skel--row"></span>
              <span class="st-skeleton ch__skel ch__skel--chips"></span>
            </article>
          </div>

          <div v-else-if="filteredCards.length" class="ch__grid" aria-live="polite">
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
                  <p v-else class="ch-card__desc ch-card__desc--empty">{{ lc('暂无描述', 'No description') }}</p>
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
                    :class="{ 'ch-group--sub': group.subscription_type === 'subscription' }"
                    :style="{ '--accent': platformAccentColor(displayPlatform(card.section)) }"
                    :title="`${group.name} · ${formatRate(rateOf(group.id, group.rate_multiplier))}x`"
                  >
                    <i class="ch-group__dot" aria-hidden="true"></i>
                    <span class="ch-group__name">{{ group.name }}</span>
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
                    :class="{ 'ch-model--copied': isCopied(displayPlatform(card.section), model.name) }"
                    :title="copyHint(model.name)"
                    :style="{ '--accent': platformAccentColor(displayPlatform(card.section)) }"
                    @click="copyModel(displayPlatform(card.section), model.name)"
                    @mouseenter="onModelEnter($event, model)"
                    @mouseleave="onModelLeave"
                    @focus="onModelEnter($event, model)"
                    @blur="onModelLeave"
                  >
                    <ModelIcon :model="model.name" size="14px" />
                    <span class="ch-model__name">{{ model.name }}</span>
                    <svg class="ch-model__act ch-model__act--copy" viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                      <rect x="5.5" y="5.5" width="8" height="8" rx="1.6" />
                      <path d="M10.5 5.5V3.6A1.1 1.1 0 0 0 9.4 2.5H3.6A1.1 1.1 0 0 0 2.5 3.6v5.8a1.1 1.1 0 0 0 1.1 1.1h1.9" stroke-linecap="round" />
                    </svg>
                    <svg class="ch-model__act ch-model__act--ok" viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
                      <path d="M3.5 8.5l3 3 6-6.5" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                  </button>
                  <button
                    v-if="card.section.supported_models.length > MODEL_FOLD_LIMIT"
                    type="button"
                    class="ch-model ch-model--more"
                    @click="toggleModels(card)"
                  >
                    {{ isExpanded(card)
                      ? lc('收起', 'Show less')
                      : lc(`+${card.section.supported_models.length - MODEL_FOLD_LIMIT} 个`, `+${card.section.supported_models.length - MODEL_FOLD_LIMIT} more`) }}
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

    <!-- 模型费率：hover/focus 时展示，Teleport 避免被卡片裁切 -->
    <Teleport to="body">
      <div
        v-show="pricingModel"
        ref="pricingEl"
        class="ch__pricing"
        :style="pricingStyle"
        role="tooltip"
      >
        <template v-if="pricingModel">
          <div class="ch__pricing-head">
            <span class="ch__pricing-name">{{ pricingModel.model.name }}</span>
          </div>
          <div class="ch__pricing-body">
            <template v-if="pricingModel.model.pricing">
              <div class="ch__pricing-row">
                <span>{{ t('availableChannels.pricing.billingMode') }}</span>
                <b>{{ billingModeText(pricingModel.model.pricing.billing_mode) }}</b>
              </div>
              <template v-if="pricingModel.model.pricing.billing_mode === 'token'">
                <div class="ch__pricing-row">
                  <span>{{ t('availableChannels.pricing.inputPrice') }}</span>
                  <b class="st-num">{{ formatPrice(pricingModel.model.pricing.input_price) }}<i>{{ t('availableChannels.pricing.unitPerMillion') }}</i></b>
                </div>
                <div class="ch__pricing-row">
                  <span>{{ t('availableChannels.pricing.outputPrice') }}</span>
                  <b class="st-num">{{ formatPrice(pricingModel.model.pricing.output_price) }}<i>{{ t('availableChannels.pricing.unitPerMillion') }}</i></b>
                </div>
                <div v-if="pricingModel.model.pricing.cache_write_price != null" class="ch__pricing-row">
                  <span>{{ t('availableChannels.pricing.cacheWrite5mPrice') }}</span>
                  <b class="st-num">{{ formatPrice(pricingModel.model.pricing.cache_write_price) }}<i>{{ t('availableChannels.pricing.unitPerMillion') }}</i></b>
                </div>
                <div v-if="pricingModel.model.pricing.cache_read_price != null" class="ch__pricing-row">
                  <span>{{ t('availableChannels.pricing.cacheReadPrice') }}</span>
                  <b class="st-num">{{ formatPrice(pricingModel.model.pricing.cache_read_price) }}<i>{{ t('availableChannels.pricing.unitPerMillion') }}</i></b>
                </div>
              </template>
              <div v-else-if="pricingModel.model.pricing.per_request_price != null" class="ch__pricing-row">
                <span>{{ t('availableChannels.pricing.perRequestPrice') }}</span>
                <b class="st-num">{{ formatScaled(pricingModel.model.pricing.per_request_price, 1) }}<i>{{ t('availableChannels.pricing.unitPerRequest') }}</i></b>
              </div>
              <p class="ch__pricing-hint">{{ lc('价格为原价，实际按你的分组倍率结算', 'List price; your group multiplier applies') }}</p>
            </template>
            <p v-else class="ch__pricing-empty">{{ lc('暂无定价信息', 'No pricing info') }}</p>
          </div>
        </template>
      </div>
    </Teleport>
  </UserShell>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import UserShell from '@/theme/components/shell/UserShell.vue'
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

/* ---- 模型费率：hover / focus 时用浮层展示详细单价 ---- */
const pricingModel = ref<{ model: UserSupportedModel } | null>(null)
const pricingTrigger = ref<HTMLElement | null>(null)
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

function onModelEnter(event: Event, model: UserSupportedModel) {
  pricingTrigger.value = event.currentTarget as HTMLElement | null
  pricingModel.value = { model }
}

function onModelLeave() {
  pricingModel.value = null
  pricingTrigger.value = null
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
const loading = ref(false)
const loadError = ref(false)
const searchQuery = ref('')
const filtersOpen = ref(false)

const showSkeleton = computed(() => loading.value && channels.value.length === 0)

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
      count: searchedCards.value.filter(card => displayPlatform(card.section) === option.value && cardMatches(card, 'platform')).length,
      enabled: platformFilter.value === option.value
        || searchedCards.value.some(card => displayPlatform(card.section) === option.value && cardMatches(card, 'platform')),
    }))
})

const platformAllCount = computed(() => searchedCards.value.filter(card => cardMatches(card, 'platform')).length)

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
  count: searchedCards.value.filter(card => card.section.groups.some(group => group.id === option.id) && cardMatches(card, 'group')).length,
  enabled: groupFilter.value === option.id || searchedCards.value.some(card => card.section.groups.some(group => group.id === option.id) && cardMatches(card, 'group')),
})))

const groupAllCount = computed(() => searchedCards.value.filter(card => cardMatches(card, 'group')).length)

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

/* ---- 模型标签：单击复制模型名 ---- */
const copiedKey = ref('')
let copiedTimer: ReturnType<typeof setTimeout> | null = null

function modelKey(platform: string, name: string): string {
  return platform + '::' + name
}

function isCopied(platform: string, name: string): boolean {
  return copiedKey.value === modelKey(platform, name)
}

function copyHint(name: string): string {
  return lc('点击复制 ' + name, 'Click to copy ' + name)
}

async function copyModel(platform: string, name: string) {
  const ok = await copyToClipboard(name)
  if (!ok) return
  copiedKey.value = modelKey(platform, name)
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => {
    copiedKey.value = ''
    copiedTimer = null
  }, 1600)
}

async function loadChannels() {
  loading.value = true
  loadError.value = false
  try {
    const [list, rates] = await Promise.all([
      userChannelsAPI.getAvailable(),
      userGroupsAPI.getUserGroupRates().catch((err: unknown) => {
        console.error('Failed to load user group rates:', err)
        return {} as Record<number, number>
      }),
    ])
    channels.value = list
    userGroupRates.value = rates
  } catch (err: unknown) {
    loadError.value = true
    appStore.showError(extractApiErrorMessage(err, t('common.error')))
  } finally {
    loading.value = false
  }
}

onMounted(loadChannels)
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
  /* 占满内容区剩余高度：按「视口 − 顶部偏移 − 内容区底部内边距」计算，
     底边与左侧栏底边对齐；分组多时由内部列表滚动。 */
  height: calc(100dvh - var(--ch-filter-top) - var(--cc-top-inset, 14px));
  padding: 16px;
  overflow-y: auto;
}
.ch__filters-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.ch__filters-head-actions { display: flex; flex: none; align-items: center; gap: 6px; }
.ch__filters-close {
  display: none;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: 1px solid var(--st-line);
  border-radius: 8px;
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
  cursor: pointer;
}
.ch__filters-close:hover { color: var(--st-ink); border-color: var(--st-line-2); }
.ch__filters-close:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.ch__filters-copy { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.ch__filters-title { color: var(--st-ink); font-size: 0.92rem; font-weight: 700; letter-spacing: -0.01em; }
.ch__filters-sub { color: var(--st-ink-3); font-size: 0.72rem; line-height: 1.45; }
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
.ch__filter-block { display: flex; flex-direction: column; gap: 8px; }
.ch__filter-label {
  color: var(--st-ink-3);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.11em;
  text-transform: uppercase;
}
.ch__filter-options { display: flex; flex-wrap: wrap; gap: 5px; }
.ch__filter-options--stack { flex: 1 1 auto; flex-direction: column; flex-wrap: nowrap; min-height: 0; overflow-y: auto; padding-right: 2px; }
.ch__filter-chip {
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
  font-size: 0.74rem;
  line-height: 1.3;
  cursor: pointer;
  transition: border-color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.ch__filter-chip b { color: var(--st-ink-3); font-size: 0.66rem; font-weight: 600; }
.ch__filter-chip:hover { border-color: var(--st-line-2); background: var(--st-bg-soft); }
.ch__filter-chip.is-on {
  border-color: color-mix(in srgb, var(--st-brand) 52%, var(--st-line));
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
}
.ch__filter-chip.is-on b { color: var(--st-brand-text); }
.ch__filter-chip:disabled { opacity: 0.34; cursor: not-allowed; }
.ch__filter-chip:disabled:hover { background: var(--st-bg); border-color: var(--st-line); }
.ch__filter-glyph {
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
.ch__filter-chip--wide { justify-content: flex-start; width: 100%; }
.ch__filter-chip--wide b { margin-inline-start: auto; }
.ch__filter-dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--chip-accent, var(--st-brand));
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--chip-accent, var(--st-brand)) 16%, transparent);
}
.ch__filter-dot--all { background: var(--st-ink-3); box-shadow: none; }
.ch__filter-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
.ch__filter-rate { flex: none; color: var(--chip-accent, var(--st-ink-2)); font-size: 0.66rem; font-weight: 700; }

/* ---- 右侧主区 ---- */
.ch__main { min-width: 0; }
.ch__toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 14px; margin-bottom: 14px; }
.ch__heading { display: flex; flex-direction: column; gap: 2px; }
.ch__count { color: var(--st-ink); font-size: 0.9rem; font-weight: 650; }
.ch__hint { color: var(--st-ink-3); font-size: 0.72rem; }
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

/* ---- 卡片网格 ---- */
.ch__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 355px), 1fr)); gap: 14px; }
.ch-card { display: flex; flex-direction: column; gap: 14px; min-width: 0; padding: 16px; transition: border-color var(--st-t) var(--st-ease), box-shadow var(--st-t) var(--st-ease); }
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
  color: var(--st-ink-3);
  font-size: 0.75rem;
  line-height: 1.5;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
}
.ch-card__desc--empty { font-style: italic; opacity: 0.7; }
.ch-card__section { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.ch-card__section--models { padding-top: 12px; border-top: 1px solid var(--st-line); }
.ch-card__section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ch-card__section-label { color: var(--st-ink-3); font-size: 10px; font-weight: 600; letter-spacing: 0.09em; text-transform: uppercase; }
.ch-card__section-count { color: var(--st-ink-3); font-size: 0.7rem; }
.ch-card__groups { display: flex; flex-wrap: wrap; gap: 5px; min-width: 0; }
.ch-card__muted { margin: 0; color: var(--st-ink-3); font-size: 0.76rem; }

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
  font-size: 0.72rem;
  line-height: 1.4;
}
.ch-group--sub { border-style: dashed; }
.ch-group__dot { flex: none; width: 5px; height: 5px; border-radius: 50%; background: var(--accent); }
.ch-group__name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ch-group__rate {
  flex: none;
  padding: 0 5px;
  border-radius: 5px;
  background: color-mix(in srgb, var(--accent) 18%, transparent);
  color: var(--accent);
  font-size: 0.64rem;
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
  font-size: 0.685rem;
  line-height: 1.45;
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease),
    background-color var(--st-t-fast) var(--st-ease), transform var(--st-t-fast) var(--st-ease);
}
.ch-model__name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ch-model__act { flex: none; opacity: 0; transition: opacity var(--st-t-fast) var(--st-ease); }
.ch-model__act--ok { display: none; }
.ch-model:hover,
.ch-model:focus-visible {
  border-color: color-mix(in srgb, var(--accent) 50%, transparent);
  background: color-mix(in srgb, var(--accent) 10%, var(--st-bg));
  color: var(--accent);
  outline: none;
}
.ch-model:hover .ch-model__act--copy,
.ch-model:focus-visible .ch-model__act--copy { opacity: 0.8; }
.ch-model:active { transform: scale(0.97); }
.ch-model--copied,
.ch-model--copied:hover {
  border-color: color-mix(in srgb, var(--accent) 60%, transparent);
  background: color-mix(in srgb, var(--accent) 15%, var(--st-bg));
  color: var(--accent);
}
.ch-model--copied .ch-model__act--copy { display: none; }
.ch-model--copied .ch-model__act--ok { display: inline; opacity: 1; }
.ch-model--more {
  border-style: dashed;
  border-color: color-mix(in srgb, var(--accent) 34%, var(--st-line));
  background: transparent;
  color: var(--accent);
  font-family: inherit;
}
.ch-model--more:hover { background: color-mix(in srgb, var(--accent) 9%, transparent); }

.ch__state { display: grid; justify-items: center; gap: 10px; padding: 36px 16px; text-align: center; color: var(--st-ink-3); font-size: 0.88rem; }
.ch__skel { display: block; border-radius: 6px; }
.ch__skel--title { width: min(100%, 150px); height: 18px; }
.ch__skel--desc { width: min(100%, 220px); height: 13px; }
.ch__skel--badge { flex: none; width: 52px; height: 22px; border-radius: 6px; }
.ch__skel--row { width: 100%; height: 28px; }
.ch__skel--chips { width: 100%; height: 64px; }

/* ---- 模型费率浮层（hover/focus） ---- */
.ch__pricing {
  z-index: 100000030;
  width: 268px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
  overflow: hidden;
  pointer-events: none;
}
.ch__pricing-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--st-line);
  background: var(--st-bg-soft);
}
.ch__pricing-name {
  font-family: var(--st-font-display);
  font-size: 0.86rem;
  font-weight: 650;
  letter-spacing: -0.01em;
  color: var(--st-ink);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ch__pricing-body { display: flex; flex-direction: column; gap: 6px; padding: 10px 14px 12px; }
.ch__pricing-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 0.78rem; color: var(--st-ink-2); }
.ch__pricing-row b { font-weight: 600; color: var(--st-ink); white-space: nowrap; }
.ch__pricing-row b i { margin-left: 4px; font-style: normal; font-size: 0.68rem; font-weight: 500; color: var(--st-ink-3); }
.ch__pricing-hint { margin: 2px 0 0; font-size: 0.68rem; color: var(--st-ink-3); }
.ch__pricing-empty { margin: 0; font-size: 0.78rem; color: var(--st-ink-3); }

@media (max-width: 1100px) {
  .ch__layout { grid-template-columns: 238px minmax(0, 1fr); gap: 14px; }
}

@media (max-width: 900px) {
  .ch__layout { grid-template-columns: minmax(0, 1fr); }
  .ch__filters {
    position: static;
    height: auto;
    min-height: 0;
    display: none;
    padding: 14px;
  }
  .ch__filters--open { display: flex; max-height: 70dvh; }
  .ch__filters-close { display: inline-flex; }
  .ch__filters-body { display: grid; flex: none; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
  .ch__filters-toggle { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding-inline: 12px; }
  .ch__search { flex: 1 1 200px; width: auto; }
  .ch__tools { flex: 1 1 100%; }
}

@media (max-width: 640px) {
  .ch__filters-body { grid-template-columns: minmax(0, 1fr); }
  .ch__filter-options--stack { max-height: 180px; }
  .ch__toolbar { align-items: stretch; }
  .ch__tools { flex-wrap: wrap; }
  .ch__search { order: -1; flex-basis: 100%; }
  .ch__refresh, .ch__filters-toggle { min-height: 44px; }
  .ch__refresh { width: 44px; }
  .ch__grid { gap: 10px; }
  .ch-card { padding: 13px; }
}
</style>
