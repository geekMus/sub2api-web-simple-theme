<script setup lang="ts">
import { useSkeleton } from '@/composables/useSkeleton'
import { computed, onBeforeUnmount, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import DOMPurify from 'dompurify'
import { marked } from 'marked'
import type { ModelPlazaGroup, ModelPlazaResponse, PlazaModel } from '@/api/modelPlaza'
import { useMiscCopy } from '@/composables/copy/misc'
import { useClipboard } from '@/composables/useClipboard'
import { useAppStore } from '@/stores/app'
import { hasPeakRate, formatPeakRateWindow, serverTimezoneLabel } from '@/utils/peak-rate'
import {
  BILLING_MODE_IMAGE,
  BILLING_MODE_PER_REQUEST,
  BILLING_MODE_TOKEN,
  BILLING_MODE_VIDEO,
  type BillingMode,
} from '@/constants/channel'
import BaseDialog from '@/theme/components/common/BaseDialog.vue'
import ModelIcon from '@/theme/components/common/ModelIcon.vue'
import { resolveModelIcon } from '@/theme/components/common/modelIcon'
import Icon from '@/theme/components/icons/Icon.vue'
import ProviderIcon from '@/theme/components/icons/ProviderIcon.vue'
import { platformAccentColor, platformLabel } from '@/utils/platformColors'
import { formatScaled, resolveIntervalPrices } from '@/utils/pricing'
import { useProgressiveList } from '@/theme/composables/useProgressiveList'
import { AccordionContent, AccordionHeader, AccordionItem, AccordionRoot, AccordionTrigger } from 'reka-ui'

type Offer = { group: ModelPlazaGroup; model: PlazaModel; mode: BillingMode | null }
type CatalogModel = { key: string; vendor: string; name: string; offers: Offer[] }
type PriceKind = 'input' | 'output' | 'request'
type PriceSummary = { kind: PriceKind; amount: number; officialAmount: number | null; from: boolean }
type PriceRow = Record<PriceKind, number | null> & {
  rate: number
  officialInput: number | null
  officialOutput: number | null
}

const props = defineProps<{
  response: ModelPlazaResponse | null
  loading: boolean
  error: boolean
}>()
const emit = defineEmits<{ retry: [] }>()

const { c } = useMiscCopy()
const { t, locale } = useI18n()
const appStore = useAppStore()
const { copyToClipboard } = useClipboard()
const modes = [BILLING_MODE_TOKEN, BILLING_MODE_IMAGE, BILLING_MODE_PER_REQUEST, BILLING_MODE_VIDEO]
const categories = ['all', ...modes] as const
const selectedCategory = shallowRef<(typeof categories)[number]>('all')
const selectedVendor = shallowRef<string | null>(null)
const activeModelKey = shallowRef<string | null>(null)
const copiedKey = shallowRef<string | null>(null)
let copyResetTimer: ReturnType<typeof setTimeout> | undefined

const isZh = computed(() => locale.value.toLowerCase().startsWith('zh'))

const zh = {
  allVendors: '全部厂商',
  billing: '计费方式',
  all: '全部方式',
  token: '按 Token',
  image: '按图片',
  per_request: '按次',
  video: '按视频',
  mixed: '计费方式随分组而异',
  standard: '卡片展示最低可用实付价（基础档）与官方原价参照。',
  colType: '类型',
  originalPrice: '原价',
  currentPrice: '当前价',
  unitToken: '/1M',
  exclusive: '专属',
  subscription: '订阅',
  peak: (multiplier: string) => '峰值 ×' + multiplier,
  dialogNote: '原价为渠道标价，实付价 = 原价 × 分组倍率。Token 展示基础档、标准时段价格；高峰与长上下文阶梯以分组提示为准。',
  pricingNotes: '价格说明',
  noModels: '暂时没有可用模型。',
  dialogTitle: '模型详情',
  fieldOfficial: '官方参考',
  viewGroups: '查看定价',
  fromPrefix: '',
  fromSuffix: '起',
  officialShort: '官方',
  cacheSupported: '支持缓存',
  standardBilling: '标准计费',
  perUnitBilling: '按次 / 媒体结算',
  copyId: '复制 ID',
  copied: '已复制',
  best: '最低',
  officialRefLine: (input: string, output: string) => `${input} / ${output}`,
  rateFrom: (rate: number) => `${rate}x 起`,
  rateExact: (rate: number) => `${rate}x`,
  modelCount: (count: number) => `${count} 个模型`,
  groupCount: (count: number) => `${count} 个可用分组`,
  openModel: (model: string) => `查看 ${model} 的分组定价`,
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
  standard: 'Cards show lowest available base-tier rates with official reference pricing.',
  colType: 'Type',
  originalPrice: 'List price',
  currentPrice: 'Your price',
  unitToken: '/1M',
  exclusive: 'Exclusive',
  subscription: 'Subscription',
  peak: (multiplier: string) => 'Peak ×' + multiplier,
  dialogNote: 'List price is the channel price; your price = list × group multiplier. Token prices use the base tier and standard hours; peak hours and long-context tiers follow the group notes.',
  pricingNotes: 'Pricing notes',
  noModels: 'No models are available yet.',
  dialogTitle: 'Model details',
  fieldOfficial: 'Official',
  viewGroups: 'View pricing',
  fromPrefix: 'From',
  fromSuffix: '',
  officialShort: 'Official',
  cacheSupported: 'Cache supported',
  standardBilling: 'Standard billing',
  perUnitBilling: 'Unit / media billing',
  copyId: 'Copy ID',
  copied: 'Copied',
  best: 'Best',
  officialRefLine: (input: string, output: string) => `${input} / ${output}`,
  rateFrom: (rate: number) => `From ${rate}x`,
  rateExact: (rate: number) => `${rate}x`,
  modelCount: (count: number) => count + (count === 1 ? ' model' : ' models'),
  groupCount: (count: number) => count + (count === 1 ? ' group' : ' groups'),
  openModel: (model: string) => `View group pricing for ${model}`,
}
const copy = computed(() => (isZh.value ? zh : en))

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

function offerHasCache(offer: Offer): boolean {
  const p = offer.model.pricing
  if (!p) return false
  if (
    p.cache_read_price != null ||
    p.cache_write_price != null ||
    p.cache_write_1h_price != null ||
    p.cache_write_12h_price != null
  ) {
    return true
  }
  return (p.intervals ?? []).some(
    (iv) =>
      iv.cache_read_price != null ||
      iv.cache_write_price != null ||
      iv.cache_write_1h_price != null ||
      iv.cache_write_12h_price != null
  )
}

const cards = computed(() => {
  const list = models.value.flatMap(model => {
    if (selectedVendor.value !== null && selectedVendor.value !== model.vendor) return []
    const category = selectedCategory.value
    const offers = category === 'all' ? model.offers : model.offers.filter(offer => offer.mode === category)
    if (!offers.length) return []

    const billingModes = new Set(offers.map(offer => offer.mode).filter(mode => mode !== null))
    const mixed = billingModes.size > 1
    const mode = mixed ? null : billingModes.values().next().value ?? null
    const offerRates = offers.map(effectiveRate).filter((r) => Number.isFinite(r) && r >= 0)
    const minRate = offerRates.length ? Math.min(...offerRates) : 1
    const rateVaries = offerRates.some((r) => r !== minRate)
    const hasCache = mode === BILLING_MODE_TOKEN && offers.some(offerHasCache)
    const icon = resolveModelIcon(model.name)
    const markAccent = icon.info?.color && !icon.isDarkMono ? icon.info.color : null
    return [{
      ...model,
      offers,
      mode,
      mixed,
      minRate,
      rateVaries,
      hasCache,
      markAccent,
      prices: mode ? summarizePrices(mode, offers) : [],
    }]
  })

  if (selectedVendor.value === null) {
    list.sort((a, b) => platformLabel(a.vendor).localeCompare(platformLabel(b.vendor), locale.value))
  }
  return list
})

const vendorTotals = computed(() => {
  const counts = new Map<string, number>()
  for (const card of cards.value) counts.set(card.vendor, (counts.get(card.vendor) ?? 0) + 1)
  return counts
})

const showVendorShelves = computed(() => selectedVendor.value === null && vendorTotals.value.size > 1)

/**
 * 卡片分块渲染：模型数不多时整份渲染（与原来一致），超过阈值才分块，
 * 往下滚再追加，避免一次性渲染上百张卡片。
 */
const {
  visible: visibleCards,
  hasMore: hasMoreCards,
  sentinel: cardsSentinel,
} = useProgressiveList(cards)

const renderedSections = computed(() => {
  if (!showVendorShelves.value) {
    return [{
      key: 'flat',
      showHead: false,
      vendor: '',
      label: '',
      accent: '',
      total: 0,
      items: visibleCards.value,
    }]
  }
  const sections: Array<{
    key: string
    showHead: boolean
    vendor: string
    label: string
    accent: string
    total: number
    items: typeof visibleCards.value
  }> = []
  const byVendor = new Map<string, (typeof sections)[number]>()
  for (const card of visibleCards.value) {
    let section = byVendor.get(card.vendor)
    if (!section) {
      section = {
        key: card.vendor,
        showHead: true,
        vendor: card.vendor,
        label: platformLabel(card.vendor),
        accent: platformAccentColor(card.vendor),
        total: vendorTotals.value.get(card.vendor) ?? 0,
        items: [],
      }
      byVendor.set(card.vendor, section)
      sections.push(section)
    }
    section.items.push(card)
  }
  return sections
})

const activeCard = computed(() => {
  if (props.loading || props.error || activeModelKey.value === null) return null
  return cards.value.find(card => card.key === activeModelKey.value) ?? null
})
interface DialogPriceLine {
  key: string
  label: string
  original: number
  kind: 'token' | 'request'
}

interface DialogOffer {
  offer: Offer
  rate: number
  isBest: boolean
  lines: DialogPriceLine[]
  unit: string
}

const dialogOffers = computed<DialogOffer[]>(() => {
  const offers = activeCard.value?.offers ?? []
  const mapped = offers
    .map((offer) => {
      const lines = buildDialogLines(offer)
      return {
        offer,
        rate: effectiveRate(offer),
        lines,
        unit: offer.mode === BILLING_MODE_TOKEN ? copy.value.unitToken : '',
      }
    })
    .sort((a, b) => a.rate - b.rate || a.offer.group.name.localeCompare(b.offer.group.name, locale.value))
  const minRate = mapped.length ? mapped[0].rate : 1
  const varies = mapped.some((row) => row.rate !== minRate)
  return mapped.map((row) => ({
    ...row,
    isBest: mapped.length > 1 && varies && row.rate === minRate,
  }))
})

/** 默认展开全部分组；换模型时 Accordion 靠 :key 重建，展开状态回到默认。 */
const dialogGroupValues = computed(() => dialogOffers.value.map(row => String(row.offer.group.id)))

const dialogOfficialSummary = computed(() => {
  const card = activeCard.value
  if (!card || card.mode !== BILLING_MODE_TOKEN) return ''
  const officialInputs: number[] = []
  const officialOutputs: number[] = []
  for (const offer of card.offers) {
    const official = offer.model.official_pricing
    if (!official) continue
    const base = official.intervals?.length
      ? [...official.intervals].sort((a, b) => a.min_tokens - b.min_tokens)[0]
      : null
    const inp = base?.input_price ?? official.input_price
    const out = base?.output_price ?? official.output_price
    if (inp != null && Number.isFinite(inp)) officialInputs.push(inp)
    if (out != null && Number.isFinite(out)) officialOutputs.push(out)
  }
  if (!officialInputs.length && !officialOutputs.length) return ''
  const inText = officialInputs.length ? formatScaled(Math.min(...officialInputs), 1_000_000, 2) : '-'
  const outText = officialOutputs.length ? formatScaled(Math.min(...officialOutputs), 1_000_000, 2) : '-'
  return copy.value.officialRefLine(inText, outText)
})

/** 计费方式图标：身份区一眼能看出按 Token / 图片 / 视频 / 按次。 */
const modeIcon = computed(() => {
  const mode = activeCard.value?.mode
  if (mode === BILLING_MODE_IMAGE) return 'sparkles'
  if (mode === BILLING_MODE_VIDEO) return 'play'
  if (mode === BILLING_MODE_PER_REQUEST) return 'calculator'
  if (mode === BILLING_MODE_TOKEN) return 'cpu'
  return 'swap'
})

watch(activeCard, (card) => {
  if (!card) closeModel()
})

function effectiveRate({ group, mode }: Offer): number {
  if (mode === BILLING_MODE_IMAGE && group.image_rate_independent) return group.image_rate_multiplier ?? 1
  if (mode === BILLING_MODE_VIDEO && group.video_rate_independent) return Math.max(0, group.video_rate_multiplier ?? 1)
  return group.user_rate_multiplier ?? group.rate_multiplier
}

function buildDialogLines(offer: Offer): DialogPriceLine[] {
  const pricing = offer.model.pricing
  if (!pricing) return []
  if (offer.mode === BILLING_MODE_TOKEN) {
    const baseTier = [...(pricing.intervals ?? [])].sort((a, b) => a.min_tokens - b.min_tokens)[0]
    const tier = baseTier ? resolveIntervalPrices(baseTier, pricing) : pricing
    const lines: DialogPriceLine[] = []
    const push = (key: string, label: string, value: number | null | undefined) => {
      if (value == null || !Number.isFinite(value)) return
      lines.push({ key, label, original: value, kind: 'token' })
    }
    push('input', priceLabel('input', offer.mode), tier.input_price)
    push('output', priceLabel('output', offer.mode), tier.output_price)
    push('cacheWrite5m', t('availableChannels.pricing.cacheWrite5mPrice'), tier.cache_write_price)
    push('cacheWrite1h', t('availableChannels.pricing.cacheWrite1hPrice'), tier.cache_write_1h_price)
    push('cacheWrite12h', t('availableChannels.pricing.cacheWrite12hPrice'), tier.cache_write_12h_price)
    push('cacheRead', t('availableChannels.pricing.cacheReadPrice'), tier.cache_read_price)
    if (pricing.image_input_price != null && pricing.image_input_price > 0) {
      push('imageInput', t('availableChannels.pricing.imageInputPrice'), pricing.image_input_price)
    }
    if (pricing.image_output_price != null && pricing.image_output_price > 0) {
      push('imageOutput', t('availableChannels.pricing.imageOutputPrice'), pricing.image_output_price)
    }
    return lines
  }
  const request = offer.mode === BILLING_MODE_IMAGE
    ? pricing.image_output_price ?? pricing.per_request_price
    : pricing.per_request_price
  if (request == null) return []
  return [{
    key: 'request',
    label: offer.mode === BILLING_MODE_VIDEO
      ? t('availableChannels.pricing.videoPrice')
      : priceLabel('request', offer.mode),
    original: request,
    kind: 'request',
  }]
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
      const official = offer.model.official_pricing
      const baseOfficialTier = official?.intervals?.length
        ? [...official.intervals].sort((a, b) => a.min_tokens - b.min_tokens)[0]
        : null
      return [{
        rate,
        input: tier.input_price,
        output: tier.output_price,
        request: null,
        officialInput: baseOfficialTier?.input_price ?? official?.input_price ?? null,
        officialOutput: baseOfficialTier?.output_price ?? official?.output_price ?? null,
      }]
    }
    const tierPrices = intervals.flatMap(tier => tier.per_request_price == null ? [] : [tier.per_request_price])
    return (tierPrices.length ? tierPrices : [pricing.per_request_price]).map(request => ({
      rate,
      input: null,
      output: null,
      request,
      officialInput: null,
      officialOutput: null,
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

    let officialAmount: number | null = null
    if (kind === 'input' || kind === 'output') {
      const officialKey = kind === 'input' ? 'officialInput' : 'officialOutput'
      const officialList = rows
        .map((row) => row[officialKey])
        .filter((val): val is number => val != null && Number.isFinite(val) && val >= 0)
      if (officialList.length) {
        const minOfficial = officialList.reduce((m, val) => Math.min(m, val))
        if (minOfficial > amount + 1e-12) officialAmount = minOfficial
      }
    }

    return [{ kind, amount, officialAmount, from }]
  })
}

function priceLabel(kind: PriceKind, mode: BillingMode | null): string {
  if (kind === 'input') return c('plaza.price.input')
  if (kind === 'output') return c('plaza.price.output')
  return c(mode === BILLING_MODE_IMAGE ? 'plaza.price.perImage' : 'plaza.price.perRequest')
}

function formatPriceAmount(amount: number, kind: PriceKind): string {
  return formatScaled(amount, kind === 'request' ? 1 : 1_000_000, 2)
}

function formatRatePill(minRate: number, rateVaries: boolean): string {
  return rateVaries ? copy.value.rateFrom(minRate) : copy.value.rateExact(minRate)
}

function formatRateValue(rate: number): string {
  return Number.isInteger(rate) ? String(rate) : String(Math.round(rate * 100) / 100)
}

function formatDialogValue(value: number, kind: 'token' | 'request'): string {
  return kind === 'token' ? formatScaled(value, 1_000_000, 2) : formatScaled(value, 1, 2)
}

function rateTone(rate: number): string {
  if (rate > 1) return 'is-up'
  if (rate < 1) return 'is-down'
  return ''
}

function groupPeakLabel(group: ModelPlazaGroup): string {
  return copy.value.peak(formatRateValue(group.peak_rate_multiplier ?? 1))
}

function groupPeakTitle(group: ModelPlazaGroup): string {
  return formatPeakRateWindow(group, serverTimezoneLabel(appStore.cachedPublicSettings?.server_utc_offset))
}

function openModel(key: string) {
  activeModelKey.value = key
}

function onCardClick(key: string) {
  const selection = typeof window !== 'undefined' ? window.getSelection()?.toString() : ''
  if (selection) return
  openModel(key)
}

function copyModelName(card: { key: string; name: string }) {
  void copyToClipboard(card.name, undefined, { silent: true })
  copiedKey.value = card.key
  if (copyResetTimer) clearTimeout(copyResetTimer)
  copyResetTimer = setTimeout(() => {
    if (copiedKey.value === card.key) copiedKey.value = null
  }, 1400)
}

function closeModel() {
  activeModelKey.value = null
}

function resetFilters() {
  selectedVendor.value = null
  selectedCategory.value = 'all'
}

onBeforeUnmount(() => {
  if (copyResetTimer) clearTimeout(copyResetTimer)
})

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

      <!-- 模型目录：全部厂商且多于 1 家时按厂商分节；单选厂商时直接平铺 -->
      <div v-if="cards.length" class="flex flex-col gap-6 min-w-0">
        <section v-for="section in renderedSections" :key="section.key" class="flex flex-col gap-3 min-w-0">
          <header v-if="section.showHead" class="catalog-shelf__head">
            <span class="catalog-shelf__icon" :style="{ '--card-accent': section.accent }" aria-hidden="true">
              <ProviderIcon :provider="section.vendor" :size="15" />
            </span>
            <h2 class="catalog-shelf__title">{{ section.label }}</h2>
            <span class="catalog-shelf__count st-num">{{ section.total }}</span>
            <span class="catalog-shelf__rule" aria-hidden="true"></span>
          </header>

          <div class="catalog-grid">
            <article
              v-for="card in section.items"
              :key="card.key"
              class="st-card catalog-card flex flex-col gap-3 min-w-0 cursor-pointer"
              @click="onCardClick(card.key)"
            >
              <header class="flex items-start gap-2.5 min-w-0">
                <span
                  class="catalog-card__mark"
                  :class="{ 'catalog-card__mark--mono': !card.markAccent }"
                  :style="card.markAccent ? { '--mark-accent': card.markAccent } : undefined"
                  aria-hidden="true"
                >
                  <ModelIcon :model="card.name" size="20px" />
                </span>
                <div class="flex-1 min-w-0 flex flex-col gap-0.5">
                  <div class="catalog-card__meta">
                    <span>{{ platformLabel(card.vendor) }}</span>
                    <span aria-hidden="true">·</span>
                    <span>{{ card.mode ? copy[card.mode] : copy.mixed }}</span>
                  </div>
                  <component :is="section.showHead ? 'h3' : 'h2'" class="catalog-card__name" :title="card.name">
                    {{ card.name }}
                  </component>
                </div>
                <div class="flex items-center gap-1 flex-none">
                  <span v-if="card.minRate < 1" class="catalog-card__rate st-num">
                    {{ formatRatePill(card.minRate, card.rateVaries) }}
                  </span>
                  <button
                    type="button"
                    class="st-icon-btn catalog-card__copy"
                    :class="{ 'catalog-card__copy--done': copiedKey === card.key }"
                    :title="t('modelPlaza.table.copyModelId', { model: card.name })"
                    :aria-label="t('modelPlaza.table.copyModelId', { model: card.name })"
                    @click.stop="copyModelName(card)"
                  >
                    <Icon :name="copiedKey === card.key ? 'check' : 'copy'" size="sm" aria-hidden="true" />
                  </button>
                </div>
              </header>

              <div class="catalog-card__well">
                <template v-if="card.prices.length">
                  <dl class="catalog-card__prices" :class="{ 'catalog-card__prices--single': card.prices.length === 1 }">
                    <div v-for="price in card.prices" :key="price.kind" class="catalog-card__price">
                      <dt>{{ priceLabel(price.kind, card.mode) }}</dt>
                      <dd class="st-num">
                        <span v-if="price.from && copy.fromPrefix" class="catalog-card__from">{{ copy.fromPrefix }}</span>
                        <span class="catalog-card__amount">{{ formatPriceAmount(price.amount, price.kind) }}</span>
                        <span v-if="price.from && copy.fromSuffix" class="catalog-card__from">{{ copy.fromSuffix }}</span>
                      </dd>
                      <dd v-if="price.officialAmount != null" class="catalog-card__official st-num">
                        {{ copy.officialShort }} {{ formatPriceAmount(price.officialAmount, price.kind) }}
                      </dd>
                    </div>
                  </dl>
                  <div class="catalog-card__well-meta">
                    <span>
                      <template v-if="card.mode === BILLING_MODE_TOKEN">
                        {{ card.hasCache ? copy.cacheSupported : copy.standardBilling }}
                      </template>
                      <template v-else>{{ copy.perUnitBilling }}</template>
                    </span>
                    <span v-if="card.mode === BILLING_MODE_TOKEN">{{ c('plaza.unit') }}</span>
                  </div>
                </template>
                <p v-else class="catalog-card__no-price">
                  {{ card.mixed ? copy.mixed : t('modelPlaza.detail.noPricing') }}
                </p>
              </div>

              <footer class="catalog-card__footer">
                <span class="st-num">{{ copy.groupCount(card.offers.length) }}</span>
                <button
                  type="button"
                  class="catalog-card__details"
                  aria-haspopup="dialog"
                  :aria-label="copy.openModel(card.name)"
                  @click.stop="openModel(card.key)"
                >
                  <span>{{ copy.viewGroups }}</span>
                  <Icon name="chevronRight" size="xs" class="catalog-card__arrow" aria-hidden="true" />
                </button>
              </footer>
            </article>
          </div>
        </section>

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

    <BaseDialog
      :show="activeCard !== null"
      :title="copy.dialogTitle"
      width="normal"
      @close="closeModel"
    >
      <div v-if="activeCard" class="catalog-dialog">
        <!-- 模型身份：品牌图标 + 名称 + 厂商/计费/官方参考 -->
        <div class="catalog-dialog__identity">
          <span
            class="catalog-dialog__mark"
            :class="{ 'catalog-dialog__mark--mono': !activeCard.markAccent }"
            :style="activeCard.markAccent ? { '--mark-accent': activeCard.markAccent } : undefined"
            aria-hidden="true"
          >
            <ModelIcon :model="activeCard.name" size="22px" />
          </span>
          <div class="catalog-dialog__identity-main">
            <div class="catalog-dialog__name-row">
              <h3 class="catalog-dialog__name">{{ activeCard.name }}</h3>
              <button
                type="button"
                class="catalog-dialog__copy-btn"
                :class="{ 'is-done': copiedKey === activeCard.key }"
                @click="copyModelName(activeCard)"
              >
                <Icon :name="copiedKey === activeCard.key ? 'check' : 'copy'" size="xs" aria-hidden="true" />
                <span>{{ copiedKey === activeCard.key ? copy.copied : copy.copyId }}</span>
              </button>
            </div>
            <div class="catalog-dialog__meta">
              <span
                class="catalog-dialog__chip catalog-dialog__chip--vendor"
                :style="{ '--chip-accent': platformAccentColor(activeCard.vendor) }"
              >
                <ProviderIcon :provider="activeCard.vendor" :size="13" aria-hidden="true" />
                {{ platformLabel(activeCard.vendor) }}
              </span>
              <span class="catalog-dialog__chip">
                <Icon :name="modeIcon" size="xs" aria-hidden="true" />
                {{ activeCard.mode ? copy[activeCard.mode] : copy.mixed }}
              </span>
              <span v-if="dialogOfficialSummary" class="catalog-dialog__official">
                <Icon name="dollar" size="xs" aria-hidden="true" />
                {{ copy.fieldOfficial }} {{ dialogOfficialSummary }}
              </span>
            </div>
          </div>
        </div>

        <!-- 分组定价：默认全部展开，reka 的 Accordion 负责键盘操作与高度动画 -->
        <AccordionRoot
          :key="activeCard.key"
          type="multiple"
          class="catalog-dialog__groups"
          :default-value="dialogGroupValues"
        >
          <AccordionItem
            v-for="row in dialogOffers"
            :key="row.offer.group.id"
            :value="String(row.offer.group.id)"
            class="catalog-dialog__group"
          >
            <AccordionHeader as="div">
              <AccordionTrigger class="catalog-dialog__group-head">
                <span class="catalog-dialog__group-title">
                  <Icon name="grid" size="xs" class="catalog-dialog__group-icon" aria-hidden="true" />
                  <span class="catalog-dialog__group-name">{{ row.offer.group.name }}</span>
                  <span v-if="row.isBest" class="catalog-dialog__best">{{ copy.best }}</span>
                  <span v-if="row.offer.group.is_exclusive" class="st-pill st-pill--accent">{{ copy.exclusive }}</span>
                  <span v-if="row.offer.group.subscription_type === 'subscription'" class="st-pill">{{ copy.subscription }}</span>
                  <span
                    v-if="hasPeakRate(row.offer.group)"
                    class="st-pill catalog-dialog__peak"
                    :title="groupPeakTitle(row.offer.group)"
                  >{{ groupPeakLabel(row.offer.group) }}</span>
                  <span v-if="activeCard.mixed && row.offer.mode" class="catalog-dialog__mode">{{ copy[row.offer.mode] }}</span>
                </span>
                <span class="catalog-dialog__rate st-num" :class="rateTone(row.rate)">×{{ formatRateValue(row.rate) }}</span>
                <span class="catalog-dialog__chevron" aria-hidden="true">
                  <Icon name="chevronDown" size="xs" />
                </span>
              </AccordionTrigger>
            </AccordionHeader>

            <AccordionContent class="catalog-dialog__group-body">
              <div class="catalog-dialog__group-body-inner">
                <!-- 费用：固定两列，和「可用渠道」价格浮层一致 -->
                <table v-if="row.lines.length" class="catalog-dialog__prices">
                  <thead>
                    <tr>
                      <th scope="col">{{ copy.colType }}</th>
                      <th scope="col">{{ copy.originalPrice }}</th>
                      <th scope="col">{{ copy.currentPrice }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="line in row.lines" :key="line.key">
                      <th scope="row" class="catalog-dialog__price-k">{{ line.label }}</th>
                      <td class="catalog-dialog__price-original st-num" :class="{ 'is-marked': row.rate !== 1 }">
                        {{ formatDialogValue(line.original, line.kind) }}<span v-if="row.unit" class="catalog-dialog__price-unit-inline">{{ row.unit }}</span>
                      </td>
                      <td class="catalog-dialog__price-current st-num">
                        {{ formatDialogValue(line.original * row.rate, line.kind) }}<span v-if="row.unit" class="catalog-dialog__price-unit-inline">{{ row.unit }}</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p v-else class="catalog-dialog__no-price">{{ t('modelPlaza.detail.noPricing') }}</p>
              </div>
            </AccordionContent>
          </AccordionItem>
        </AccordionRoot>

        <p class="catalog-dialog__note">{{ copy.dialogNote }}</p>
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
.catalog-filter__options { display: flex; flex-wrap: wrap; gap: 5px; }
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
.catalog-results__hint { color: var(--st-ink-3); font-size: 0.78rem; }
.catalog-grid__sentinel { grid-column: 1 / -1; display: block; height: 1px; }
.catalog-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr)); gap: var(--st-console-gap, 16px); }
.catalog-placeholder { min-height: 212px; border-radius: var(--st-r-md); }
.catalog-state { display: grid; justify-items: center; gap: 12px; padding: 32px 16px; color: var(--st-ink-2); text-align: center; }

.catalog-shelf__head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.catalog-shelf__icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: var(--st-r-xs);
  border: 1px solid color-mix(in srgb, var(--card-accent) 26%, var(--st-line));
  background: color-mix(in srgb, var(--card-accent) 10%, var(--st-bg-soft));
  color: var(--card-accent);
}
.catalog-shelf__title {
  margin: 0;
  color: var(--st-ink);
  font-family: var(--st-font-display);
  font-size: 0.94rem;
  font-weight: 600;
  letter-spacing: -0.015em;
}
.catalog-shelf__count {
  padding: 1px 6px;
  border-radius: var(--st-r-xs);
  background: var(--st-bg-sink);
  color: var(--st-ink-2);
  font-size: 0.72rem;
}
.catalog-shelf__rule { flex: 1; height: 1px; background: var(--st-line); }

.catalog-card {
  padding: 15px;
  border-radius: var(--st-r-lg);
  transition: border-color var(--st-t) var(--st-ease), box-shadow var(--st-t) var(--st-ease),
    transform var(--st-t) var(--st-ease);
}
.catalog-card:hover,
.catalog-card:has(.catalog-card__details:focus-visible) {
  border-color: var(--st-line-2);
  box-shadow: var(--st-shadow-1);
  transform: translateY(-1px);
}
.catalog-card__mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 1px solid color-mix(in srgb, var(--mark-accent) 16%, var(--st-line));
  border-radius: var(--st-r-sm);
  background: color-mix(in srgb, var(--mark-accent) 6%, var(--st-bg-soft));
}
.catalog-card__mark--mono {
  border-color: var(--st-line);
  background: var(--st-bg-soft);
}
.dark .catalog-card__mark--mono {
  border-color: var(--st-line);
  background: var(--st-bg-sink);
}
.dark .catalog-card__mark--mono :deep(.st-brand-icon--on-dark path) {
  fill: color-mix(in srgb, var(--st-brand-icon-color, var(--st-ink-inv)) 22%, var(--st-ink));
}
.catalog-card__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  color: var(--st-ink-3);
  font-size: 0.72rem;
  line-height: 1.3;
}
.catalog-card__name {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  color: var(--st-ink);
  font-family: var(--st-font-mono);
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1.35;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.catalog-card__rate {
  padding: 2px 7px;
  border-radius: var(--st-r-xs);
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
  font-size: 0.7rem;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
}
.catalog-card__copy {
  flex: none;
  width: 30px;
  height: 30px;
  margin-top: -2px;
  color: var(--st-ink-3);
}
.catalog-card:hover .catalog-card__copy { color: var(--st-ink-2); }
.catalog-card__copy--done { color: var(--st-brand-text) !important; }

.catalog-card__well {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 12px;
  border-radius: var(--st-r-sm);
  background: var(--st-bg-soft);
}
.dark .catalog-card__well { background: var(--st-bg-sink); }
.catalog-card__prices {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 14px;
  margin: 0;
}
.catalog-card__prices--single { grid-template-columns: minmax(0, 1fr); }
.catalog-card__price { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.catalog-card__price + .catalog-card__price {
  padding-inline-start: 14px;
  border-inline-start: 1px solid color-mix(in srgb, var(--st-line) 70%, transparent);
}
.catalog-card__price dt { color: var(--st-ink-3); font-size: 0.72rem; line-height: 1.3; }
.catalog-card__price dd { margin: 0; overflow-wrap: anywhere; }
.catalog-card__price dd:first-of-type {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 3px;
}
.catalog-card__amount {
  color: var(--st-ink);
  font-family: var(--st-font-display);
  font-size: 1.06rem;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -0.02em;
}
.catalog-card__from { color: var(--st-ink-3); font-size: 0.7rem; font-weight: 500; }
.catalog-card__official {
  color: var(--st-ink-3);
  font-size: 0.7rem;
  line-height: 1.3;
}
.catalog-card__well-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 10px;
  margin-top: auto;
  color: var(--st-ink-3);
  font-size: 0.7rem;
  line-height: 1.3;
}
.catalog-card__no-price { margin: 0; color: var(--st-ink-2); font-size: 0.78rem; }

.catalog-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  color: var(--st-ink-3);
  font-size: 0.74rem;
}
.catalog-card__details {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 28px;
  border-radius: var(--st-r-xs);
  color: var(--st-ink-2);
  font-weight: 600;
  text-align: start;
  transition: color var(--st-t-fast) var(--st-ease);
}
.catalog-card__arrow { transition: transform var(--st-t-fast) var(--st-ease); }
.catalog-card:hover .catalog-card__details { color: var(--st-brand-text); }
.catalog-card:hover .catalog-card__arrow { transform: translateX(2px); }

/* ---- 模型详情弹窗：单列排版，价格走表格，不加描边卡片 ---- */
.catalog-dialog { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
/* 模型身份：品牌图标 + 名称 + 带图标的元信息胶囊 */
.catalog-dialog__identity { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
.catalog-dialog__mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 42px;
  height: 42px;
  border: 1px solid color-mix(in srgb, var(--mark-accent) 20%, var(--st-line));
  border-radius: var(--st-r-sm);
  background: color-mix(in srgb, var(--mark-accent) 9%, var(--st-bg-soft));
}
.catalog-dialog__mark--mono { border-color: var(--st-line); background: var(--st-bg-soft); }
.dark .catalog-dialog__mark--mono { background: var(--st-bg-sink); }
.catalog-dialog__identity-main { display: flex; flex: 1; flex-direction: column; gap: 6px; min-width: 0; }
.catalog-dialog__name-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
.catalog-dialog__name {
  min-width: 0;
  margin: 0;
  color: var(--st-ink);
  font-family: var(--st-font-mono);
  font-size: 0.98rem;
  font-weight: 650;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.catalog-dialog__meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
.catalog-dialog__chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
  font-size: 0.72rem;
  font-weight: 550;
  line-height: 1.5;
}
.dark .catalog-dialog__chip { background: var(--st-bg-sink); }
.catalog-dialog__chip--vendor {
  border-color: color-mix(in srgb, var(--chip-accent) 22%, transparent);
  background: color-mix(in srgb, var(--chip-accent) 10%, var(--st-bg-soft));
  color: var(--chip-accent);
}
.dark .catalog-dialog__chip--vendor {
  background: color-mix(in srgb, var(--chip-accent) 16%, var(--st-bg-sink));
}
.catalog-dialog__official { display: inline-flex; align-items: center; gap: 4px; color: var(--st-ink-3); font-size: 0.72rem; }
.catalog-dialog__copy-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-inline-start: auto;
  padding: 1px 5px;
  border: 0;
  border-radius: var(--st-r-xs);
  background: none;
  color: var(--st-ink-3);
  font-size: 0.72rem;
  font-weight: 550;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.catalog-dialog__copy-btn:hover { background: var(--st-bg-soft); color: var(--st-ink); }
.catalog-dialog__copy-btn.is-done { color: var(--st-brand-text); }

.catalog-dialog__groups { display: flex; flex-direction: column; gap: 10px; }
.catalog-dialog__group {
  overflow: hidden;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-1);
}
.dark .catalog-dialog__group { background: var(--st-bg-soft); }
.catalog-dialog__group-head {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 12px 10px 14px;
  border: 0;
  border-bottom: 1px solid transparent;
  background: var(--st-bg-soft);
  text-align: start;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.dark .catalog-dialog__group-head { background: var(--st-bg-sink); }
.catalog-dialog__group-head:hover { background: color-mix(in srgb, var(--st-ink) 5%, var(--st-bg-soft)); }
.catalog-dialog__group-head[data-state='open'] { border-bottom-color: var(--st-line); }
.catalog-dialog__group-head:focus-visible { outline: 2px solid var(--st-brand); outline-offset: -2px; }
.catalog-dialog__group-title { display: flex; flex: 1; flex-wrap: wrap; align-items: center; gap: 5px 6px; min-width: 0; }
.catalog-dialog__group-icon { flex: none; color: var(--st-ink-3); }
.catalog-dialog__group-head[data-state='open'] .catalog-dialog__group-icon { color: var(--st-brand-text); }
.catalog-dialog__chevron {
  display: grid;
  flex: none;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 1px solid var(--st-line);
  border-radius: 50%;
  background: var(--st-bg);
  color: var(--st-ink-2);
  transition: transform var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease),
    border-color var(--st-t-fast) var(--st-ease);
}
.catalog-dialog__group-head:hover .catalog-dialog__chevron { color: var(--st-ink); }
.catalog-dialog__group-head[data-state='open'] .catalog-dialog__chevron {
  transform: rotate(180deg);
  border-color: var(--st-brand-line);
  color: var(--st-brand-text);
}

/* AccordionContent 负责高度，内层负责留白，收起时才不会残留 padding */
.catalog-dialog__group-body { overflow: hidden; }
.catalog-dialog__group-body-inner { display: flex; flex-direction: column; gap: 8px; padding: 8px 14px 13px; }
.catalog-dialog__group-body[data-state='open'] { animation: catalog-accordion-down 220ms cubic-bezier(0.32, 0.72, 0, 1); }
.catalog-dialog__group-body[data-state='closed'] { animation: catalog-accordion-up 180ms cubic-bezier(0.32, 0.72, 0, 1); }

@keyframes catalog-accordion-down {
  from { height: 0; opacity: 0.5; }
  to { height: var(--reka-accordion-content-height); opacity: 1; }
}
@keyframes catalog-accordion-up {
  from { height: var(--reka-accordion-content-height); opacity: 1; }
  to { height: 0; opacity: 0.5; }
}

@media (prefers-reduced-motion: reduce) {
  .catalog-dialog__group-body[data-state] { animation: none; }
}
.catalog-dialog__group-name { min-width: 0; color: var(--st-ink); font-size: 0.86rem; font-weight: 650; line-height: 1.35; overflow-wrap: anywhere; }
.catalog-dialog__best { flex: none; color: var(--st-ink-3); font-size: 0.68rem; font-weight: 600; }
/* 费用：与「可用渠道」价格浮层同一套表格 */
.catalog-dialog__prices { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.catalog-dialog__prices thead th {
  padding: 0 0 6px;
  border-bottom: 1px solid var(--st-line);
  color: var(--st-ink-3);
  font-size: 0.62rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-align: end;
  white-space: nowrap;
}
.catalog-dialog__prices thead th:first-child { text-align: start; }
.catalog-dialog__prices thead th:not(:first-child),
.catalog-dialog__prices tbody td { padding-inline-start: 14px; }
.catalog-dialog__prices tbody th { font-weight: 500; text-align: start; }
.catalog-dialog__prices tbody th,
.catalog-dialog__prices tbody td {
  padding-top: 6px;
  padding-bottom: 6px;
  border-bottom: 1px solid color-mix(in srgb, var(--st-line) 60%, transparent);
}
.catalog-dialog__prices tbody tr:last-child th,
.catalog-dialog__prices tbody tr:last-child td { border-bottom: 0; }
.catalog-dialog__price-k { min-width: 0; color: var(--st-ink-2); font-size: 0.75rem; overflow-wrap: anywhere; }
.catalog-dialog__price-original { color: var(--st-ink-2); font-size: 0.74rem; text-align: end; white-space: nowrap; }
.catalog-dialog__price-original.is-marked {
  color: var(--st-ink-3);
  text-decoration: line-through;
  text-decoration-color: color-mix(in srgb, var(--st-ink-3) 60%, transparent);
}
.catalog-dialog__price-current {
  color: var(--st-brand-text);
  font-size: 0.78rem;
  font-weight: 700;
  text-align: end;
  white-space: nowrap;
}

.catalog-dialog__price-unit-inline {
  margin-inline-start: 4px;
  color: var(--st-ink-3);
  font-size: 0.62rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.catalog-dialog__no-price { margin: 0; color: var(--st-ink-2); font-size: 0.76rem; }
.catalog-dialog__rate {
  display: inline-flex;
  flex: none;
  align-items: center;
  padding: 1px 8px;
  border: 1px solid var(--st-line);
  border-radius: 999px;
  background: var(--st-bg);
  color: var(--st-ink-2);
  font-size: 0.72rem;
  font-weight: 700;
  line-height: 1.6;
  font-variant-numeric: tabular-nums;
}
.catalog-dialog__rate.is-down {
  border-color: color-mix(in srgb, var(--st-ok) 45%, transparent);
  background: var(--st-ok-soft);
  color: var(--st-ok);
}
.catalog-dialog__rate.is-up {
  border-color: color-mix(in srgb, var(--st-warn) 45%, transparent);
  background: var(--st-warn-soft);
  color: var(--st-warn);
}
.catalog-dialog__mode { padding: 1px 5px; border: 1px solid var(--st-line); border-radius: 4px; color: var(--st-ink-2); font-size: 0.64rem; font-weight: 600; line-height: 1.5; }
.catalog-dialog__peak { color: var(--st-warn); border-color: color-mix(in srgb, var(--st-warn) 40%, var(--st-line)); background: var(--st-warn-soft); }
.catalog-dialog__note { margin: 0; color: var(--st-ink-3); font-size: 0.7rem; line-height: 1.55; }

@media (max-width: 560px) {
  .catalog-dialog__identity { gap: 10px; }
  .catalog-dialog__mark { width: 36px; height: 36px; }
  .catalog-dialog__prices { column-gap: 10px; }
  .catalog-dialog__price-k { font-size: 0.74rem; }
  .catalog-dialog__price-original,
  .catalog-dialog__price-current { font-size: 0.76rem; }
}

@media (max-width: 600px) {
  .catalog-filters { padding-inline: 12px; }
  .catalog-placeholder { min-height: 248px; }
  .catalog-filter { grid-template-columns: minmax(0, 1fr); }
  .catalog-filter__option, .catalog-card__details { min-height: 44px; }
  .catalog-card__copy { width: 44px; height: 44px; }
  .catalog-card__meta,
  .catalog-card__price dt,
  .catalog-card__well-meta,
  .catalog-card__official,
  .catalog-card__from { font-size: 12px; }
}
</style>
