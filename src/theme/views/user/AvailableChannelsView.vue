<template>
  <UserShell>
    <section class="st-section--tight ch">
      <div class="st-shell">
        <header class="ch__hero">
          <div class="ch__intro">
            <dl v-if="showSkeleton || channels.length > 0" class="ch__stats st-reveal" style="--i: 3" :aria-busy="showSkeleton">
              <div class="ch__stat st-stat">
                <template v-if="showSkeleton">
                  <span class="st-skeleton ch__sk ch__sk--stat-label"></span>
                  <span class="st-skeleton ch__sk ch__sk--stat-value"></span>
                </template>
                <template v-else>
                  <dt class="st-stat__label">{{ c('ch.statChannels') }}</dt>
                  <dd class="st-stat__value st-num">{{ channels.length }}</dd>
                </template>
              </div>
              <div class="ch__stat st-stat">
                <template v-if="showSkeleton">
                  <span class="st-skeleton ch__sk ch__sk--stat-label"></span>
                  <span class="st-skeleton ch__sk ch__sk--stat-value"></span>
                </template>
                <template v-else>
                  <dt class="st-stat__label">{{ c('ch.statPlatforms') }}</dt>
                  <dd class="st-stat__value st-num">{{ platformTotal }}</dd>
                </template>
              </div>
              <div class="ch__stat st-stat">
                <template v-if="showSkeleton">
                  <span class="st-skeleton ch__sk ch__sk--stat-label"></span>
                  <span class="st-skeleton ch__sk ch__sk--stat-value"></span>
                </template>
                <template v-else>
                  <dt class="st-stat__label">{{ c('ch.statModels') }}</dt>
                  <dd class="st-stat__value st-num">{{ modelTotal }}</dd>
                </template>
              </div>
            </dl>
          </div>

          <div v-if="showSkeleton || channels.length > 0" class="ch__tools st-reveal" style="--i: 3" :aria-busy="showSkeleton">
            <template v-if="showSkeleton">
              <span class="st-skeleton ch__sk ch__sk--search" aria-hidden="true"></span>
              <span class="st-skeleton ch__sk ch__sk--refresh" aria-hidden="true"></span>
            </template>
            <template v-else>
            <label class="ch__search">
              <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                <circle cx="8.5" cy="8.5" r="5.5" />
                <path d="M13 13l4 4" stroke-linecap="round" />
              </svg>
              <input v-model="searchQuery" type="text" :placeholder="c('ch.search')" />
            </label>
            <button
              type="button"
              class="st-btn st-btn--quiet st-btn--sm ch__refresh"
              :disabled="loading"
              :title="c('ch.refresh')"
              @click="loadChannels"
            >
              <svg :class="{ 'ch__spin': loading }" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                <path d="M16 10a6 6 0 1 1-1.8-4.3M16 4v4h-4" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              {{ c('ch.refresh') }}
            </button>
            </template>
          </div>
        </header>

        <!-- 错误 -->
        <div v-if="loadError" class="ch__state st-card st-card--pad" role="alert">
          <span class="ch__state-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6">
              <path d="M12 8v5M12 16.5v.5" stroke-linecap="round" />
              <circle cx="12" cy="12" r="9" />
            </svg>
          </span>
          <p class="ch__state-title">{{ c('ch.loadFailed') }}</p>
          <button type="button" class="st-btn st-btn--primary st-btn--sm" @click="loadChannels">
            {{ c('action.retry') }}
          </button>
        </div>

        <!-- 渠道卡片网格：骨架卡与真实卡在同一个 .ch__grid 里，只切内部内容 -->
        <div v-else-if="showSkeleton || filteredChannels.length > 0" class="ch__grid" :aria-busy="showSkeleton">
          <template v-if="showSkeleton">
          <article v-for="i in SKELETON_CARDS" :key="'sk' + i" class="ch__card ch__card--skeleton" aria-hidden="true">
            <header class="ch__card-head">
              <span class="st-skeleton ch__sk ch__sk--icon"></span>
              <div class="ch__card-id">
                <span class="st-skeleton ch__sk ch__sk--name"></span>
                <span class="st-skeleton ch__sk ch__sk--desc"></span>
              </div>
              <span class="st-skeleton ch__sk ch__sk--count"></span>
            </header>

            <div class="ch__sections">
              <section class="ch__section">
                <div class="ch__section-head">
                  <span class="st-skeleton ch__sk ch__sk--platform-icon"></span>
                  <span class="st-skeleton ch__sk ch__sk--platform"></span>
                  <span class="st-skeleton ch__sk ch__sk--meta"></span>
                </div>

                <div class="ch__row">
                  <span class="ch__row-label"></span>
                  <div class="ch__groups">
                    <span v-for="j in 6" :key="j" class="st-skeleton ch__sk ch__sk--group"></span>
                  </div>
                </div>

                <div class="ch__row">
                  <span class="ch__row-label"></span>
                  <div class="ch__models">
                    <span v-for="j in 10" :key="j" class="st-skeleton ch__sk ch__sk--model"></span>
                  </div>
                </div>
              </section>
            </div>

            <footer class="ch__card-foot">
              <span class="ch__foot-item">
                <span class="st-skeleton ch__sk ch__sk--foot-k"></span>
                <span class="st-skeleton ch__sk ch__sk--foot-v"></span>
              </span>
              <span class="ch__foot-item">
                <span class="st-skeleton ch__sk ch__sk--foot-k"></span>
                <span class="st-skeleton ch__sk ch__sk--foot-v"></span>
              </span>
            </footer>
          </article>
          </template>

          <template v-else>
          <article
            v-for="channel in filteredChannels"
            :key="channel.name"
            class="ch__card"
            :style="{ '--accent': accentOfChannel(channel) }"
          >
            <span class="ch__card-glow" aria-hidden="true"></span>

            <header class="ch__card-head">
              <span class="ch__card-icon" aria-hidden="true">
                <PlatformIcon :platform="primaryPlatform(channel)" size="md" />
              </span>
              <div class="ch__card-id">
                <h2 class="ch__name">{{ channel.name }}</h2>
                <p v-if="channel.description" class="ch__desc">{{ channel.description }}</p>
              </div>
              <span class="ch__count">{{ countLabel(channel.platforms.length, 'ch.platforms') }}</span>
            </header>

            <div class="ch__sections">
              <section
                v-for="section in channel.platforms"
                :key="section.platform"
                class="ch__section"
                :style="{ '--accent': accentOfPlatform(section.platform) }"
              >
                <div class="ch__section-head">
                  <span class="ch__platform-icon" aria-hidden="true">
                    <PlatformIcon :platform="section.platform as GroupPlatform" size="sm" />
                  </span>
                  <span class="ch__platform">{{ platformLabel(section.platform) }}</span>
                  <span class="ch__dot" aria-hidden="true"></span>
                  <span class="ch__meta">{{ countLabel(section.groups.length, 'ch.groups') }} · {{ countLabel(section.supported_models.length, 'ch.models') }}</span>
                </div>

                <div v-if="section.groups.length" class="ch__row">
                  <span class="ch__row-label">{{ lc('分组', 'Groups') }}</span>
                  <div class="ch__groups">
                    <span
                      v-for="g in section.groups"
                      :key="g.id"
                      class="ch__group"
                      :class="{ 'ch__group--exclusive': g.is_exclusive, 'ch__group--sub': g.subscription_type === 'subscription' }"
                      :title="g.name"
                    >
                      <i class="ch__group-dot" aria-hidden="true"></i>
                      <span class="ch__group-name">{{ g.name }}</span>
                      <b class="ch__group-rate st-num">{{ formatRate(rateOf(g.id, g.rate_multiplier)) }}x</b>
                    </span>
                  </div>
                </div>

                <div v-if="section.supported_models.length" class="ch__row">
                  <span class="ch__row-label">{{ lc('模型', 'Models') }}</span>
                  <div class="ch__models">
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
                </div>
                <p v-else class="ch__empty-line">{{ t('availableChannels.noModels') }}</p>
              </section>
            </div>

            <!-- 页脚：钉在卡片底部，内容少的卡也不会显得下半截空着 -->
            <footer class="ch__card-foot">
              <span class="ch__foot-item">
                <span class="ch__foot-k">{{ c('ch.statPlatforms') }}</span>
                <span class="ch__foot-v st-num">{{ channel.platforms.length }}</span>
              </span>
              <span class="ch__foot-item">
                <span class="ch__foot-k">{{ c('ch.statModels') }}</span>
                <span class="ch__foot-v st-num">{{ modelCountOf(channel) }}</span>
              </span>
            </footer>
          </article>
          </template>
        </div>

        <!-- 空状态 -->
        <div v-else class="ch__empty st-card st-card--pad">
          <div class="ch__empty-body">
            <h2 class="ch__empty-title">
              {{ searchQuery.trim() ? c('ch.empty') : t('availableChannels.empty') }}
            </h2>
            <p class="ch__empty-hint">
              <template v-if="searchQuery.trim()">
                {{ lc('换个关键词，或者清空搜索看全部渠道。', 'Try another keyword, or clear the search to see every channel.') }}
              </template>
              <template v-else>
                {{ lc(
                  '渠道由管理员按分组开通。开通后，这里会按平台列出你能走的模型和实际生效的倍率。',
                  'Channels are opened by an administrator per group. Once yours are on, this page lists the platforms, models and multipliers that apply to you.',
                ) }}
              </template>
            </p>
            <div class="ch__empty-actions">
              <button
                v-if="searchQuery.trim()"
                type="button"
                class="st-btn st-btn--quiet st-btn--sm"
                @click="searchQuery = ''"
              >
                {{ c('ch.clearSearch') }}
              </button>
              <button type="button" class="st-btn st-btn--primary st-btn--sm" @click="loadChannels">
                {{ c('ch.refresh') }}
              </button>
            </div>
            <p v-if="!searchQuery.trim()" class="ch__empty-foot">
              {{ lc('刚被加进新的分组？等几秒再刷新一次。', 'Just added to a new group? Give it a few seconds, then refresh.') }}
            </p>
          </div>
          <div class="ch__empty-art" aria-hidden="true">
            <span class="ch__empty-line"></span>
            <span class="ch__empty-line"></span>
            <span class="ch__empty-line"></span>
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
import PlatformIcon from '@/theme/components/common/PlatformIcon.vue'
import userChannelsAPI, {
  type UserAvailableChannel,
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

/** 骨架卡数量：与桌面端一屏能看到的卡数相当（3 列 × 2 行）。 */
const SKELETON_CARDS = 6

/** 只在「还没有旧数据」时铺骨架：刷新时沿用旧列表原地更新，不闪骨架。 */
const showSkeleton = computed(() => loading.value && channels.value.length === 0)

/**
 * 搜索过滤：
 * - 命中渠道名/描述 → 整个渠道（所有 platforms）都保留
 * - 否则按 platform/group/model 维度在 sections 里过滤，保留有匹配的 section
 * - 所有 sections 都不匹配时，渠道本身被过滤掉
 */
/** 平台总数与模型总数：页头三个大数字的来源。 */
const platformTotal = computed(() => {
  const set = new Set<string>()
  for (const ch of channels.value) for (const p of ch.platforms) set.add(p.platform)
  return set.size
})
const modelTotal = computed(() => {
  const set = new Set<string>()
  for (const ch of channels.value) for (const p of ch.platforms) for (const m of p.supported_models) set.add(m.name)
  return set.size
})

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

/* ---- 卡片配色：按平台主色给图标、徽标、模型标签上色 ---- */
function accentOfPlatform(platform: string): string {
  return platformAccentColor(platform)
}

function primaryPlatform(channel: UserAvailableChannel): GroupPlatform {
  const first = channel.platforms[0]?.platform
  return (first ?? 'openai') as GroupPlatform
}

function accentOfChannel(channel: UserAvailableChannel): string {
  return accentOfPlatform(channel.platforms[0]?.platform ?? '')
}

/* ---- 模型折叠：卡片高度差异的最大来源是模型条数，超过阈值先收起 ---- */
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

/** 卡片底部统计：该渠道去重后的模型总数。 */
function modelCountOf(channel: UserAvailableChannel): number {
  const set = new Set<string>()
  for (const p of channel.platforms) for (const m of p.supported_models) set.add(m.name)
  return set.size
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

/**
 * 计数文案：中文量词天然不带单复数（1 个平台 / 3 个平台），
 * 英文需要区分 platform / platforms，避免出现「1 platforms」。
 */
const EN_SINGULAR: Record<string, string> = {
  'ch.platforms': 'platform',
  'ch.groups': 'group',
  'ch.models': 'model',
}

function countLabel(n: number, key: string): string {
  const word = !isZh.value && n === 1 ? (EN_SINGULAR[key] ?? c(key)) : c(key)
  return n + ' ' + word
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
.ch { padding-top: clamp(8px, 1vw, 12px); }

.ch__hero {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: clamp(12px, 1.6vw, 20px);
  margin-bottom: clamp(12px, 1.4vw, 18px);
}
.ch__intro { flex: 1 1 480px; min-width: 0; max-width: 62ch; }

.ch__stats {
  display: flex;
  flex-wrap: wrap;
  gap: clamp(14px, 2vw, 24px);
  margin: 0;
}
.ch__stat { min-width: 72px; }
.ch__stat dt { margin: 0; }
.ch__stat dd { margin: 0; }

.ch__tools { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.ch__search {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  width: min(320px, 58vw);
  padding-inline: 14px;
  border-radius: 999px;
  border: 1px solid var(--st-line-2);
  background: var(--st-bg);
  color: var(--st-ink-3);
  transition: border-color var(--st-t) var(--st-ease), box-shadow var(--st-t) var(--st-ease);
}
.ch__search:focus-within { border-color: var(--st-brand-text); box-shadow: 0 0 0 4px var(--st-brand-soft); }
.ch__search input { flex: 1; min-width: 0; border: 0; outline: none; background: transparent; color: var(--st-ink); font-size: 0.88rem; }
.ch__search input::placeholder { color: var(--st-ink-3); }
.ch__spin { animation: ch-spin 900ms linear infinite; }
@keyframes ch-spin { to { transform: rotate(360deg); } }

/* ---- 卡片网格：每张卡一个渠道，按平台主色着色 ---- */
/* 行内等高：不设 align-items，卡片默认 stretch 撑满整行，同排卡片高度天然一致 */
.ch__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr));
  gap: 16px;
}

.ch__card {
  --accent: var(--st-brand);
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 16px;
  /* 撑满行高：内容少的卡不会缩成一截，同排底边对齐 */
  height: 100%;
  padding: clamp(16px, 1.8vw, 20px);
  border-radius: var(--st-r-lg, 20px);
  border: 1px solid var(--st-line);
  background: var(--st-bg);
  overflow: hidden;
  box-shadow: var(--st-shadow-1);
  transition: border-color var(--st-t) var(--st-ease), box-shadow var(--st-t) var(--st-ease),
    transform var(--st-t-fast) var(--st-ease);
}
.ch__card:hover {
  border-color: color-mix(in srgb, var(--accent) 38%, var(--st-line));
  box-shadow: var(--st-shadow-2);
  transform: translateY(-1px);
}
.ch__card-glow {
  position: absolute;
  inset: -40% 40% auto -10%;
  height: 150px;
  background: radial-gradient(closest-side, color-mix(in srgb, var(--accent) 16%, transparent), transparent);
  pointer-events: none;
}

.ch__card-head { position: relative; display: flex; align-items: flex-start; gap: 11px; min-width: 0; }
.ch__card-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--accent) 26%, transparent);
}
.ch__card-id { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.ch__name {
  margin: 0;
  font-family: var(--st-font-display);
  font-size: 1.02rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.35;
  color: var(--st-ink);
  overflow-wrap: anywhere;
}
.ch__desc { margin: 0; font-size: 0.78rem; line-height: 1.6; color: var(--st-ink-3); overflow-wrap: anywhere; }
.ch__count {
  flex: none;
  align-self: flex-start;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 600;
  white-space: nowrap;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 11%, transparent);
  border: 1px solid color-mix(in srgb, var(--accent) 24%, transparent);
}

/* ---- 平台段：图标 + 名称 + 计数，分组与模型在其下 ---- */
.ch__sections { position: relative; flex: 1 1 auto; display: flex; flex-direction: column; gap: 12px; }
.ch__section {
  --accent: var(--st-brand);
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--st-line);
}
.ch__section:first-child { padding-top: 0; border-top: 0; }
.ch__section-head { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; color: var(--st-ink-2); }
.ch__platform-icon {
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 7px;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
}
.ch__platform { font-size: 0.8rem; font-weight: 600; color: var(--st-ink); letter-spacing: -0.01em; }
.ch__dot { width: 3px; height: 3px; border-radius: 50%; background: var(--st-line-2); }
.ch__meta { font-size: 0.72rem; color: var(--st-ink-3); font-variant-numeric: tabular-nums; }

/* ---- 分组 / 模型分行：左侧竖排小标签，一眼分清这一行是什么 ---- */
.ch__row { display: flex; align-items: flex-start; gap: 10px; }
.ch__row-label {
  flex: none;
  width: 30px;
  padding-top: 4px;
  font-size: 0.66rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  line-height: 1.45;
  color: var(--st-ink-3);
  text-align: left;
}
.ch__row > .ch__groups,
.ch__row > .ch__models { flex: 1; min-width: 0; }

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

/* ---- 卡片页脚：钉底，同排卡片底边信息对齐 ---- */
.ch__card-foot {
  position: relative;
  display: flex;
  align-items: center;
  gap: 18px;
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid color-mix(in srgb, var(--st-line) 70%, transparent);
}
.ch__foot-item { display: inline-flex; align-items: baseline; gap: 5px; min-width: 0; }
.ch__foot-k { font-size: 0.7rem; letter-spacing: 0.04em; text-transform: uppercase; color: var(--st-ink-3); }
.ch__foot-v { font-size: 0.8rem; font-weight: 600; color: var(--st-ink-2); }

.ch__empty-line { margin: 0; font-size: 0.74rem; color: var(--st-ink-3); }

/* ---- 骨架：尺寸按真实卡片量出来（图标 38 / 平台段 22 / 分组 29 / 模型 25 / 页脚 33） ---- */
.ch__sk { display: block; flex: none; border-radius: 6px; }
/* 骨架卡不参与悬停与点击 */
.ch__card--skeleton { pointer-events: none; }
.ch__card--skeleton:hover { border-color: var(--st-line); box-shadow: var(--st-shadow-1); transform: none; }

/* 页头统计与工具条 */
.ch__sk--stat-label { width: 52px; height: 18.19px; }
.ch__sk--stat-value { width: 38px; height: 26.28px; }
.ch__sk--search { width: min(320px, 58vw); height: 42px; border-radius: 999px; }
.ch__sk--refresh { width: 108px; height: 42px; border-radius: 999px; }

/* 卡片头：图标 + 名称 / 描述 + 平台数徽标 */
.ch__sk--icon { width: 38px; height: 38px; border-radius: 12px; }
.ch__sk--name { width: 62%; height: 22px; }
.ch__sk--desc { width: 84%; height: 20px; }
.ch__sk--count { width: 61px; height: 24px; border-radius: 999px; margin-left: auto; }

/* 平台段：图标 + 名称 + 计数 */
.ch__sk--platform-icon { width: 22px; height: 22px; border-radius: 7px; }
.ch__sk--platform { width: 60px; height: 20px; }
.ch__sk--meta { width: 107px; height: 18px; }

/* 分组 / 模型标签：与真实标签同高（29 / 25），换行节奏一致 */
.ch__sk--group { width: 118px; height: 29.22px; border-radius: 10px; }
.ch__sk--model { width: 104px; height: 25.03px; border-radius: 8px; }

/* 页脚：两个「标签 + 数字」 */
.ch__sk--foot-k { width: 24px; height: 18px; }
.ch__sk--foot-v { width: 10px; height: 20px; }

.ch__state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding-block: clamp(40px, 7vw, 72px);
  text-align: center;
}

/* ---- 空态：左文右线稿，像一页说明而不是一块空白 ---- */
.ch__empty {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: clamp(18px, 3vw, 40px);
  padding: clamp(26px, 3.4vw, 44px);
  overflow: hidden;
}
.ch__empty-body { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; min-width: 0; }
.ch__empty-title { margin: 0; font-family: var(--st-font-display); font-size: clamp(1.35rem, 2.1vw, 1.7rem); font-weight: 600; letter-spacing: -0.03em; line-height: 1.2; color: var(--st-ink); }
.ch__empty-hint { margin: 0; font-size: 0.9rem; line-height: 1.7; color: var(--st-ink-2); max-width: 56ch; }
.ch__empty-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
.ch__empty-foot { margin: 2px 0 0; font-size: 0.78rem; line-height: 1.6; color: var(--st-ink-3); }
.ch__empty-art { display: none; position: relative; align-self: stretch; min-height: 150px; }
.ch__empty-art::before,
.ch__empty-art::after { content: ""; position: absolute; border-radius: 50%; }
.ch__empty-art::before { inset: 8% 18% 12% 10%; border: 1px solid var(--st-line); }
.ch__empty-art::after { inset: 26% 4% 26% 30%; border: 1px solid var(--st-line); }
.ch__empty-line { position: absolute; left: 0; right: 12%; height: 1px; background: var(--st-line); }
.ch__empty-line:nth-child(1) { top: 22%; }
.ch__empty-line:nth-child(2) { top: 50%; right: 26%; }
.ch__empty-line:nth-child(3) { top: 78%; right: 4%; }
@media (min-width: 860px) {
  .ch__empty { grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr); align-items: center; }
  .ch__empty-art { display: block; }
}
.ch__state-mark {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 1px solid var(--st-line);
  background: var(--st-bg-soft);
  color: var(--st-ink-3);
}
.ch__state-title { margin: 0; font-size: 0.92rem; line-height: 1.6; color: var(--st-ink-2); max-width: 42ch; }

@media (max-width: 720px) {
  .ch__intro { flex: 1 1 100%; }
  .ch__tools { width: 100%; }
  .ch__search { flex: 1; width: auto; height: 46px; }
  .ch__refresh { min-height: 46px; }
  .ch__stats { gap: 20px; }
  .ch__stat { flex: 1 1 0; }
  .ch__grid { grid-template-columns: minmax(0, 1fr); }
  .ch__name { font-size: 0.98rem; }

  /* 窄屏工具条与数字都更高/更矮，骨架按实测同步 */
  .ch__sk--search { flex: 1 1 100%; width: auto; height: 46px; }
  .ch__sk--refresh { width: 76px; height: 46px; }
  .ch__sk--stat-value { height: 23px; }
}

@media (max-width: 560px) {
  .ch__meta,
  .ch__model,
  .ch__empty-line,
  .ch__desc { font-size: 0.78rem; }
  .ch__rate { font-size: 11px; }
  .ch__search input { font-size: 0.92rem; }
}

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
