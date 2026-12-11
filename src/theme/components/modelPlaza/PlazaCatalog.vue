<script setup lang="ts">
import { useSkeleton } from '@/composables/useSkeleton'
import { computed, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import type { ModelPlazaGroup, ModelPlazaResponse, PlazaModel } from '@/api/modelPlaza'
import { useMiscCopy } from '@/composables/copy/misc'
import { useClipboard } from '@/composables/useClipboard'
import {
  BILLING_MODE_IMAGE,
  BILLING_MODE_PER_REQUEST,
  BILLING_MODE_TOKEN,
  BILLING_MODE_VIDEO,
  type BillingMode,
} from '@/constants/channel'
import BaseDialog from '@/theme/components/common/BaseDialog.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import ProviderIcon from '@/theme/components/icons/ProviderIcon.vue'
import { platformLabel } from '@/utils/platformColors'
import { formatScaled, resolveIntervalPrices } from '@/utils/pricing'
import { useProgressiveList } from '@/theme/composables/useProgressiveList'
import PlazaGroupSection from './PlazaGroupSection.vue'

type Offer = { group: ModelPlazaGroup; model: PlazaModel; mode: BillingMode | null }
type CatalogModel = { key: string; vendor: string; name: string; offers: Offer[] }
type PriceKind = 'input' | 'output' | 'request'
type PriceSummary = { kind: PriceKind; amount: number; from: boolean }
type PriceRow = Record<PriceKind, number | null> & { rate: number }

const props = defineProps<{
  response: ModelPlazaResponse | null
  loading: boolean
  error: boolean
}>()
const emit = defineEmits<{ retry: [] }>()

const { c } = useMiscCopy()
const { t, locale } = useI18n()
const { copyToClipboard } = useClipboard()
const modes = [BILLING_MODE_TOKEN, BILLING_MODE_IMAGE, BILLING_MODE_PER_REQUEST, BILLING_MODE_VIDEO]
const categories = ['all', ...modes] as const
const selectedCategory = shallowRef<(typeof categories)[number]>('all')
const selectedVendor = shallowRef<string | null>(null)
const activeModelKey = shallowRef<string | null>(null)
const selectedGroupId = shallowRef<number | null>(null)

const zh = {
  allVendors: '全部厂商',
  billing: '计费方式',
  all: '全部方式',
  token: '按 Token',
  image: '按图片',
  per_request: '按次',
  video: '按视频',
  mixed: '计费方式随分组而异',
  standard: '卡片显示标准时段价格，Token 价格按基础档计算。完整价格见分组详情。',
  pricingNotes: '价格说明',
  noModels: '暂时没有可用模型。',
  viewGroups: '查看分组定价',
  formatPrice: (value: string, from: boolean) => from ? value + ' 起' : value,
  modelCount: (count: number) => count + ' 个模型',
  groupCount: (count: number) => count + ' 个分组',
  openModel: (model: string) => '查看 ' + model + ' 的分组定价',
}
const en: typeof zh = {
  allVendors: 'All vendors',
  billing: 'Billing',
  all: 'All billing types',
  token: 'Token',
  image: 'Image',
  per_request: 'Per request',
  video: 'Video',
  mixed: 'Billing varies by group',
  standard: 'Cards show standard rates and use the base tier for token pricing. See group pricing for full details.',
  pricingNotes: 'Pricing notes',
  noModels: 'No models are available yet.',
  viewGroups: 'View group pricing',
  formatPrice: (value, from) => from ? 'From ' + value : value,
  modelCount: (count) => count + (count === 1 ? ' model' : ' models'),
  groupCount: (count) => count + (count === 1 ? ' group' : ' groups'),
  openModel: (model) => 'View group pricing for ' + model,
}
const copy = computed(() => locale.value.toLowerCase().startsWith('zh') ? zh : en)

const descriptionHtml = computed(() => {
  const description = props.response?.description?.trim()
  return description ? DOMPurify.sanitize(marked.parse(description, { async: false })) : ''
})

const models = computed(() => {
  const entries = new Map<string, CatalogModel>()
  for (const group of props.response?.groups ?? []) {
    for (const model of group.models ?? []) {
      const vendor = model.platform || group.platform || 'api'
      const key = JSON.stringify([vendor, model.name])
      const entry: CatalogModel = entries.get(key) ?? { key, vendor, name: model.name, offers: [] }
      if (!entry.offers.some(offer => offer.group.id === group.id)) {
        const mode = model.pricing ? model.pricing.billing_mode || BILLING_MODE_TOKEN : null
        entry.offers.push({ group, model, mode: mode && modes.includes(mode) ? mode : null })
      }
      entries.set(key, entry)
    }
  }
  return [...entries.values()]
})

const vendors = computed(() => {
  const counts = new Map<string, number>()
  for (const model of models.value) counts.set(model.vendor, (counts.get(model.vendor) ?? 0) + 1)
  const options = [...counts].map(([id, count]) => ({ id, label: platformLabel(id), count }))
  options.sort((a, b) => a.label.localeCompare(b.label, locale.value))
  return [{ id: null, label: copy.value.allVendors, count: models.value.length }, ...options]
})

const filtersActive = computed(() => selectedVendor.value !== null || selectedCategory.value !== 'all')
const cards = computed(() => models.value.flatMap(model => {
  if (selectedVendor.value !== null && selectedVendor.value !== model.vendor) return []
  const category = selectedCategory.value
  const offers = category === 'all' ? model.offers : model.offers.filter(offer => offer.mode === category)
  if (!offers.length) return []

  const billingModes = new Set(offers.map(offer => offer.mode).filter(mode => mode !== null))
  const mixed = billingModes.size > 1
  const mode = mixed ? null : billingModes.values().next().value ?? null
  return [{ ...model, offers, mode, mixed, prices: mode ? summarizePrices(mode, offers) : [] }]
}))

/**
 * 卡片分块渲染：模型数不多时整份渲染（与原来一致），超过阈值才分块，
 * 往下滚再追加，避免一次性渲染上百张卡片。
 */
const {
  visible: visibleCards,
  hasMore: hasMoreCards,
  sentinel: cardsSentinel,
} = useProgressiveList(cards)

const activeCard = computed(() => {
  if (props.loading || props.error || activeModelKey.value === null) return null
  return cards.value.find(card => card.key === activeModelKey.value) ?? null
})
const activeOffer = computed(() => {
  const offers = activeCard.value?.offers ?? []
  return offers.find(offer => offer.group.id === selectedGroupId.value) ?? offers[0]
})
const activeGroup = computed(() => {
  const offer = activeOffer.value
  return offer ? { ...offer.group, models: [offer.model] } : null
})

watch(activeCard, (card) => {
  if (!card) closeModel()
})

function effectiveRate({ group, mode }: Offer): number {
  if (mode === BILLING_MODE_IMAGE && group.image_rate_independent) return group.image_rate_multiplier ?? 1
  if (mode === BILLING_MODE_VIDEO && group.video_rate_independent) return Math.max(0, group.video_rate_multiplier ?? 1)
  return group.user_rate_multiplier ?? group.rate_multiplier
}

function summarizePrices(mode: BillingMode, offers: Offer[]): PriceSummary[] {
  const matching = offers.filter(offer => offer.mode === mode)
  const tokenBilling = mode === BILLING_MODE_TOKEN
  const kinds: PriceKind[] = tokenBilling ? ['input', 'output'] : ['request']
  const rows = matching.flatMap<PriceRow>((offer) => {
    const pricing = offer.model.pricing
    if (!pricing) return []
    const intervals = pricing.intervals ?? []
    const rate = effectiveRate(offer)
    if (tokenBilling) {
      // Compare the base context tier even when the group bills longer contexts at higher tiers.
      const baseTier = [...intervals].sort((a, b) => a.min_tokens - b.min_tokens)[0]
      const tier = baseTier ? resolveIntervalPrices(baseTier, pricing) : pricing
      return [{ rate, input: tier.input_price, output: tier.output_price, request: null }]
    }
    const tierPrices = intervals.flatMap(tier => tier.per_request_price == null ? [] : [tier.per_request_price])
    return (tierPrices.length ? tierPrices : [pricing.per_request_price]).map(request => ({
      rate,
      input: null,
      output: null,
      request,
    }))
  })
  return kinds.flatMap((kind) => {
    const amounts = rows.flatMap((row) => {
      const price = row[kind]
      if (price == null) return []
      const amount = price * row.rate
      return Number.isFinite(amount) && amount >= 0 ? [amount] : []
    })
    if (!amounts.length) return []
    const amount = amounts.reduce((minimum, price) => Math.min(minimum, price))
    const from = matching.length !== offers.length || amounts.length !== rows.length || amounts.some(price => price !== amount)
    return [{ kind, amount, from }]
  })
}

function priceLabel(kind: PriceKind, mode: BillingMode | null): string {
  if (kind === 'input') return c('plaza.price.input')
  if (kind === 'output') return c('plaza.price.output')
  return c(mode === BILLING_MODE_IMAGE ? 'plaza.price.perImage' : 'plaza.price.perRequest')
}

function displayPrice(price: PriceSummary) {
  return copy.value.formatPrice(formatScaled(price.amount, price.kind === 'request' ? 1 : 1_000_000, 2), price.from)
}

function closeModel() {
  activeModelKey.value = null
  selectedGroupId.value = null
}

function resetFilters() {
  selectedVendor.value = null
  selectedCategory.value = 'all'
}
const { showSkeleton } = useSkeleton(computed(() => props.loading))
</script>

<template>
  <div class="grid gap-4 min-w-0">
    <div v-if="showSkeleton" role="status" class="catalog-grid">
      <span class="sr-only">{{ t('modelPlaza.loading') }}</span>
      <div v-for="index in 6" :key="index" class="st-skeleton catalog-placeholder" aria-hidden="true"></div>
    </div>

    <div v-else-if="error" class="st-card catalog-state" role="alert">
      <p>{{ c('plaza.loadFailed') }}</p>
      <button type="button" class="st-btn st-btn--quiet" @click="emit('retry')">{{ c('action.retry') }}</button>
    </div>

    <template v-else>
      <section v-if="descriptionHtml" class="catalog-notes" :aria-label="copy.pricingNotes">
        <Icon name="infoCircle" size="sm" aria-hidden="true" />
        <div class="catalog-notes__body" v-html="descriptionHtml"></div>
      </section>

      <div v-if="models.length" class="st-card catalog-filters">
        <div class="catalog-filter" role="group" :aria-label="c('plaza.filter.platform')">
          <span class="catalog-filter__label" aria-hidden="true">{{ c('plaza.filter.platform') }}</span>
          <div class="catalog-filter__options">
            <button
              v-for="vendor in vendors"
              :key="vendor.id ?? ''"
              type="button"
              class="catalog-filter__option"
              :aria-pressed="vendor.id === selectedVendor"
              @click="selectedVendor = vendor.id"
            >
              <span class="grid flex-none place-items-center w-4" aria-hidden="true">
                <ProviderIcon v-if="vendor.id !== null" :provider="vendor.id" :size="15" />
                <Icon v-else name="grid" size="sm" />
              </span>
              {{ vendor.label }}
              <span class="catalog-filter__count st-num">{{ vendor.count }}</span>
            </button>
          </div>
        </div>

        <div class="catalog-filter" role="group" :aria-label="copy.billing">
          <span class="catalog-filter__label" aria-hidden="true">{{ copy.billing }}</span>
          <div class="catalog-filter__options">
            <button
              v-for="category in categories"
              :key="category"
              type="button"
              class="catalog-filter__option"
              :aria-pressed="category === selectedCategory"
              @click="selectedCategory = category"
            >{{ copy[category] }}</button>
          </div>
        </div>
      </div>

      <div v-if="models.length" class="catalog-results">
        <p class="catalog-results__count st-num" role="status">{{ copy.modelCount(cards.length) }}</p>
        <p v-if="cards.length" class="catalog-results__hint">{{ copy.standard }}</p>
      </div>

      <!-- 分块渲染的哨兵：滚到这里再追加一批，见 useProgressiveList -->
      <div v-if="cards.length" ref="gridEl" class="catalog-grid">
        <article v-for="card in visibleCards" :key="card.key" class="st-card flex flex-col gap-3 min-w-0 p-3.5">
          <header class="catalog-card__header">
            <span class="catalog-card__mark" aria-hidden="true">
              <ProviderIcon :provider="card.vendor" :size="21" />
            </span>
            <div class="catalog-card__identity">
              <span class="catalog-card__vendor">{{ platformLabel(card.vendor) }}</span>
              <h2 class="catalog-card__name">{{ card.name }}</h2>
            </div>
            <button
              type="button"
              class="st-icon-btn catalog-card__copy"
              :title="t('modelPlaza.table.copyModelId', { model: card.name })"
              :aria-label="t('modelPlaza.table.copyModelId', { model: card.name })"
              @click="copyToClipboard(card.name)"
            ><Icon name="copy" size="sm" aria-hidden="true" /></button>
          </header>

          <div class="catalog-card__billing">
            <div class="catalog-card__billing-meta">
              <span v-if="card.mode">{{ copy[card.mode] }}</span>
              <span v-else-if="card.mixed">{{ copy.mixed }}</span>
              <span v-if="card.mode === BILLING_MODE_TOKEN && card.prices.length">{{ c('plaza.unit') }}</span>
            </div>
            <dl v-if="card.prices.length" class="catalog-card__prices">
              <div v-for="price in card.prices" :key="price.kind">
                <dt>{{ priceLabel(price.kind, card.mode) }}</dt>
                <dd class="st-num">{{ displayPrice(price) }}</dd>
              </div>
            </dl>
            <p v-else-if="!card.mixed" class="catalog-card__no-price">{{ t('modelPlaza.detail.noPricing') }}</p>
          </div>

          <footer class="catalog-card__footer">
            <span>{{ copy.groupCount(card.offers.length) }}</span>
            <button
              type="button"
              class="catalog-card__details"
              aria-haspopup="dialog"
              :aria-label="copy.openModel(card.name)"
              @click="activeModelKey = card.key"
            >
              {{ copy.viewGroups }} <Icon name="chevronRight" size="xs" aria-hidden="true" />
            </button>
          </footer>
        </article>

        <!-- 分块渲染的哨兵：滚到附近再追加一批（见 useProgressiveList） -->
        <span v-if="hasMoreCards" ref="cardsSentinel" class="catalog-grid__sentinel" aria-hidden="true"></span>
      </div>

      <div v-else class="st-card catalog-state">
        <p>{{ filtersActive ? c('plaza.empty') : copy.noModels }}</p>
        <button v-if="filtersActive" type="button" class="st-btn st-btn--quiet" @click="resetFilters">
          {{ c('action.clearFilters') }}
        </button>
      </div>
    </template>

    <BaseDialog :show="activeCard !== null" :title="activeCard?.name ?? ''" width="wide" @close="closeModel">
      <div v-if="activeCard && activeGroup" class="grid gap-3 min-w-0">
        <div v-if="activeCard.offers.length > 1" class="catalog-dialog__groups" role="group" :aria-label="c('plaza.filter.group')">
          <button
            v-for="offer in activeCard.offers"
            :key="offer.group.id"
            type="button"
            class="st-btn st-btn--sm"
            :class="activeGroup.id === offer.group.id ? 'st-btn--primary' : 'st-btn--quiet'"
            :aria-pressed="activeGroup.id === offer.group.id"
            @click="selectedGroupId = offer.group.id"
          >{{ offer.group.name }}</button>
        </div>
        <PlazaGroupSection :key="activeGroup.id" :group="activeGroup" />
      </div>
    </BaseDialog>
  </div>
</template>

<style scoped>

.catalog-notes {
  display: flex;
  align-items: start;
  gap: 10px;
  padding: 12px 14px;
  border-inline-start: 3px solid var(--st-brand-line);
  border-radius: var(--st-r-xs);
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
  font-size: 0.875rem;
}
.catalog-notes > svg { flex: none; margin-top: 3px; color: var(--st-brand-text); }
.catalog-notes__body { min-width: 0; overflow-x: auto; overflow-wrap: anywhere; }
.catalog-notes__body :deep(p + p) { margin-top: 0.5em; }
.catalog-notes__body :deep(a) { color: var(--st-brand-text); text-decoration: underline; }
.catalog-notes__body :deep(ul) { list-style: disc; padding-inline-start: 1.4em; }
.catalog-notes__body :deep(ol) { list-style: decimal; padding-inline-start: 1.4em; }

.catalog-filters { padding-inline: 16px; }
.catalog-filter {
  display: grid;
  grid-template-columns: minmax(5.5rem, max-content) minmax(0, 1fr);
  align-items: baseline;
  gap: 8px 12px;
  padding-block: 9px;
}
.catalog-filter + .catalog-filter { border-top: 1px solid var(--st-line); }
.catalog-filter__label { color: var(--st-ink-2); font-size: 0.8rem; font-weight: 600; }
.catalog-filter__options, .catalog-dialog__groups { display: flex; flex-wrap: wrap; gap: 5px; }
.catalog-filter__option {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  min-width: 0;
  padding: 5px 9px;
  border: 1px solid transparent;
  border-radius: var(--st-r-xs);
  color: var(--st-ink-2);
  font-size: 0.83rem;
  text-align: start;
  overflow-wrap: anywhere;
}
.catalog-filter__option:hover { background: var(--st-bg-soft); color: var(--st-ink); }
.catalog-filter__option[aria-pressed='true'] {
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
  color: var(--st-ink);
}

.catalog-filter__count {
  min-width: 1.25rem;
  padding-inline: 4px;
  border-radius: var(--st-r-xs);
  background: var(--st-bg-sink);
  text-align: center;
  font-size: 0.7rem;
}
.catalog-filter__option:focus-visible, .catalog-card__details:focus-visible, .catalog-card__copy:focus-visible {
  outline: 2px solid var(--st-brand-text);
  outline-offset: 2px;
}

.catalog-results { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 16px; }
.catalog-results__count { color: var(--st-ink); font-size: 0.875rem; font-weight: 650; }
.catalog-results__hint { color: var(--st-ink-2); font-size: 0.8rem; }
.catalog-grid__sentinel { grid-column: 1 / -1; display: block; height: 1px; }
.catalog-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 16.5rem), 1fr)); gap: var(--st-console-gap, 16px); }
.catalog-placeholder { min-height: 176px; border-radius: var(--st-r-md); }
.catalog-state { display: grid; justify-items: center; gap: 12px; padding: 32px 16px; color: var(--st-ink-2); text-align: center; }


.catalog-card__header { display: flex; align-items: center; gap: 9px; }
.catalog-card__mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-sm);
  background: var(--st-bg-soft);
  color: var(--st-ink);
}
.catalog-card__identity { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.catalog-card__vendor { color: var(--st-ink-2); font-size: 0.75rem; }
.catalog-card__name { color: var(--st-ink); font-family: var(--st-font-mono); font-size: 0.875rem; font-weight: 650; line-height: 1.3; }
.catalog-card__copy { flex: none; width: 36px; height: 36px; }
.catalog-card__billing {
  display: grid;
  align-content: start;
  gap: 7px;
  flex: 1;
  padding: 8px 10px;
  border-radius: var(--st-r-sm);
  background: var(--st-bg-soft);
}
.catalog-card__billing-meta, .catalog-card__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 8px;
  color: var(--st-ink-2);
  font-size: 0.75rem;
}
.catalog-card__billing-meta:empty { display: none; }
.catalog-card__prices { display: flex; flex-wrap: wrap; gap: 6px 16px; }
.catalog-card__prices dt, .catalog-card__no-price { color: var(--st-ink-2); font-size: 0.75rem; }
.catalog-card__prices dd { color: var(--st-ink); font-size: 0.92rem; font-weight: 650; overflow-wrap: anywhere; }
.catalog-card__details {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
  border-radius: var(--st-r-xs);
  color: var(--st-brand-text);
  font-weight: 650;
  text-align: start;
}
.catalog-card__details:hover { text-decoration: underline; }

.catalog-dialog__groups .st-btn { height: auto; min-height: 36px; white-space: normal; overflow-wrap: anywhere; }

@media (max-width: 600px) {
  .catalog-filters { padding-inline: 12px; }
  .catalog-filter { grid-template-columns: minmax(0, 1fr); }
  .catalog-filter__option, .catalog-card__details, .catalog-dialog__groups .st-btn { min-height: 44px; }
  .catalog-card__copy { width: 44px; height: 44px; }
}
</style>
