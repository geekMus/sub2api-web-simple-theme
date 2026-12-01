<template>
  <div v-if="loading" class="catalog__grid" aria-busy="true">
    <div v-for="i in 6" :key="i" class="st-skeleton catalog__skeleton"></div>
  </div>
  <div v-else-if="error" class="st-card st-card--pad catalog__state" role="alert">
    <p>{{ c('plaza.loadFailed') }}</p>
    <button type="button" class="st-btn st-btn--quiet st-btn--sm" @click="emit('retry')">{{ c('action.retry') }}</button>
  </div>
  <div v-else class="catalog">
    <aside class="catalog__vendors" :aria-label="t('modelPlaza.catalog.vendors')">
      <h2>{{ t('modelPlaza.catalog.vendors') }}</h2>
      <div class="catalog__vendor-list">
        <button
          v-for="vendor in vendorOptions"
          :key="vendor.id"
          type="button"
          class="catalog__vendor"
          :aria-pressed="selectedVendor === vendor.id"
          @click="selectedVendor = vendor.id"
        >
          <span class="catalog__vendor-icon" aria-hidden="true">
            <Icon v-if="!vendor.id" name="grid" size="sm" />
            <ProviderIcon v-else :provider="vendor.id" :size="16" />
          </span>
          <span>{{ vendor.label }}</span>
          <span class="catalog__vendor-count st-num">{{ vendor.count }}</span>
        </button>
      </div>
    </aside>

    <div class="catalog__main">
      <div class="catalog__toolbar">
        <div class="st-seg catalog__categories" role="group" :aria-label="t('modelPlaza.catalog.categories')">
          <button
            v-for="category in categories"
            :key="category"
            type="button"
            class="st-seg__item"
            :class="{ 'st-seg__item--active': selectedCategory === category }"
            :aria-pressed="selectedCategory === category"
            @click="selectedCategory = category"
          >{{ categoryLabel(category) }}</button>
        </div>
        <span class="catalog__count st-num" role="status">{{ t('modelPlaza.catalog.modelTotal', cards.length) }}</span>
      </div>
      <p class="catalog__hint">{{ t('modelPlaza.catalog.priceHint') }}</p>
      <div v-if="descriptionHtml" class="catalog__note st-card" v-html="descriptionHtml"></div>

      <div v-if="cards.length" class="catalog__grid">
        <article v-for="card in cards" :key="card.key" class="st-card catalog-card">
          <div class="catalog-card__meta">
            <span class="catalog-card__vendor"><ProviderIcon :provider="card.vendor" :size="16" />{{ platformLabel(card.vendor) }}</span>
            <span class="catalog-card__mode">{{ categoryLabel(card.mode) }}</span>
          </div>
          <div class="catalog-card__name">
            <h2>{{ card.name }}</h2>
            <button
              type="button"
              class="st-icon-btn catalog-card__copy"
              :title="t('modelPlaza.table.copyModelId', { model: card.name })"
              :aria-label="t('modelPlaza.table.copyModelId', { model: card.name })"
              @click="copyToClipboard(card.name)"
            ><Icon name="copy" size="sm" aria-hidden="true" /></button>
          </div>
          <dl v-if="card.prices.some(price => price.value != null)" class="catalog-card__prices">
            <div v-for="price in card.prices" :key="price.label">
              <dt>{{ price.label }}</dt>
              <dd><strong class="st-num">{{ formatScaled(price.value, 1) }}</strong><small v-if="price.value != null">{{ t('modelPlaza.catalog.from') }}</small></dd>
            </div>
          </dl>
          <p v-else class="catalog-card__unpriced">{{ t('modelPlaza.catalog.unpriced') }}</p>
          <footer class="catalog-card__foot">
            <span>
              {{ t('modelPlaza.catalog.groupTotal', card.offers.length) }}
              <template v-if="card.tiered"> · {{ c('plaza.price.tier') }}</template>
            </span>
            <button
              type="button"
              class="catalog-card__select"
              aria-haspopup="dialog"
              :aria-label="t('modelPlaza.catalog.openModel', { model: card.name })"
              @click="openModel(card)"
            >{{ t('modelPlaza.catalog.chooseGroup') }} <span aria-hidden="true">↗</span></button>
          </footer>
        </article>
      </div>
      <div v-else class="st-card st-card--pad catalog__state">
        <p>{{ c('plaza.empty') }}</p>
        <button v-if="selectedVendor || selectedCategory !== 'all'" type="button" class="st-btn st-btn--quiet st-btn--sm" @click="resetFilters">
          {{ c('action.clearFilters') }}
        </button>
      </div>
    </div>

    <BaseDialog :show="activeCard !== null" :title="activeCard?.name ?? ''" :eyebrow="t('modelPlaza.catalog.chooseGroup')" width="wide" @close="activeCard = null">
      <div v-if="activeCard" class="catalog__dialog">
        <div class="catalog__groups" role="group" :aria-label="c('plaza.filter.group')">
          <button
            v-for="offer in activeCard.offers"
            :key="offer.group.id"
            type="button"
            class="st-btn st-btn--sm"
            :class="offer.group.id === selectedGroupId ? 'st-btn--primary' : 'st-btn--quiet'"
            :aria-pressed="offer.group.id === selectedGroupId"
            @click="selectedGroupId = offer.group.id"
          >{{ offer.group.name }}</button>
        </div>
        <PlazaGroupSection v-if="selectedGroup" :key="selectedGroup.id" :group="selectedGroup" />
      </div>
    </BaseDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { useI18n } from 'vue-i18n'
import type { ModelPlazaGroup, ModelPlazaResponse, PlazaModel } from '@/api/modelPlaza'
import { BILLING_MODE_IMAGE, BILLING_MODE_PER_REQUEST, BILLING_MODE_TOKEN, BILLING_MODE_VIDEO, type BillingMode } from '@/constants/channel'
import { useMiscCopy } from '@/composables/copy/misc'
import { useClipboard } from '@/composables/useClipboard'
import BaseDialog from '@/theme/components/common/BaseDialog.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import ProviderIcon from '@/theme/components/icons/ProviderIcon.vue'
import { platformLabel } from '@/utils/platformColors'
import { formatScaled, resolveIntervalPrices } from '@/utils/pricing'
import PlazaGroupSection from './PlazaGroupSection.vue'

type Category = 'all' | BillingMode
type Offer = { group: ModelPlazaGroup; model: PlazaModel; mode: BillingMode }
type CatalogModel = { key: string; vendor: string; name: string; offers: Offer[] }
type CatalogPrice = { label: string; value: number | null }
type CatalogCard = CatalogModel & { mode: BillingMode; prices: CatalogPrice[]; tiered: boolean }

const props = defineProps<{ response: ModelPlazaResponse | null; loading: boolean; error: boolean }>()
const emit = defineEmits<{ retry: [] }>()
const { c } = useMiscCopy()
const { t } = useI18n()
const { copyToClipboard } = useClipboard()
const categories: Category[] = ['all', BILLING_MODE_TOKEN, BILLING_MODE_IMAGE, BILLING_MODE_PER_REQUEST, BILLING_MODE_VIDEO]
const selectedCategory = ref<Category>('all')
const selectedVendor = ref('')
const activeCard = ref<CatalogCard | null>(null)
const selectedGroupId = ref<number | null>(null)

const descriptionHtml = computed(() => {
  const description = props.response?.description?.trim()
  return description ? DOMPurify.sanitize(marked.parse(description) as string) : ''
})

const models = computed(() => {
  const entries = new Map<string, CatalogModel>()
  for (const group of props.response?.groups ?? []) {
    for (const model of group.models ?? []) {
      const vendor = model.platform || group.platform || 'api'
      const key = JSON.stringify([vendor, model.name])
      let entry = entries.get(key)
      if (!entry) {
        entry = { key, vendor, name: model.name, offers: [] }
        entries.set(key, entry)
      }
      if (!entry.offers.some(offer => offer.group.id === group.id)) {
        entry.offers.push({ group, model, mode: model.pricing?.billing_mode || BILLING_MODE_TOKEN })
      }
    }
  }
  return [...entries.values()]
})

const vendorOptions = computed(() => {
  const counts = new Map<string, number>()
  for (const model of models.value) counts.set(model.vendor, (counts.get(model.vendor) ?? 0) + 1)
  return [
    { id: '', label: t('modelPlaza.catalog.allVendors'), count: models.value.length },
    ...[...counts].map(([id, count]) => ({ id, label: platformLabel(id), count }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  ]
})

const cards = computed<CatalogCard[]>(() => models.value.flatMap(model => {
  if (selectedVendor.value && model.vendor !== selectedVendor.value) return []
  const offers = selectedCategory.value === 'all'
    ? model.offers
    : model.offers.filter(offer => offer.mode === selectedCategory.value)
  const mode = offers.find(offer => offer.model.pricing)?.mode ?? offers[0]?.mode
  if (!mode) return []
  const matchingOffers = offers.filter(offer => offer.mode === mode)
  return [{
    ...model,
    mode,
    offers,
    prices: startingPrices(mode, matchingOffers),
    tiered: mode === BILLING_MODE_TOKEN && matchingOffers.some(offer => (offer.model.pricing?.intervals?.length ?? 0) > 1),
  }]
}))

const selectedGroup = computed(() => {
  const offer = activeCard.value?.offers.find(item => item.group.id === selectedGroupId.value)
  return offer ? { ...offer.group, models: [offer.model] } : null
})

function categoryLabel(category: Category) {
  return t('modelPlaza.catalog.' + category)
}

function startingPrices(mode: BillingMode, offers: Offer[]): CatalogPrice[] {
  if (mode === BILLING_MODE_TOKEN) {
    return (['input_price', 'output_price'] as const).map(field => ({
      label: t(field === 'input_price' ? 'modelPlaza.catalog.inputUnit' : 'modelPlaza.catalog.outputUnit'),
      value: minimum(offers.flatMap(({ group, model }) => {
        const pricing = model.pricing
        if (!pricing) return []
        const prices = pricing.intervals?.length ? pricing.intervals.map(tier => resolveIntervalPrices(tier, pricing)) : [pricing]
        const rate = group.user_rate_multiplier ?? group.rate_multiplier
        return prices.map(price => price[field] == null ? null : price[field] * rate * 1_000_000)
      })),
    }))
  }
  return [{
    label: t(mode === BILLING_MODE_IMAGE ? 'modelPlaza.catalog.imageUnit' : 'modelPlaza.catalog.requestUnit'),
    value: minimum(offers.flatMap(({ group, model }) => {
      const pricing = model.pricing
      if (!pricing) return []
      const tierPrices = (pricing.intervals ?? []).map(tier => tier.per_request_price).filter(price => price != null)
      let rate = group.user_rate_multiplier ?? group.rate_multiplier
      if (mode === BILLING_MODE_IMAGE && group.image_rate_independent) rate = group.image_rate_multiplier ?? 1
      if (mode === BILLING_MODE_VIDEO && group.video_rate_independent) rate = Math.max(0, group.video_rate_multiplier ?? 1)
      return (tierPrices.length ? tierPrices : [pricing.per_request_price]).map(price => price == null ? null : price * rate)
    })),
  }]
}

function minimum(prices: (number | null)[]) {
  const known = prices.filter((price): price is number => price != null && Number.isFinite(price))
  return known.length ? Math.min(...known) : null
}

function openModel(card: CatalogCard) {
  selectedGroupId.value = card.offers[0].group.id
  activeCard.value = card
}

function resetFilters() {
  selectedVendor.value = ''
  selectedCategory.value = 'all'
}
</script>

<style scoped>
.catalog { display: grid; grid-template-columns: 166px minmax(0, 1fr); align-items: start; gap: 20px; }
.catalog__main { container-type: inline-size; min-width: 0; }
.catalog__vendors h2 { margin: 6px 10px 12px; font-size: 0.8rem; font-weight: 600; color: var(--st-ink-2); }
.catalog__vendor-list { display: grid; gap: 4px; }
.catalog__vendor { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 6px 9px; border: 1px solid transparent; border-radius: var(--st-r-sm); color: var(--st-ink-2); text-align: left; font-size: 0.86rem; cursor: pointer; }
.catalog__vendor:hover { background: var(--st-bg-soft); }
.catalog__vendor[aria-pressed="true"] { border-color: var(--st-brand-line); background: var(--st-brand-soft); color: var(--st-brand-text); }
.catalog__vendor-icon { display: grid; flex: none; place-items: center; width: 24px; height: 24px; border: 1px solid var(--st-line); border-radius: 7px; }
.catalog__vendor-count { margin-inline-start: auto; color: var(--st-ink-3); font-size: 0.76rem; }
.catalog__toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; }
.catalog__categories { flex-wrap: wrap; }
.catalog__count, .catalog__hint { color: var(--st-ink-2); font-size: 0.82rem; }
.catalog__hint { margin: 12px 0 16px; }
.catalog__note { padding: 12px 16px; margin-bottom: 14px; color: var(--st-ink-2); font-size: 0.84rem; overflow-wrap: anywhere; }
.catalog__note :deep(a) { color: var(--st-brand-text); text-decoration: underline; }
.catalog__grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.catalog__skeleton { min-height: 204px; border-radius: var(--st-r-md); }
.catalog__state { display: grid; justify-items: center; gap: 12px; padding-block: 36px; text-align: center; color: var(--st-ink-2); }
.catalog-card { display: flex; flex-direction: column; gap: 9px; min-width: 0; min-height: 204px; padding: 15px 16px 12px; }
.catalog-card:hover, .catalog-card:focus-within { border-color: var(--st-brand-line); }
.catalog-card__meta, .catalog-card__name, .catalog-card__foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.catalog-card__meta, .catalog-card__foot { color: var(--st-ink-2); font-size: 0.78rem; }
.catalog-card__vendor { display: inline-flex; align-items: center; gap: 7px; min-width: 0; overflow-wrap: anywhere; }
.catalog-card__mode { flex: none; padding: 3px 6px; border-radius: var(--st-r-xs); background: var(--st-bg-soft); }
.catalog-card__name h2 { min-width: 0; margin: 0; color: var(--st-ink); font-size: 1.05rem; font-weight: 700; overflow-wrap: anywhere; }
.catalog-card__copy { z-index: 1; flex: none; width: 30px; height: 30px; color: var(--st-ink-2); }
.catalog-card__prices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 0 0 5px; }
.catalog-card__prices dt, .catalog-card__unpriced { color: var(--st-ink-2); font-size: 0.75rem; }
.catalog-card__prices dd { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px; margin: 2px 0 0; }
.catalog-card__prices strong { color: var(--st-ink); font-size: clamp(1.16rem, 2vw, 1.65rem); line-height: 1.2; overflow-wrap: anywhere; }
.catalog-card__prices small { color: var(--st-ink-3); }
.catalog-card__prices small:lang(en) { order: -1; }
.catalog-card__foot { margin-top: auto; padding-top: 10px; border-top: 1px solid var(--st-line); }
.catalog-card__select { flex: none; color: var(--st-brand-text); font-weight: 600; cursor: pointer; }
.catalog-card__select::after { position: absolute; inset: 0; content: ''; border-radius: var(--st-r-md); }
.catalog-card__select:focus-visible::after { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.catalog__dialog { display: grid; gap: 16px; }
.catalog__groups { display: flex; flex-wrap: wrap; gap: 8px; }
@container (max-width: 900px) { .catalog__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (max-width: 530px) { .catalog__grid { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 760px) {
  .catalog { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .catalog__vendor-list { display: flex; overflow-x: auto; }
  .catalog__vendor { flex: none; min-height: 44px; white-space: nowrap; }
  .catalog__categories .st-seg__item { min-height: 44px; }
  .catalog-card__copy { width: 44px; height: 44px; }
}
</style>
