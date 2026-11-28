<template>
  <UserShell>
    <section class="st-section--tight ch">
      <div class="st-shell">
        <header class="ch__hero">
          <div class="ch__intro">
            <dl v-if="channels.length > 0" class="ch__stats st-reveal" style="--i: 3">
              <div class="ch__stat st-stat">
                <dt class="st-stat__label">{{ c('ch.statChannels') }}</dt>
                <dd class="st-stat__value st-num">{{ channels.length }}</dd>
              </div>
              <div class="ch__stat st-stat">
                <dt class="st-stat__label">{{ c('ch.statPlatforms') }}</dt>
                <dd class="st-stat__value st-num">{{ platformTotal }}</dd>
              </div>
              <div class="ch__stat st-stat">
                <dt class="st-stat__label">{{ c('ch.statModels') }}</dt>
                <dd class="st-stat__value st-num">{{ modelTotal }}</dd>
              </div>
            </dl>
          </div>

          <div v-if="channels.length > 0" class="ch__tools st-reveal" style="--i: 3">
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

        <!-- 加载骨架 -->
        <div v-else-if="loading && channels.length === 0" class="ch__grid" aria-busy="true" aria-live="polite">
          <div v-for="i in 6" :key="i" class="st-card ch__skeleton">
            <div class="ch__sk-head">
              <span class="st-skeleton ch__sk-tile"></span>
              <span class="st-skeleton ch__sk-line ch__sk-line--title"></span>
            </div>
            <span class="st-skeleton ch__sk-line ch__sk-line--wide"></span>
            <div class="ch__sk-pills">
              <span v-for="j in 4" :key="j" class="st-skeleton ch__sk-pill"></span>
            </div>
          </div>
        </div>

        <!-- 渠道卡片网格 -->
        <div v-else-if="filteredChannels.length > 0" class="ch__grid">
          <article
            v-for="(channel, idx) in filteredChannels"
            :key="channel.name"
            class="ch__card st-reveal"
            :style="{ '--i': Math.min(idx + 1, 8), '--accent': accentOfChannel(channel) }"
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

                <div v-if="section.groups.length" class="ch__groups">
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

                <div v-if="section.supported_models.length" class="ch__models">
                  <button
                    v-for="m in visibleModels(channel, section)"
                    :key="m.name"
                    type="button"
                    class="ch__model"
                    :class="{ 'ch__model--copied': isCopied(section.platform, m.name) }"
                    :title="copyHint(m.name)"
                    @click="copyModel(section.platform, m.name)"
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
  </UserShell>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import UserShell from '@/components/shell/UserShell.vue'
import PlatformIcon from '@/components/common/PlatformIcon.vue'
import userChannelsAPI, { type UserAvailableChannel, type UserChannelPlatformSection } from '@/api/channels'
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
  gap: clamp(20px, 3vw, 36px);
  margin-bottom: clamp(20px, 2.6vw, 30px);
}
.ch__intro { flex: 1 1 480px; min-width: 0; max-width: 62ch; }

.ch__stats {
  display: flex;
  flex-wrap: wrap;
  gap: clamp(18px, 3.4vw, 44px);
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
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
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
  border: 1px solid color-mix(in srgb, var(--accent) 20%, var(--st-line));
  background: color-mix(in srgb, var(--accent) 7%, var(--st-bg-soft));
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

/* ---- 骨架 ---- */
.ch__skeleton {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: clamp(16px, 1.8vw, 20px);
  min-height: 148px;
}
.ch__sk-head { display: flex; align-items: center; gap: 11px; }
.ch__sk-tile { width: 38px; height: 38px; border-radius: 12px; display: block; flex: none; }
.ch__sk-line { height: 12px; border-radius: 6px; display: block; }
.ch__sk-line--title { width: 46%; height: 15px; }
.ch__sk-line--wide { width: 76%; }
.ch__sk-pills { display: flex; flex-wrap: wrap; gap: 6px; }
.ch__sk-pill { height: 22px; width: 84px; border-radius: 7px; }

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
}

@media (max-width: 560px) {
  .ch__meta,
  .ch__model,
  .ch__empty-line,
  .ch__desc { font-size: 0.78rem; }
  .ch__rate { font-size: 11px; }
  .ch__search input { font-size: 0.92rem; }
}
</style>
