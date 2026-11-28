<template>
  <UserShell :show-footer="false">
    <section class="st-section--tight topup">
      <div class="st-shell topup__wrap">
        <!-- 渠道切换：来自后端 custom_menu_items，不写死在代码里 -->
        <div v-if="shops.length > 1" class="topup__tabs st-reveal">
          <div class="st-seg" role="tablist" :aria-label="c('topup.methods')">
            <button
              v-for="shop in shops"
              :key="shop.id"
              type="button"
              class="st-seg__item"
              :class="{ 'st-seg__item--active': activeId === shop.id }"
              @click="selectShop(shop.id)"
            >
              {{ shop.label }}
            </button>
          </div>
        </div>

        <!-- 无可用渠道 -->
        <div v-if="!shops.length" class="st-card st-card--pad topup__state">
          <span class="topup__mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6">
              <path d="M3 7.5h18v9H3z" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M3 10.5h18M8 14.5h3" stroke-linecap="round" />
            </svg>
          </span>
          <h2 class="st-display-3">{{ c('topup.emptyTitle') }}</h2>
          <p class="st-body">{{ c('topup.emptyBody') }}</p>
        </div>

        <!-- 嵌入的第三方卡密商城 -->
        <div v-else class="topup__stage st-reveal">
          <div class="topup__bar">
            <span class="topup__meta">
              <span v-if="!frameReady" class="topup__loading" role="status" aria-live="polite">
                <span class="topup__spinner" aria-hidden="true"></span>
                {{ lc('商城加载中…', 'Loading store…') }}
              </span>
              <span class="topup__hint">{{ c('topup.hint') }}</span>
            </span>
            <a
              :href="activeShop?.url"
              target="_blank"
              rel="noopener noreferrer"
              class="st-btn st-btn--quiet st-btn--sm"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                <path d="M14 4h6v6M20 4l-9 9M9 4H5a2 2 0 00-2 2v13a2 2 0 002 2h13a2 2 0 002-2v-4" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              {{ c('topup.openExternal') }}
            </a>
          </div>
          <div class="topup__frame-wrap">
            <!-- key 保证切换渠道时重建 iframe，避免上一家的页面残留 -->
            <iframe
              :key="activeId"
              :src="activeShop?.url"
              class="topup__frame"
              :title="activeShop?.label"
              referrerpolicy="no-referrer-when-downgrade"
              allow="clipboard-write"
              @load="onFrameLoad"
            ></iframe>
          </div>
        </div>
      </div>
    </section>
  </UserShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import UserShell from '@/components/shell/UserShell.vue'
import { useAppStore } from '@/stores'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import type { CustomMenuItem } from '@/types'

const { c } = useSimpleCopy()
const appStore = useAppStore()
const route = useRoute()

const { locale } = useI18n()

/** 页内小文案：中英各写一句，与全站 lc 习惯一致。 */
const isZh = computed(() => {
  const raw = (locale as unknown as { value?: unknown })?.value ?? locale
  return String(raw ?? '').toLowerCase().startsWith('zh')
})
function lc(zh: string, en: string): string {
  return isZh.value ? zh : en
}

/**
 * 充值渠道不是我们内置的支付，而是后端 settings/public 里的 custom_menu_items：
 * 运营在管理端配置「云猫卡密购买」「链动卡密购买」等第三方卡密商城链接，
 * 前端只负责把它们渲染成可切换的嵌入页。这里只取用户可见且有 URL 的项。
 */
const shops = computed<CustomMenuItem[]>(() => {
  const items = appStore.cachedPublicSettings?.custom_menu_items ?? []
  return items
    .filter((item) => {
      if (item.visibility === 'admin' || !item.url) return false
      // 同一份 custom_menu_items 里还有教程、文档等自定义页，这里只取卡密商城：
      // 这类店铺链接统一是 /shop/<店号> 形态，教程页是 .html 静态页。
      try {
        return new URL(item.url, window.location.origin).pathname.startsWith('/shop/')
      } catch {
        return false
      }
    })
    .slice()
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
})

const activeId = ref<string>('')
/** 第三方商城 iframe 是否已加载完首屏（用于隐藏占位） */
const frameReady = ref(false)
/** iframe 挂载时刻：用于忽略 about:blank 抢先触发的那次 load */
let frameMountedAt = 0

/** 第三方 SPA 在 load 之后还要拉接口才绘制，提示至少保留这么久，避免一闪而过。 */
const FRAME_MIN_LOADING_MS = 2500
let frameReadyTimer: ReturnType<typeof setTimeout> | null = null

function onFrameLoad(): void {
  // 新建 iframe 先加载 about:blank 并立刻触发一次 load；真实页面不可能这么快，
  // 因此挂载后 400ms 内的 load 一律忽略，否则状态会瞬间回落。
  const elapsed = Date.now() - frameMountedAt
  if (elapsed < 400) return
  const remain = Math.max(0, FRAME_MIN_LOADING_MS - elapsed)
  if (remain === 0) {
    frameReady.value = true
    return
  }
  if (frameReadyTimer) clearTimeout(frameReadyTimer)
  frameReadyTimer = setTimeout(() => {
    frameReady.value = true
    frameReadyTimer = null
  }, remain)
}

/** 兜底：第三方页面若因缓存等原因没触发可用的 load，超时后也要收起「加载中」。 */
let frameFallbackTimer: ReturnType<typeof setTimeout> | null = null

watch(activeId, () => {
  frameReady.value = false
  frameMountedAt = Date.now()
  if (frameReadyTimer) { clearTimeout(frameReadyTimer); frameReadyTimer = null }
  if (frameFallbackTimer) clearTimeout(frameFallbackTimer)
  frameFallbackTimer = setTimeout(() => {
    frameReady.value = true
    frameFallbackTimer = null
  }, 12000)
})

// 默认选中第一个；渠道列表变化时保证 activeId 仍然有效
watch(
  shops,
  (list) => {
    if (!list.length) {
      activeId.value = ''
      return
    }
    if (!list.some((item) => item.id === activeId.value)) {
      activeId.value = list[0].id
    }
  },
  { immediate: true }
)

const activeShop = computed(() => shops.value.find((item) => item.id === activeId.value) ?? null)

/** 支持 ?shop=<id> 直达某个渠道，方便侧栏之外的地方深链 */
watch(
  () => route.query.shop,
  (shop) => {
    if (typeof shop === 'string' && shops.value.some((item) => item.id === shop)) {
      activeId.value = shop
    }
  },
  { immediate: true }
)

function selectShop(id: string): void {
  if (id === activeId.value) return
  activeId.value = id
}
</script>

<style scoped>
.topup { padding-top: clamp(16px, 2vw, 24px); }
.topup__wrap { display: flex; flex-direction: column; gap: 12px; min-height: calc(100dvh - 140px); }
.topup__tabs { display: flex; }
.topup__tabs .st-seg { flex-wrap: wrap; }

.topup__stage { display: flex; flex-direction: column; gap: 8px; flex: 1 1 auto; min-height: 0; }
.topup__bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.topup__meta { display: inline-flex; align-items: center; gap: 10px; min-width: 0; flex-wrap: wrap; }
.topup__hint { font-size: 0.76rem; color: var(--st-ink-3); }

/* 加载提示：只占工具栏一行，不遮挡 iframe 内容 */
.topup__loading {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 0.72rem;
  color: var(--st-ink-2);
  background: var(--st-bg-soft);
  border: 1px solid var(--st-line);
}
.topup__spinner {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 1.5px solid var(--st-line-2);
  border-top-color: var(--st-brand-text);
  animation: topup-spin 900ms linear infinite;
}
@keyframes topup-spin { to { transform: rotate(360deg); } }

/* 外框沿用卡片的圆角与描边，iframe 内部是第三方页面，无法跟随主题。
   注意：外层高度来自 flex 撑开，iframe 的 height:100% 在「父级高度未定」时
   不生效，会退回到 min-height 从而在下方露出底色。这里用 flex 让 iframe 真正填满。 */
.topup__frame-wrap {
  flex: 1 1 auto;
  display: flex;
  position: relative;
  min-height: 560px;
  overflow: hidden;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-lg);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-1);
}
.topup__frame {
  display: block;
  flex: 1 1 auto;
  width: 100%;
  min-height: 560px;
  border: 0;
  background: #fff;
}



.topup__state { display: flex; flex-direction: column; align-items: center; gap: 10px; padding-block: clamp(40px, 6vw, 72px); text-align: center; }
.topup__mark { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 50%; border: 1px solid var(--st-brand-line); background: var(--st-brand-soft); color: var(--st-brand-text); }

@media (max-width: 639px) {
  .topup__frame-wrap { min-height: 480px; }
  .topup__frame { min-height: 480px; }
  .topup__tabs .st-seg { width: 100%; }
  .topup__tabs .st-seg__item { flex: 1 1 auto; }
}
</style>
