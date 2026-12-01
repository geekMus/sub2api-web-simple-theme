<template>
  <UserShell>
    <section class="st-section--tight ch">
      <div class="st-shell">
        <header class="ch__tools">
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
        </header>

        <div v-if="loadError" class="ch__state st-card st-card--pad" role="alert">
          <Icon name="exclamationCircle" size="lg" aria-hidden="true" />
          <p>{{ c('ch.loadFailed') }}</p>
          <button type="button" class="st-btn st-btn--primary st-btn--sm" @click="loadChannels">
            {{ c('action.retry') }}
          </button>
        </div>

        <div v-else class="ch__list st-card" :aria-busy="showSkeleton">
          <table v-if="showSkeleton || filteredChannels.length" class="ch__table" role="table" :aria-label="t('availableChannels.title')">
            <thead role="rowgroup">
              <tr role="row">
                <th v-for="column in columns" :key="column" scope="col" role="columnheader">
                  {{ t('availableChannels.columns.' + column) }}
                </th>
              </tr>
            </thead>
            <tbody v-if="showSkeleton" class="ch__loading" aria-hidden="true">
              <tr v-for="row in 3" :key="row">
                <td v-for="column in columns" :key="column"><span class="st-skeleton ch__skeleton"></span></td>
              </tr>
            </tbody>
            <template v-else>
              <tbody v-for="channel in filteredChannels" :key="channel.name" class="ch__channel" role="rowgroup">
                <tr
                  v-for="(section, index) in channel.platforms.length ? channel.platforms : [null]"
                  :key="section?.platform ?? 'empty'"
                  role="row"
                  :style="section ? { '--accent': platformAccentColor(section.platform) } : undefined"
                >
                  <th v-if="index === 0" :rowspan="channel.platforms.length || 1" scope="rowgroup" role="rowheader" class="ch__name">
                    {{ channel.name }}
                  </th>
                  <td v-if="index === 0" :rowspan="channel.platforms.length || 1" role="cell" class="ch__description">
                    {{ channel.description || '—' }}
                  </td>
                  <template v-if="section">
                    <td role="cell" class="ch__platform">
                      <span class="ch__platform-badge">
                        <PlatformIcon :platform="section.platform as GroupPlatform" size="xs" />
                        {{ platformLabel(section.platform) }}
                      </span>
                    </td>
                    <td role="cell">
                      <span class="ch__field-label">{{ t('availableChannels.columns.groups') }}</span>
                      <div v-for="bucket in groupBuckets(section.groups)" :key="bucket.key" class="ch__groups">
                        <span class="ch__group-label" :title="t('availableChannels.' + bucket.key + 'Tooltip')">
                          <Icon :name="bucket.key === 'exclusive' ? 'shield' : 'globe'" size="xs" aria-hidden="true" />
                          {{ t('availableChannels.' + bucket.key) }}
                        </span>
                        <span
                          v-for="group in bucket.groups"
                          :key="group.id"
                          class="ch__group"
                          :class="{ 'ch__group--exclusive': group.is_exclusive, 'ch__group--sub': group.subscription_type === 'subscription' }"
                          :title="group.name"
                        >
                          <i class="ch__group-dot" aria-hidden="true"></i>
                          <span class="ch__group-name">{{ group.name }}</span>
                          <b class="ch__group-rate st-num">{{ formatRate(rateOf(group.id, group.rate_multiplier)) }}x</b>
                        </span>
                      </div>
                      <span v-if="!section.groups.length" class="ch__muted">—</span>
                    </td>
                    <td role="cell">
                      <span class="ch__field-label">{{ t('availableChannels.columns.supportedModels') }}</span>
                      <div v-if="section.supported_models.length" class="ch__models">
                        <button
                          v-for="m in visibleModels(channel, section)"
                          :key="m.name"
                          type="button"
                          class="ch__model"
                          :class="{ 'ch__model--copied': isCopied(section.platform, m.name) }"
                          :title="copyHint(m.name)"
                          @click="copyModel(section.platform, m.name)"
                          @mouseenter="onModelEnter($event, m)"
                          @mouseleave="onModelLeave"
                          @focus="onModelEnter($event, m)"
                          @blur="onModelLeave"
                        >
                          <span class="ch__model-name">{{ m.name }}</span>
                          <svg class="ch__model-act ch__model-act--copy" viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                            <rect x="5.5" y="5.5" width="8" height="8" rx="1.6" />
                            <path d="M10.5 5.5V3.6A1.1 1.1 0 0 0 9.4 2.5H3.6A1.1 1.1 0 0 0 2.5 3.6v5.8a1.1 1.1 0 0 0 1.1 1.1h1.9" stroke-linecap="round" />
                          </svg>
                          <svg class="ch__model-act ch__model-act--ok" viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
                            <path d="M3.5 8.5l3 3 6-6.5" stroke-linecap="round" stroke-linejoin="round" />
                          </svg>
                        </button>
                        <button
                          v-if="section.supported_models.length > MODEL_FOLD_LIMIT"
                          type="button"
                          class="ch__more"
                          @click="toggleModels(channel, section)"
                        >
                          {{ isExpanded(channel, section)
                            ? lc('收起', 'Show less')
                            : lc('+' + (section.supported_models.length - MODEL_FOLD_LIMIT) + ' 个', '+' + (section.supported_models.length - MODEL_FOLD_LIMIT) + ' more') }}
                        </button>
                      </div>
                      <span v-else class="ch__muted">{{ t('availableChannels.noModels') }}</span>
                    </td>
                  </template>
                  <td v-else colspan="3" role="cell" class="ch__muted">—</td>
                </tr>
              </tbody>
            </template>
          </table>
          <div v-else class="ch__state st-card--pad">
            <Icon name="inbox" size="lg" aria-hidden="true" />
            <p>{{ searchQuery.trim() ? c('ch.empty') : t('availableChannels.empty') }}</p>
            <button v-if="searchQuery.trim()" type="button" class="st-btn st-btn--quiet st-btn--sm" @click="searchQuery = ''">
              {{ c('ch.clearSearch') }}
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
                <b class="st-num">{{ formatPrice(pricingModel.model.pricing.per_request_price, 1) }}<i>{{ t('availableChannels.pricing.unitPerRequest') }}</i></b>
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
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import UserShell from '@/theme/components/shell/UserShell.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import PlatformIcon from '@/theme/components/common/PlatformIcon.vue'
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
import { useMiscCopy } from '@/composables/copy/misc'
import { useClipboard } from '@/composables/useClipboard'
import type { GroupPlatform } from '@/types'

const { t, locale } = useI18n()
const { c } = useMiscCopy()
const { copyToClipboard } = useClipboard()
const appStore = useAppStore()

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

/** 后端单价是「每 token」金额，展示时统一换算成每百万 token。 */
const PRICE_SCALE = 1_000_000

function formatPrice(value: number | null | undefined, digits = 4): string {
  if (value == null) return '—'
  const scaled = Number(value) * PRICE_SCALE
  if (!Number.isFinite(scaled)) return '—'
  if (scaled === 0) return '$0'
  const fixed = scaled >= 1 ? scaled.toFixed(2) : scaled.toFixed(digits)
  return '$' + fixed.replace(/0+$/, '').replace(/\.$/, '')
}

/** 计费模式文案：复用模型广场/可用渠道已有 i18n key。 */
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

/** 页面内小文案：中英各写一句，保持空态像人话。 */
const isZh = computed(() => {
  const raw = (locale as unknown as { value?: unknown })?.value ?? locale
  return String(raw ?? '').toLowerCase().startsWith('zh')
})
function lc(zh: string, en: string): string {
  return isZh.value ? zh : en
}

const channels = ref<UserAvailableChannel[]>([])
const userGroupRates = ref<Record<number, number>>({})
const loading = ref(false)
const loadError = ref(false)
const searchQuery = ref('')
const columns = ['name', 'description', 'platform', 'groups', 'supportedModels'] as const

/** 只在「还没有旧数据」时铺骨架：刷新时沿用旧列表原地更新，不闪骨架。 */
const showSkeleton = computed(() => loading.value && channels.value.length === 0)

/**
 * 搜索过滤：
 * - 命中渠道名/描述 → 整个渠道（所有 platforms）都保留
 * - 否则按 platform/group/model 维度在 sections 里过滤，保留有匹配的 section
 * - 所有 sections 都不匹配时，渠道本身被过滤掉
 */
const filteredChannels = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return channels.value
  return channels.value
    .map((ch) => {
      const nameHit = ch.name.toLowerCase().includes(q)
      const descHit = (ch.description || '').toLowerCase().includes(q)
      if (nameHit || descHit) return ch
      const matchingSections = ch.platforms.filter(
        (p) =>
          p.platform.toLowerCase().includes(q) ||
          p.groups.some((g) => g.name.toLowerCase().includes(q)) ||
          p.supported_models.some((m) => m.name.toLowerCase().includes(q)),
      )
      if (matchingSections.length === 0) return null
      return { ...ch, platforms: matchingSections }
    })
    .filter((ch): ch is UserAvailableChannel => ch !== null)
})

function groupBuckets(groups: UserAvailableGroup[]) {
  return [
    { key: 'exclusive', groups: groups.filter(group => group.is_exclusive) },
    { key: 'public', groups: groups.filter(group => !group.is_exclusive) },
  ].filter(bucket => bucket.groups.length > 0)
}

const MODEL_FOLD_LIMIT = 8
const expandedSections = ref<Set<string>>(new Set())

function sectionKey(channel: UserAvailableChannel, section: UserChannelPlatformSection): string {
  return channel.name + '::' + section.platform
}

function isExpanded(channel: UserAvailableChannel, section: UserChannelPlatformSection): boolean {
  return expandedSections.value.has(sectionKey(channel, section))
}

function toggleModels(channel: UserAvailableChannel, section: UserChannelPlatformSection) {
  const key = sectionKey(channel, section)
  const next = new Set(expandedSections.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  expandedSections.value = next
}

/** 折叠态只展示前 N 个模型，「+N 个」按钮展开其余。 */
function visibleModels(channel: UserAvailableChannel, section: UserChannelPlatformSection) {
  if (isExpanded(channel, section) || section.supported_models.length <= MODEL_FOLD_LIMIT) {
    return section.supported_models
  }
  return section.supported_models.slice(0, MODEL_FOLD_LIMIT)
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

/** 用户专属倍率优先，否则分组默认倍率。 */
function rateOf(groupId: number, fallback: number): number {
  const rate = userGroupRates.value[groupId]
  return typeof rate === 'number' ? rate : fallback
}

function formatRate(rate: number): string {
  return Number.isInteger(rate) ? String(rate) : String(Math.round(rate * 100) / 100)
}

async function loadChannels() {
  loading.value = true
  loadError.value = false
  try {
    // 渠道列表和用户专属倍率并发拉取。专属倍率失败不阻塞渠道展示——
    // 失败时只是无法渲染专属倍率角标，降级为仅显示默认倍率。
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
.ch__tools { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.ch__search {
  display: flex; align-items: center; gap: 8px;
  width: min(100%, 320px); min-width: 0; min-height: 42px; padding-inline: 13px;
  border: 1px solid var(--st-line); border-radius: var(--st-r-sm);
  background: var(--st-bg); color: var(--st-ink-3);
}
.ch__search:focus-within { border-color: var(--st-brand); box-shadow: 0 0 0 3px var(--st-brand-soft); }
.ch__search input {
  flex: 1; min-width: 0; height: 100%; border: 0; outline: none;
  background: transparent; color: var(--st-ink); font-size: 0.88rem;
}
.ch__search input::placeholder { color: var(--st-ink-3); }
.ch__refresh { flex: none; width: 42px; min-height: 42px; padding: 0; border-radius: var(--st-r-sm); }
.ch__spin { animation: ch-spin 900ms linear infinite; }
@keyframes ch-spin { to { transform: rotate(360deg); } }

.ch__list { overflow: clip; }
.ch__table { width: 100%; table-layout: fixed; border-collapse: collapse; text-align: left; }
.ch__table thead { color: var(--st-ink-3); background: var(--st-bg-soft); }
.ch__table thead th { padding: 12px 16px; font-size: 0.76rem; font-weight: 600; border-bottom: 1px solid var(--st-line); }
.ch__table thead th:nth-child(1) { width: 14%; text-align: center; }
.ch__table thead th:nth-child(2) { width: 16%; }
.ch__table thead th:nth-child(3) { width: 13%; }
.ch__table thead th:nth-child(4) { width: 27%; }
.ch__channel + .ch__channel { border-top: 2px solid var(--st-line); }
.ch__channel tr + tr { border-top: 1px solid var(--st-line); }
.ch__table tbody td, .ch__name { padding: 14px 16px; overflow-wrap: anywhere; }
.ch__table tbody td { vertical-align: top; border-bottom: 0; }
.ch__name { vertical-align: middle; font-size: 0.88rem; font-weight: 650; text-align: center; color: var(--st-ink); }
.ch__table tbody .ch__description { vertical-align: middle; font-size: 0.8rem; color: var(--st-ink-3); }
.ch__platform-badge {
  display: inline-flex; align-items: center; flex-wrap: wrap; gap: 6px; max-width: 100%; padding: 3px 8px;
  border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--st-line)); border-radius: 8px;
  background: color-mix(in srgb, var(--accent) 10%, var(--st-bg)); color: var(--st-ink-2); font-size: 0.76rem;
}
.ch__field-label { display: none; }
.ch__groups + .ch__groups { margin-top: 7px; }
.ch__group-label { display: inline-flex; align-items: center; gap: 3px; color: var(--st-ink-3); font-size: 0.7rem; }
.ch__muted { color: var(--st-ink-3); font-size: 0.78rem; }
.ch__state { display: grid; justify-items: center; gap: 10px; padding: 36px 16px; text-align: center; color: var(--st-ink-3); font-size: 0.88rem; }
.ch__loading tr + tr { border-top: 1px solid var(--st-line); }
.ch__skeleton { display: block; width: 78%; height: 18px; border-radius: 5px; }

@media (max-width: 1023px) {
  .ch__table, .ch__table tbody, .ch__table tr, .ch__table tbody td, .ch__name { display: block; }
  .ch__table { border-collapse: separate; border-spacing: 0; }
  .ch__table thead { display: none; }
  .ch__channel { padding: 14px 16px; }
  .ch__channel tr { padding-block: 12px; }
  .ch__channel tr:first-child { padding-top: 0; }
  .ch__channel tr:last-child { padding-bottom: 0; }
  .ch__table tbody td, .ch__name { padding: 0; text-align: left; }
  .ch__table tbody td + td, .ch__name + td { margin-top: 8px; }
  .ch__table tbody .ch__description { margin-top: 4px; }
  .ch__field-label { display: block; margin-bottom: 4px; color: var(--st-ink-3); font-size: 0.73rem; }
  .ch__table .ch__loading tr { padding: 14px 16px; }
  .ch__loading td:nth-child(n + 4) { display: none; }
}

/* ---- 分组标签：比模型标签更有分量——平台色点 + 名称 + 倍率徽章 ---- */
.ch__groups { display: flex; flex-wrap: wrap; gap: 6px; }
.ch__group {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  max-width: 100%;
  padding: 4px 5px 4px 9px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--st-line));
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--accent) 15%, transparent),
    color-mix(in srgb, var(--accent) 5%, var(--st-bg-soft))
  );
  color: var(--st-ink-2);
  font-size: 0.75rem;
  line-height: 1.45;
  transition: border-color var(--st-t) var(--st-ease), box-shadow var(--st-t) var(--st-ease);
}
.ch__group:hover { border-color: color-mix(in srgb, var(--accent) 55%, transparent); }
.ch__group-dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent);
}
.ch__group-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ch__group-rate {
  flex: none;
  padding: 1px 7px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.01em;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 20%, transparent);
  border: 1px solid color-mix(in srgb, var(--accent) 30%, transparent);
}
/* 专属分组：左侧实心条强调授权范围 */
.ch__group--exclusive {
  border-color: color-mix(in srgb, var(--accent) 52%, transparent);
  box-shadow: inset 2px 0 0 var(--accent);
}
/* 订阅分组：虚线边框区分计费方式 */
.ch__group--sub { border-style: dashed; }

/* ---- 模型标签：单独可点，点击即复制 ---- */
.ch__models { display: flex; flex-wrap: wrap; gap: 5px; }
.ch__model {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 3px 8px;
  border-radius: 8px;
  /* 模型用中性描边，和左侧带色的分组标签拉开层级 */
  border: 1px solid var(--st-line);
  background: var(--st-bg);
  color: var(--st-ink-2);
  font-family: var(--st-font-mono);
  font-size: 0.71rem;
  line-height: 1.5;
  cursor: pointer;
  transition: color var(--st-t) var(--st-ease), border-color var(--st-t) var(--st-ease),
    background-color var(--st-t) var(--st-ease), transform var(--st-t-fast) var(--st-ease);
}
.ch__model-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ch__model-act { flex: none; opacity: 0; transition: opacity var(--st-t) var(--st-ease); }
.ch__model-act--ok { display: none; }
.ch__model:hover,
.ch__model:focus-visible {
  color: var(--accent);
  border-color: color-mix(in srgb, var(--accent) 52%, transparent);
  background: color-mix(in srgb, var(--accent) 13%, var(--st-bg-soft));
  outline: none;
}
.ch__model:hover .ch__model-act--copy,
.ch__model:focus-visible .ch__model-act--copy { opacity: 0.85; }
.ch__model:active { transform: scale(0.97); }
.ch__model--copied,
.ch__model--copied:hover {
  color: var(--accent);
  border-color: color-mix(in srgb, var(--accent) 62%, transparent);
  background: color-mix(in srgb, var(--accent) 18%, var(--st-bg-soft));
}
.ch__model--copied .ch__model-act--copy { display: none; }
.ch__model--copied .ch__model-act--ok { display: inline; opacity: 1; }

/* 「+N 个」展开按钮：与模型标签同高，虚线区分于可复制的实线标签 */
.ch__more {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 8px;
  border: 1px dashed color-mix(in srgb, var(--accent) 32%, var(--st-line));
  background: transparent;
  color: var(--accent);
  font-family: inherit;
  font-size: 0.71rem;
  line-height: 1.5;
  cursor: pointer;
  transition: background-color var(--st-t) var(--st-ease), border-color var(--st-t) var(--st-ease);
}
.ch__more:hover { background: color-mix(in srgb, var(--accent) 10%, transparent); border-color: color-mix(in srgb, var(--accent) 52%, transparent); }
.ch__more:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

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

@media (max-width: 560px) {
  .ch__row { gap: 8px; }
  .ch__row-label { width: 26px; font-size: 0.62rem; }
}
</style>
