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
            ></iframe>
          </div>
        </div>
      </div>
    </section>
  </UserShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import UserShell from '@/theme/components/shell/UserShell.vue'
import { useAppStore } from '@/stores'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import type { CustomMenuItem } from '@/types'

const { c } = useSimpleCopy()
const appStore = useAppStore()
const route = useRoute()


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
.topup__wrap { display: flex; flex-direction: column; gap: var(--st-console-gap, 16px); min-height: calc(100dvh - 140px); }
.topup__tabs { display: flex; }
.topup__tabs .st-seg { flex-wrap: wrap; }

.topup__stage { display: flex; flex-direction: column; gap: var(--st-console-gap, 16px); flex: 1 1 auto; min-height: 0; }
.topup__bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.topup__meta { display: inline-flex; align-items: center; gap: 10px; min-width: 0; flex-wrap: wrap; }
.topup__hint { font-size: 0.76rem; color: var(--st-ink-3); }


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

  /* 移动端：两个渠道名都长（"云猫卡密购买（支付宝）"），胶囊分段 Control 一换行就
     只剩一坨深底 + 半截文字。这里拆成两张独立的渠道卡：整行可点、左侧圆点标示
     选中态，字不再被挤断。 */
  .topup__tabs { width: 100%; }
  .topup__tabs .st-seg {
    width: 100%;
    flex-direction: column;
    flex-wrap: nowrap;
    gap: 8px;
    padding: 0;
    border: 0;
    background: none;
  }
  .topup__tabs .st-seg__item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    height: auto;
    min-height: 46px;
    padding: 11px 14px;
    border: 1px solid var(--st-line);
    border-radius: var(--st-r-md);
    background: var(--st-bg-soft);
    font-size: 0.84rem;
    font-weight: 500;
    color: var(--st-ink-2);
    text-align: left;
    line-height: 1.35;
    white-space: normal;
  }
  .topup__tabs .st-seg__item::before {
    content: "";
    flex: none;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--st-line-2);
    transition: background-color var(--st-t) var(--st-ease), box-shadow var(--st-t) var(--st-ease);
  }
  .topup__tabs .st-seg__item--active {
    border-color: var(--st-brand-line);
    background: color-mix(in srgb, var(--st-brand) 12%, var(--st-bg));
    color: var(--st-ink);
    font-weight: 600;
    box-shadow: none;
  }
  .topup__tabs .st-seg__item--active::before {
    background: var(--st-brand);
    box-shadow: 0 0 0 3px var(--st-brand-soft);
  }
}
</style>
