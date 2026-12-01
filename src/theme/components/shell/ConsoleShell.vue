<template>
  <div class="st-root st-grain cc">
    <aside class="cc__rail" :class="{ 'cc__rail--compact': railCollapsed }">
      <div class="cc__rail-head">
        <BrandMark to="/dashboard" :brand="consoleBrand" :aria-label="consoleBrand.name" class="cc__brand" />
        <span class="cc__version st-num" :title="displayVersion">{{ displayVersion }}</span>
      </div>

      <nav id="console-rail-nav" ref="railNavEl" class="cc__rail-nav" aria-label="console">
        <span ref="railSliderEl" class="cc__rail-slider" :style="railSliderStyle" aria-hidden="true"></span>
        <div v-for="group in railGroups" :key="group.key" class="cc__rail-group" role="group" :aria-label="group.label">
          <span v-if="!railCollapsed" class="cc__nav-caption" aria-hidden="true">{{ group.label }}</span>
          <router-link
            v-for="item in group.items"
            :key="item.to"
            :to="item.to"
            :ref="(el: unknown) => setRailItemRef(item.to, el)"
            class="cc__rail-item"
            :aria-label="item.label"
            :title="railCollapsed ? item.label : undefined"
            :class="{ 'cc__rail-item--on': pendingTo !== null ? pendingTo === item.to : isActive(item.to) }"
            @pointerenter="preloadRouteFromEvent(item.to)"
            @pointerdown="preloadRouteFromEvent(item.to)"
          >
            <span class="cc__rail-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65">
                <path v-for="(d, i) in iconFor(item.to)" :key="i" :d="d" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </span>
            <span class="cc__rail-label">{{ item.label }}</span>
          </router-link>
        </div>
      </nav>

      <div class="cc__rail-prefs">
        <ThemeToggle :variant="railCollapsed ? 'icon' : 'tabs'" class="cc__rail-theme" />
        <button type="button" class="cc__rail-toggle" aria-controls="console-rail-nav"
          :aria-expanded="!railCollapsed" :aria-label="railToggleLabel" :title="railToggleLabel"
          @click="railCollapsed = !railCollapsed">
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
            <rect x="2.5" y="3.5" width="15" height="13" rx="2.5" />
            <path d="M7.5 4v12" />
            <path :d="railCollapsed ? 'm11 7.5 2.5 2.5-2.5 2.5' : 'm13 7.5-2.5 2.5 2.5 2.5'" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
    </aside>

    <div class="cc__body">
      <header ref="topRef" class="cc__top">
        <div class="cc__top-inner">
          <button
            ref="burgerRef"
            class="cc__burger"
            type="button"
            :aria-label="c('nav.menu')"
            :aria-expanded="drawerOpen"
            @click="drawerOpen = !drawerOpen"
          >
            <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6">
              <path v-if="!drawerOpen" d="M3.5 6h13M3.5 10h13M3.5 14h13" stroke-linecap="round" />
              <path v-else d="M5.5 5.5l9 9M14.5 5.5l-9 9" stroke-linecap="round" />
            </svg>
          </button>
          <div class="cc__page-head">
            <span class="cc__page-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65">
                <path v-for="(d, i) in pageIcon" :key="i" :d="d" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </span>
            <h1 class="cc__page-title">{{ pageTitle }}</h1>
          </div>

          <div class="cc__top-right">
            <details v-if="user" class="cc__balance" @focusout="closeBalanceOnBlur" @keydown.esc="closeBalance">
              <summary class="cc__balance-trigger" :aria-label="t('common.availableBalance') + ' ' + formatHeaderMoney(availableBalance)">
                <Icon name="creditCard" size="sm" aria-hidden="true" />
                <span class="cc__balance-label">{{ t('common.balance') }}</span>
                <span class="st-num">{{ formatHeaderMoney(availableBalance) }}</span>
                <span v-if="frozenBalance > 0" class="cc__balance-frozen st-num">
                  {{ t('common.frozenBalance') }} {{ formatHeaderMoney(frozenBalance) }}
                </span>
              </summary>
              <dl class="cc__balance-details">
                <div><dt>{{ t('common.availableBalance') }}</dt><dd class="st-num">{{ formatHeaderMoney(availableBalance) }}</dd></div>
                <div><dt>{{ t('common.frozenBalance') }}</dt><dd class="st-num">{{ formatHeaderMoney(frozenBalance) }}</dd></div>
                <div><dt>{{ t('common.totalBalance') }}</dt><dd class="st-num">{{ formatHeaderMoney(availableBalance + frozenBalance) }}</dd></div>
              </dl>
            </details>
            <LocaleSwitcher class="cc__top-lang" />
            <AnnouncementPopover class="cc__top-announcement" />

            <div ref="userRef" class="cc__user">
            <button
              ref="avatarRef"
              class="cc__user-trigger"
              :class="{ 'cc__user-trigger--open': menuOpen }"
              type="button"
              :aria-label="c('nav.account')"
              aria-haspopup="menu"
              :aria-expanded="menuOpen"
              @click="menuOpen = !menuOpen"
            >
              <span class="cc__avatar" aria-hidden="true">
                <img v-if="avatarUrl" :src="avatarUrl" alt="" />
                <span v-else>{{ initial }}</span>
              </span>
              <span class="cc__user-copy">
                <span class="cc__user-name">{{ displayName }}</span>
              </span>
              <svg class="cc__user-chev" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                <path d="M4.5 6l3.5 4 3.5-4" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>

            <transition name="cc-pop">
              <UserAccountCard
                v-if="menuOpen"
                ref="menuRef"
                class="cc__user-card"
                :style="cardStyle"
                @click.stop
                @navigate="menuOpen = false"
                @logout="signOut"
              />
              </transition>
            </div>
          </div>
        </div>
          <transition name="cc-drawer">
            <div v-if="drawerOpen" ref="drawerRef" class="cc__drawer" role="menu" @click.stop>
              <div class="cc__drawer-links" aria-label="console">
                <div v-for="group in railGroups" :key="group.key" class="cc__drawer-group" role="group" :aria-label="group.label">
                  <span class="cc__nav-caption" aria-hidden="true">{{ group.label }}</span>
                  <router-link
                    v-for="item in group.items"
                    :key="item.to"
                    :to="item.to"
                    class="cc__drawer-item"
                    :class="{ 'cc__drawer-item--on': pendingTo !== null ? pendingTo === item.to : isActive(item.to) }"
                    @pointerenter="preloadRouteFromEvent(item.to)"
                    @pointerdown="preloadRouteFromEvent(item.to)"
                  >
                    <span class="cc__drawer-ico" aria-hidden="true">
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65">
                        <path v-for="(d, i) in iconFor(item.to)" :key="i" :d="d" stroke-linecap="round" stroke-linejoin="round" />
                      </svg>
                    </span>
                    <span class="cc__drawer-label">{{ item.label }}</span>
                  </router-link>
                </div>
              </div>
              <div class="cc__drawer-prefs">
                <div class="cc__drawer-row">
                  <span class="cc__drawer-row-label">{{ c('console.theme') }}</span>
                  <ThemeToggle variant="tabs" class="cc__drawer-theme" />
                </div>
              </div>
            </div>
          </transition>
      </header>

      <main class="cc__main">
        <div :key="route.path" class="cc__page">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useLocalStorage } from '@vueuse/core'
import { version as packageVersion } from '../../../../package.json'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import BrandMark from './BrandMark.vue'
import { consoleBrand } from './consoleBrand'
import { iconForNav } from './navIcons'
import UserAccountCard from './UserAccountCard.vue'
import ThemeToggle from './ThemeToggle.vue'
import AnnouncementPopover from './AnnouncementPopover.vue'
import LocaleSwitcher from '@/theme/components/common/LocaleSwitcher.vue'
import Icon from '@/theme/components/icons/Icon.vue'
import { useAppStore, useAuthStore } from '@/stores'
import { formatCostFixed } from '@/utils/format'
import { sanitizeUrl } from '@/utils/url'
import { provideUserShell } from '@/composables/useUserShell'
import { FeatureFlags, resolveFeatureFlag } from '@/utils/featureFlags'

// 告诉页面里的 UserShell：外壳已经在 App 层，别再渲染一遍导航
provide('consoleShellActive', true)
// 同时声明本子树属于用户端外壳（共享组件判断外观用，见 composables/useUserShell）
provideUserShell()

const { c } = useSimpleCopy()
const { t } = useI18n()
const railCollapsed = useLocalStorage('beichen-console-rail-collapsed', false)
const railToggleLabel = computed(() => t(railCollapsed.value ? 'nav.expand' : 'nav.collapse'))
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const appStore = useAppStore()
const displayVersion = computed(() => {
  const version = appStore.siteVersion.trim() || packageVersion
  return /^\d/.test(version) ? `v${version}` : version
})

const user = computed(() => authStore.user)
const availableBalance = computed(() => Number(user.value?.balance ?? 0))
const frozenBalance = computed(() => Number(user.value?.frozen_balance ?? 0))
const displayName = computed(() => user.value?.username || user.value?.email?.split('@')[0] || '')
const initial = computed(() => String(user.value?.username || user.value?.email || '?').trim().charAt(0).toUpperCase())
const avatarUrl = computed(() => sanitizeUrl(user.value?.avatar_url || '', { allowRelative: true, allowDataUrl: true }))

function formatHeaderMoney(value: number) {
  return '$' + formatCostFixed(Number.isFinite(value) ? value : 0, 2)
}

function closeBalance(event: Event) {
  const details = event.currentTarget as HTMLDetailsElement
  details.open = false
}

function closeBalanceOnBlur(event: FocusEvent) {
  const details = event.currentTarget as HTMLDetailsElement
  if (!details.contains(event.relatedTarget as Node | null)) closeBalance(event)
}

const iconFor = iconForNav
function isActive(to: string) {
  return route.path === to || route.path.startsWith(to + '/')
}

const railGroups = computed(() => [
  {
    key: 'work',
    label: c('console.groups.work'),
    items: [
      { to: '/dashboard', label: c('nav.overview') },
      { to: '/usage', label: c('nav.usageRecords') },
    ],
  },
  {
    key: 'models',
    label: c('console.groups.models'),
    items: [
      { to: '/keys', label: c('nav.passes') },
      ...(resolveFeatureFlag(appStore.cachedPublicSettings, FeatureFlags.modelPlaza)
        ? [{ to: '/model-plaza', label: t('modelPlaza.title') }]
        : []),
      { to: '/available-channels', label: c('nav.channels') },
      { to: '/monitor', label: t('nav.channelStatus') },
    ],
  },
  {
    key: 'account',
    label: c('console.groups.account'),
    items: [
      { to: '/redeem', label: c('account.redeem') },
      { to: '/affiliate', label: c('account.affiliate') },
      { to: '/profile', label: c('nav.profile') },
    ],
  },
  {
    key: 'other',
    label: c('console.groups.other'),
    items: [
      { to: '/activities', label: t('dashboard.activityCenter') },
      { to: '/faq', label: t('dashboard.faq.tutorialTitle') },
    ],
  },
])
const railLinks = computed(() => railGroups.value.flatMap((group) => group.items))

const activeItem = computed(() => railLinks.value.find((item) => isActive(item.to)))
const pageIcon = computed(() => iconFor(activeItem.value?.to ?? route.path))
const pageTitle = computed(() => {
  if (activeItem.value) return activeItem.value.label
  const titleKey = typeof route.meta.titleKey === 'string' ? route.meta.titleKey : ''
  const translated = titleKey ? t(titleKey) : ''
  if (translated && translated !== titleKey) return translated
  return typeof route.meta.title === 'string' ? route.meta.title : c('nav.overview')
})

/* ---- 桌面端判定：与 App 的 consoleChrome 同一断点（min-width: 1024px） ----
   桌面端显示常驻侧栏；窄屏侧栏隐藏，入口改挂顶栏菜单按钮 + 抽屉。 */
const isDesktop = ref(typeof window === 'undefined' ? true : window.matchMedia('(min-width: 1024px)').matches)
let railMq: MediaQueryList | null = null

/* ---- 乐观高亮：懒加载路由落地前先点亮目标项，避免快速切换时旧菜单残留闪烁 ----
   router.beforeEach 覆盖点击 / 前进后退 / 程序化跳转；落地后交还 route 驱动。 */
const pendingTo = ref<string | null>(null)
const removePendingGuards = [
  router.beforeEach((to) => {
    const next = railLinks.value.find((item) => to.path === item.to || to.path.startsWith(item.to + '/'))
    pendingTo.value = next && !isActive(next.to) ? next.to : null
  }),
  // 导航失败（如 chunk 加载出错）时回退高亮，避免错误项常亮；
  // 仅当失败的仍是当前 pending 项才回退，防止快速连点时误清新导航的高亮
  router.afterEach((to, _from, failure) => {
    if (!failure) return
    const failed = railLinks.value.find((item) => to.path === item.to || to.path.startsWith(item.to + '/'))
    if (failed && pendingTo.value === failed.to) pendingTo.value = null
  }),
]
watch(() => route.path, () => {
  pendingTo.value = null
})

/* ---- 滑动高亮胶囊：激活底色在功能项之间平滑滑行（WAAPI，与底部 Tab 同套曲线） ----
   目标 = 乐观高亮(pendingTo) 优先，路由落地后回退 activeItem——点击瞬间胶囊就开始滑行。 */
const railNavEl = ref<HTMLElement | null>(null)
const railSliderEl = ref<HTMLElement | null>(null)
const railItemEls = new Map<string, HTMLElement>()
const railSlider = ref({ y: 0, h: 0, ready: false })
function setRailItemRef(to: string, el: unknown) {
  const dom = el instanceof HTMLElement ? el : ((el as { $el?: unknown } | null)?.$el instanceof HTMLElement ? (el as { $el: HTMLElement }).$el : null)
  if (dom) railItemEls.set(to, dom)
  else railItemEls.delete(to)
}
const railSliderTarget = computed(() => pendingTo.value ?? activeItem.value?.to ?? null)
const railSliderStyle = computed(() => ({
  top: `${railSlider.value.y}px`,
  height: `${railSlider.value.h}px`,
  opacity: railSliderTarget.value && railSlider.value.ready ? 1 : 0,
}))
async function syncRailSlider() {
  await nextTick()
  const nav = railNavEl.value
  const el = railSliderTarget.value ? railItemEls.get(railSliderTarget.value) : undefined
  // 侧栏隐藏（窄屏）时跳过，避免把胶囊定位到 0,0
  if (!nav || !el || nav.offsetWidth === 0) return
  const navRect = nav.getBoundingClientRect()
  const rect = el.getBoundingClientRect()
  const to = { y: rect.top - navRect.top + nav.scrollTop, h: rect.height }
  const from = railSlider.value.ready ? railSlider.value : null
  railSlider.value = { y: to.y, h: to.h, ready: true }
  if (from && railSliderEl.value && (from.y !== to.y || from.h !== to.h)) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    railSliderEl.value.animate(
      [{ transform: `translateY(${from.y - to.y}px)`, height: `${from.h}px` }, { transform: 'translateY(0)', height: `${to.h}px` }],
      { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    )
  }
}
watch([() => route.path, pendingTo, railCollapsed, isDesktop, () => railLinks.value.length], syncRailSlider, { immediate: true })

/* ---- 头像卡片 ---- */
const menuOpen = ref(false)
const menuRef = ref<HTMLElement | null>(null)
const avatarRef = ref<HTMLElement | null>(null)
/** 用户入口容器（胶囊 + 弹出的卡片）：点击其中任意位置都不应关闭 */
const userRef = ref<HTMLElement | null>(null)

/** 把 ref 解析成真实 DOM：卡片 ref 挂在组件上时拿到的是组件实例，需要取 $el */
function toElement(value: unknown): HTMLElement | null {
  if (value instanceof HTMLElement) return value
  if (value && typeof value === 'object' && '$el' in value) {
    const el = (value as { $el?: unknown }).$el
    if (el instanceof HTMLElement) return el
  }
  return null
}

function closeMenuOnOutside(e: MouseEvent) {
  if (!menuOpen.value) return
  const target = e.target as Node | null
  // 用户入口容器（胶囊 + 卡片）整体算内部
  if (
    toElement(userRef.value)?.contains(target) ||
    toElement(menuRef.value)?.contains(target) ||
    toElement(avatarRef.value)?.contains(target)
  ) return
  menuOpen.value = false
}
function closeMenuOnEsc(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    menuOpen.value = false
    drawerOpen.value = false
  }
}

/* ---- 移动端菜单抽屉：<1024px 时侧栏隐藏，功能入口改挂顶栏菜单按钮 ---- */
const drawerOpen = ref(false)
const drawerRef = ref<HTMLElement | null>(null)
const burgerRef = ref<HTMLElement | null>(null)

function closeDrawerOnOutside(e: MouseEvent) {
  if (!drawerOpen.value) return
  const eventPath = typeof e.composedPath === 'function' ? e.composedPath() : []
  const isInside = (el: HTMLElement | null) => {
    if (!el) return false
    if (eventPath.includes(el)) return true
    const target = e.target as Node | null
    return !!target && target.isConnected && el.contains(target)
  }
  if (isInside(drawerRef.value) || isInside(burgerRef.value) || isInside(avatarRef.value)) return
  drawerOpen.value = false
}
// 切换路由后抽屉自动收起；宽度跨回桌面端（侧栏回归）时也收起，避免抽屉悬空
watch(() => route.fullPath, () => { drawerOpen.value = false })
watch(isDesktop, (desktop) => { if (desktop) drawerOpen.value = false })

/* ---- 视图预加载：路由组件是懒加载 chunk，慢网络下点击要等 chunk 下载完才会换页。
   预热两条路径：① 外壳挂载后空闲时把侧栏全部视图 chunk 拉进内存；② 指标悬停/按下时
   提前拉对应 chunk。这样点击后路由在微任务内确认，视图立即切换（数据由页面自己显示加载态）。 */
const preloadedViews = new Set<string>()
function preloadRouteView(to: string): void {
  if (preloadedViews.has(to)) return
  preloadedViews.add(to)
  try {
    router.resolve(to).matched.forEach((record) => {
      Object.values(record.components ?? {}).forEach((comp) => {
        if (typeof comp === 'function') void (comp as () => Promise<unknown>)()
      })
    })
  } catch {
    /* 预加载失败不影响导航，路由守卫自己会拉 chunk */
  }
}
function preloadAllRailViews(): void {
  railLinks.value.forEach((item) => preloadRouteView(item.to))
}
function preloadRouteFromEvent(to: string): void {
  preloadRouteView(to)
}

/* ---- 用户卡片智能定位：默认在入口下方右对齐；左右/上下放不下就翻转，最后夹取到屏内 ----
   与原生下拉行为一致：不溢出视口永远优先。 */
const cardStyle = ref<Record<string, string>>({})
async function positionUserCard() {
  if (!menuOpen.value) { cardStyle.value = {}; return }
  await nextTick()
  // menuRef 挂在组件上：拿到的可能是组件实例，取它的根节点再量尺寸
  const raw: unknown = menuRef.value
  const card =
    raw instanceof HTMLElement
      ? raw
      : raw && typeof raw === 'object' && '$el' in raw && (raw as { $el: unknown }).$el instanceof HTMLElement
        ? (raw as { $el: HTMLElement }).$el
        : null
  const pill = avatarRef.value
  if (!card || !pill) return
  // 尺寸用 offset*（布局尺寸，不受进出场 transform 影响）
  const cw = card.offsetWidth
  const ch = card.offsetHeight
  const pr = pill.getBoundingClientRect()
  const margin = 12
  const vw = window.innerWidth
  const vh = window.innerHeight
  const origin = card.offsetParent as HTMLElement | null
  const o = origin ? origin.getBoundingClientRect() : { left: 0, top: 0, bottom: vh, right: vw }
  const style: Record<string, string> = { right: 'auto', transform: 'none' }
  // 横向：默认右对齐入口；右侧放不下且左侧放得下 → 翻到左侧；再夹取到屏内
  let left = pr.right - cw - o.left
  left = Math.max(margin - o.left, Math.min(left, vw - margin - cw - o.left))
  style.left = left + 'px'
  // 纵向：默认入口下方 12px；下方放不下且上方放得下 → 翻到上方
  // 与首页顶栏统一：卡片距胶囊 8px
  const belowTop = pr.bottom + 8 - o.top
  const fitsBelow = belowTop + ch <= vh - margin
  const fitsAbove = pr.top - 8 - ch >= margin
  if (!fitsBelow && fitsAbove) {
    style.top = 'auto'
    style.bottom = o.bottom - pr.top + 12 + 'px'
  } else {
    style.top = belowTop + 'px'
    style.bottom = 'auto'
  }
  cardStyle.value = style
}
watch(menuOpen, positionUserCard)

async function signOut() {
  menuOpen.value = false
  await authStore.logout()
  router.push('/login')
}

watch(() => route.fullPath, () => {
  menuOpen.value = false
})

/* ---- 自定义右键：控制台内屏蔽浏览器原生菜单（输入框/可编辑区域保留，便于复制粘贴） ---- */
function suppressNativeContextMenu(e: MouseEvent) {
  const target = e.target as HTMLElement | null
  if (!target) return
  if (target.closest('input, textarea, [contenteditable="true"], [contenteditable=""]')) return
  e.preventDefault()
}

const topRef = ref<HTMLElement | null>(null)
let toastAlignObserver: ResizeObserver | null = null

/**
 * 全局 Toast 被 Teleport 到 body，默认贴视口右缘；
 * 而控制台顶栏有 gutter 内缩 + 1560px 封顶居中，超宽屏下两者会错位。
 * 这里把顶栏右缘到视口右侧的距离写进 CSS 变量，供 Toast 对齐使用。
 */
function syncToastAlign() {
  const el = topRef.value
  if (!el) return
  const gap = Math.max(8, Math.round(window.innerWidth - el.getBoundingClientRect().right))
  document.documentElement.style.setProperty('--cc-top-right', gap + 'px')
}

onMounted(() => {
  syncRailSlider()
  syncToastAlign()
  if (typeof ResizeObserver !== 'undefined' && topRef.value) {
    toastAlignObserver = new ResizeObserver(syncToastAlign)
    toastAlignObserver.observe(topRef.value)
  }
  window.addEventListener('resize', syncToastAlign)
  document.addEventListener('contextmenu', suppressNativeContextMenu)
  if (typeof window.matchMedia === 'function') {
    railMq = window.matchMedia('(min-width: 1024px)')
    syncRailDesktop()
    if (typeof railMq.addEventListener === 'function') railMq.addEventListener('change', syncRailDesktop)
    else railMq.addListener?.(syncRailDesktop)
  }
  document.addEventListener('click', closeMenuOnOutside)
  document.addEventListener('click', closeDrawerOnOutside)
  document.addEventListener('keydown', closeMenuOnEsc)
  window.addEventListener('resize', syncRailSlider)
  window.addEventListener('resize', positionUserCard)
  // 空闲时预热全部侧栏视图 chunk（慢网络下点击功能立即换页；数据由页面自己加载）
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => preloadAllRailViews(), { timeout: 2000 })
  else window.setTimeout(preloadAllRailViews, 800)
})
function syncRailDesktop(e?: MediaQueryListEvent) {
  isDesktop.value = e ? e.matches : !!railMq?.matches
}
onBeforeUnmount(() => {
  toastAlignObserver?.disconnect()
  toastAlignObserver = null
  window.removeEventListener('resize', syncToastAlign)
  document.documentElement.style.removeProperty('--cc-top-right')
  document.removeEventListener('contextmenu', suppressNativeContextMenu)
  removePendingGuards.forEach((remove) => remove())
  if (typeof railMq?.removeEventListener === 'function') railMq.removeEventListener('change', syncRailDesktop)
  else railMq?.removeListener?.(syncRailDesktop)
  railMq = null
  document.removeEventListener('click', closeMenuOnOutside)
  document.removeEventListener('click', closeDrawerOnOutside)
  document.removeEventListener('keydown', closeMenuOnEsc)
  window.removeEventListener('resize', syncRailSlider)
  window.removeEventListener('resize', positionUserCard)
})
</script>

<style scoped>
.cc {
  flex-direction: row;
  align-items: flex-start;
  gap: 16px;
  padding: 14px 16px 0 22px;
  /* 与 .st-root 一致：低于最小支持宽度时整页横向滚动，不压缩布局 */
  min-width: var(--st-min-width);
}

/* ---- 左侧功能胶囊 ---- */
.cc__rail {
  position: sticky;
  /* 吸附位置必须等于自然位置（.cc 的 padding-top），否则从页顶起滚/滚回页顶时会跳 2px */
  top: 14px;
  z-index: 45;
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 8px;
  width: 236px;
  height: calc(100dvh - 28px);
  padding: 12px;
  border: 1px solid var(--st-line);
  border-radius: 28px;
  background: color-mix(in srgb, var(--st-bg) 82%, transparent);
  box-shadow: var(--st-shadow-2);
  backdrop-filter: blur(22px) saturate(160%);
  user-select: none;
}
.cc__rail-head {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 2px 8px 10px;
  /* 头部与功能区的分界：极淡内缩分隔线，比偏好区的分隔线更弱 */
  border-bottom: 1px solid color-mix(in srgb, var(--st-line) 55%, transparent);
  margin-bottom: 2px;
}
.cc__rail-head > .cc__brand { flex: 1 1 auto; min-width: 0; }
.cc__version {
  flex: none;
  max-width: 5.4rem;
  overflow: hidden;
  padding: 2px 7px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-xs);
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
  font-size: 0.72rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cc__rail-toggle {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 1px solid var(--st-line);
  border-radius: 10px;
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
  cursor: pointer;
}
.cc__rail-toggle:hover { background: var(--st-brand-soft); color: var(--st-brand-text); }
.cc__rail-toggle:focus-visible, .cc__rail-item:focus-visible { outline: 2px solid var(--st-brand); outline-offset: -2px; }
.cc__rail--compact { width: 72px; padding-inline: 9px; }
.cc__rail--compact .cc__rail-head { justify-content: center; padding-inline: 0; }
.cc__rail--compact .cc__rail-head > .cc__brand { flex: none; }
.cc__rail--compact .cc__rail-label,
.cc__rail--compact .cc__brand :deep(.bm__copy),
.cc__rail--compact .cc__version { display: none; }
.cc__rail--compact .cc__rail-item { justify-content: center; padding-inline: 0; }
.cc__rail--compact .cc__rail-theme { align-self: center; width: 36px; height: 36px; }
/* ---- 侧栏底部偏好区：和顶部首页工具组区分开 ---- */
.cc__rail-prefs {
  display: grid;
  flex: 0 0 auto;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px 8px;
  padding-top: 8px;
  border-top: 1px solid var(--st-line);
}
.cc__rail--compact .cc__rail-prefs { grid-template-columns: 1fr; justify-items: center; }
.cc__rail-theme {
  width: 100%;
}
.cc__rail-theme :deep(.ttg-tabs) {
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--st-bg-sink);
}
.cc__rail-theme :deep(.ttg-tabs__seg) {
  height: 30px;
  padding: 0 4px;
  border-radius: 9px;
}
.cc__rail-theme :deep(.ttg-tabs__label) {
  display: none;
}
.cc__rail-theme :deep(.ttg-tabs__ico) {
  width: 16px;
  height: 16px;
}
.cc__rail-theme :deep(.ttg-tabs__seg--on) {
  background: var(--st-brand);
  color: var(--st-brand-ink);
  box-shadow: none;
}

/* ---- 侧栏功能列表：用浏览器原生滚动条，跟随全局样式（无箭头） ---- */
.cc__rail-nav {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
  margin-right: -2px;
  padding: 2px 2px 2px 2px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.cc__rail-group { display: flex; flex: 0 0 auto; flex-direction: column; gap: 8px; }
.cc__nav-caption { padding: 4px 12px 0; color: var(--st-ink-3); font-size: 0.75rem; font-weight: 600; line-height: 1.3; }
.cc__rail-item {
  display: flex;
  position: relative;
  z-index: 1;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  padding: 0 12px;
  border-radius: 11px;
  color: var(--st-ink-2);
  font-size: 1rem;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  /* 只过渡文字颜色；背景色不过渡——激活切换瞬时完成，旧项不会渐隐闪烁 */
  transition: color var(--st-t-fast) var(--st-ease), transform var(--st-t-fast) var(--st-ease);
}
.cc__rail-item:hover {
  color: var(--st-ink);
  background: var(--st-bg-soft);
}
.cc__rail-item:active {
  transform: scale(0.985);
}
/* 激活底色由 .cc__rail-slider 滑动胶囊承担，项本身只切文字颜色与字重 */
.cc__rail-item--on,
.cc__rail-item--on:hover {
  color: var(--st-brand);
  background: transparent;
  font-weight: 600;
}
.cc__rail-slider {
  position: absolute;
  left: 2px;
  right: 2px;
  z-index: 0;
  border-radius: 11px;
  background: var(--st-brand-soft);
  pointer-events: none;
  transition: opacity 200ms var(--st-ease);
  will-change: transform, height;
}
.cc__rail-slider::before {
  content: '';
  position: absolute;
  inset: 12px auto 12px 0;
  width: 3px;
  border-radius: 3px;
  background: var(--st-brand);
}
.cc__rail-ico {
  display: grid;
  place-items: center;
  flex: none;
  width: 22px;
  height: 22px;
}
.cc__rail-label {
  font-size: 0.9375rem;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---- 右侧内容列 ---- */
.cc__body {
  --cc-content-max: 1560px;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: calc(100dvh - 14px);
}

.cc__top {
  --cc-top-item-height: 42px;
  position: sticky;
  /* 同 .cc__rail：吸附位置对齐 .cc 的 padding-top，避免滚动起始抖动 */
  top: 14px;
  z-index: 40;
  flex: 0 0 auto;
  /* 顶栏在内容列内浮动：跟随 gutter 内缩，超宽屏封顶居中，避免拉满整屏、用户入口贴边 */
  width: calc(100% - 2 * var(--st-gutter));
  max-width: calc(var(--cc-content-max) - 2 * var(--st-gutter));
  margin-inline: auto;
}
.cc__top-inner {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 50px;
}
.cc__page-head,
.cc__balance-trigger,
.cc__user-trigger,
.cc__top-lang :deep(.ls__trigger),
.cc__top-announcement :deep(.ann__btn) {
  height: var(--cc-top-item-height);
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-1);
}
.cc__page-head {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding-inline: 8px 14px;
}
.cc__page-ico {
  display: grid;
  place-items: center;
  flex: none;
  width: 26px;
  height: 26px;
  border: 1px solid var(--st-line);
  border-radius: 9px;
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
}
.cc__page-title {
  margin: 0;
  overflow: hidden;
  color: var(--st-ink);
  font-family: var(--st-font-display);
  font-size: 1.08rem;
  font-weight: 600;
  letter-spacing: -0.02em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ---- 顶栏用户入口 ---- */
.cc__user {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
}
.cc__top-right {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  margin-inline-start: auto;
}
.cc__top-announcement :deep(.ann__btn) { width: var(--cc-top-item-height); }
.cc__top-lang :deep(.ls__trigger) { padding-inline: 11px; }
.cc__top-lang :deep(.ls__trigger:hover),
.cc__top-announcement :deep(.ann__btn:hover),
.cc__top-announcement :deep(.ann__btn--active),
.cc__balance-trigger:hover,
.cc__balance[open] .cc__balance-trigger {
  border-color: var(--st-line-2);
  background: var(--st-bg-soft);
}
.cc__balance { position: relative; }
.cc__balance-trigger {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  color: var(--st-ink);
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  list-style: none;
  white-space: nowrap;
}
.cc__balance-trigger::-webkit-details-marker { display: none; }
.cc__balance-trigger:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.cc__balance-frozen {
  padding: 1px 5px;
  border-radius: 6px;
  background: var(--st-warn-soft);
  color: var(--st-warn);
  font-size: 0.68rem;
}
.cc__balance-details {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 70;
  display: grid;
  gap: 7px;
  min-width: 188px;
  padding: 12px;
  border: 1px solid var(--st-line);
  border-radius: 12px;
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
  font-size: 0.78rem;
}
.cc__balance:not([open]) .cc__balance-details { display: none; }
.cc__balance-details div { display: flex; justify-content: space-between; gap: 12px; }
.cc__balance-details div:last-child { padding-top: 7px; border-top: 1px solid var(--st-line); }
.cc__balance-details dt { color: var(--st-ink-2); }
.cc__balance-details dd { margin: 0; font-weight: 600; }
.cc__user-trigger {
  display: flex;
  align-items: center;
  gap: 9px;
  max-width: 280px;
  padding: 4px 12px 4px 5px;
  color: inherit;
  font-family: inherit;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.cc__user-trigger:hover,
.cc__user-trigger--open {
  border-color: var(--st-line-2);
  background: var(--st-bg-soft);
}
.cc__user-trigger:focus-visible {
  outline: 2px solid var(--st-brand);
  outline-offset: 2px;
}
.cc__avatar {
  display: grid;
  place-items: center;
  flex: none;
  width: 28px;
  height: 28px;
  overflow: hidden;
  border: 1px solid var(--st-line-2);
  border-radius: 50%;
  background: var(--st-bg-soft);
  color: var(--st-ink);
  font-size: 0.76rem;
  font-weight: 600;
}
.cc__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cc__user-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  text-align: left;
}
.cc__user-name {
  overflow: hidden;
  color: var(--st-ink);
  font-size: 0.84rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cc__user-chev {
  flex: none;
  color: var(--st-ink-3);
  transition: transform var(--st-t-fast) var(--st-ease);
}
.cc__user-trigger--open .cc__user-chev {
  transform: rotate(180deg);
}

/* ---- 用户个人卡片：外壳只负责定位，视觉全部交给 UserAccountCard ---- */
/* 与首页顶栏统一：卡片距胶囊 8px，右缘贴胶囊右缘 */
.cc__user-card {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 80;
  width: 280px;
}
.cc__card-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
}
.cc__card-avatar {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  overflow: hidden;
  border: 1px solid var(--st-line-2);
  border-radius: 50%;
  background: var(--st-bg-soft);
  color: var(--st-ink);
  font-size: 0.76rem;
  font-weight: 600;
}
.cc__card-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cc__card-who {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.cc__card-name {
  overflow: hidden;
  color: var(--st-ink);
  font-size: 0.84rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cc__card-mail {
  overflow: hidden;
  color: var(--st-ink-3);
  font-size: 0.72rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cc__card-balance {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0 4px 6px;
  padding: 12px;
  border: 1px solid var(--st-line);
  border-radius: 14px;
  background: linear-gradient(135deg, var(--st-brand-soft), var(--st-bg-soft));
}
.cc__card-balance-label {
  color: var(--st-ink-3);
  font-size: 0.7rem;
  letter-spacing: 0.04em;
}
.cc__card-balance-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.cc__card-balance-num {
  color: var(--st-ink);
  font-family: var(--st-font-display);
  font-size: 1.32rem;
  font-weight: 600;
  letter-spacing: -0.04em;
}
.cc__card-topup {
  flex: none;
  height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--st-brand);
  color: var(--st-brand-ink);
  font-size: 0.7rem;
  font-weight: 600;
  line-height: 26px;
  text-decoration: none;
  transition: transform var(--st-t-fast) var(--st-ease), filter var(--st-t-fast) var(--st-ease);
}
.cc__card-topup:hover {
  filter: brightness(1.04);
}
.cc__card-topup:active {
  transform: scale(0.96);
}
.cc__card-links {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 4px 0;
  border-top: 1px solid var(--st-line);
}
.cc__card-link {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 35px;
  padding: 6px 9px;
  border-radius: 10px;
  color: var(--st-ink-2);
  font-size: 0.82rem;
  text-decoration: none;
  user-select: none;
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease);
}
.cc__card-link:hover {
  color: var(--st-ink);
  background: var(--st-bg-soft);
}
.cc__card-ico {
  display: grid;
  place-items: center;
  flex: none;
  width: 18px;
  height: 18px;
  color: var(--st-ink-3);
}
.cc__card-label {
  flex: 1;
}
.cc__card-chev {
  flex: none;
  color: var(--st-ink-3);
}
.cc__card-foot {
  padding-top: 4px;
  border-top: 1px solid var(--st-line);
}
.cc__card-logout {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 35px;
  padding: 6px 9px;
  border: 0;
  border-radius: 10px;
  background: none;
  color: var(--st-danger);
  font-family: inherit;
  font-size: 0.82rem;
  text-align: left;
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease);
}
.cc__card-logout:hover {
  color: var(--st-danger);
  background: var(--st-danger-soft);
}

.cc-pop-enter-active { transition: opacity 160ms cubic-bezier(0.16, 1, 0.3, 1), transform 200ms cubic-bezier(0.16, 1, 0.3, 1); }
.cc-pop-leave-active { transition: opacity 120ms ease, transform 120ms ease; }
.cc-pop-enter-from { opacity: 0; transform: translateY(-6px) scale(0.97); }
.cc-pop-leave-to { opacity: 0; transform: translateY(-4px) scale(0.98); }

/* ---- 内容 + 页面过渡 ---- */
.cc__main {
  flex: 1 0 auto;
  width: 100%;
  min-height: 0;
  padding-top: 4px;
  /* 功能页与页脚的统一间距：各页不再自己写 padding-bottom，
     这里一份变量统一收口，页面最后一节的底部内边距同时清零。 */
  padding-bottom: var(--st-page-bottom);
}
.cc__main:last-child { padding-bottom: 14px; }
/* 页面是插槽内容，属于父组件作用域，需用 :deep 穿透才能命中 */
.cc__main .cc__page > :deep(section:last-child) { padding-bottom: 0 !important; }
/* 控制台内容列放宽：与顶栏同一量级（略窄一点即可），不再被 1200px 的阅读宽度卡住。
   公开页/营销页仍用 --st-max 的窄栏，保持长文可读性。 */
.cc__main :deep(.st-shell) {
  max-width: min(var(--cc-content-max), 100%);
}
/* 方向语义与纵向侧栏一致：点下方项 → 新页自下而上进场、旧页向上退；
   点上方项 → 新页自上而下进场、旧页向下退 */


@media (max-width: 1180px) {
  .cc { gap: 16px; padding-inline: 14px; }
}
/* ---- 移动端菜单按钮：默认隐藏，<1024px 才出现 ---- */
.cc__burger {
  display: none;
  place-items: center;
  flex: none;
  width: 34px;
  height: 34px;
  margin-right: 0;
  padding: 0;
  border: 1px solid var(--st-line);
  border-radius: 10px;
  background: var(--st-bg-sink);
  color: var(--st-ink-2);
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease);
}
.cc__burger:hover { color: var(--st-ink); }
.cc__burger:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }

/* ---- 移动端抽屉：顶栏正下方弹出的侧栏替身，同胶囊语言 ---- */
.cc__drawer {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  z-index: 60;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 10px;
  border: 1px solid var(--st-line);
  border-radius: 18px;
  background: color-mix(in srgb, var(--st-bg) 92%, transparent);
  box-shadow: var(--st-shadow-3);
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
}
.cc__drawer-links {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 52dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.cc__drawer-group { display: flex; flex-direction: column; gap: 2px; }
.cc__drawer-item {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 42px;
  padding: 0 12px;
  border-radius: 12px;
  color: var(--st-ink-2);
  font-size: 0.88rem;
  text-decoration: none;
  user-select: none;
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease);
}
.cc__drawer-item:hover { color: var(--st-ink); background: var(--st-bg-soft); }
.cc__drawer-item--on,
.cc__drawer-item--on:hover {
  color: var(--st-brand-ink);
  background: var(--st-brand);
  font-weight: 600;
  box-shadow: 0 6px 18px -12px color-mix(in srgb, var(--st-brand) 80%, transparent);
}
.cc__drawer-ico { display: grid; place-items: center; flex: none; width: 22px; height: 22px; }
.cc__drawer-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cc__drawer-prefs {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 4px 4px;
  border-top: 1px solid var(--st-line);
}
.cc__drawer-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.cc__drawer-row-label { flex: none; color: var(--st-ink-3); font-size: 0.74rem; }
/* 控件给一个「够用就好」的定宽：既不像之前那样缩成一小截，也不铺满整行 */
.cc__drawer-theme {
  flex: 0 0 auto;
  width: 148px;
  min-width: 0;
}
.cc__drawer-theme :deep(.ttg-tabs__label) { display: none; }
.cc__drawer-theme :deep(.ttg-tabs__seg) { height: 30px; }
/* 抽屉进出场：自上而下展开 */
.cc-drawer-enter-active { transition: opacity 180ms cubic-bezier(0.16, 1, 0.3, 1), transform 220ms cubic-bezier(0.16, 1, 0.3, 1); }
.cc-drawer-leave-active { transition: opacity 140ms ease, transform 140ms ease; }
.cc-drawer-enter-from { opacity: 0; transform: translateY(-10px) scale(0.98); }
.cc-drawer-leave-to { opacity: 0; transform: translateY(-8px) scale(0.99); }

/* ---- 窄屏（<1024）：侧栏退场，入口改挂顶栏菜单按钮 + 抽屉 ---- */
@media (max-width: 1023px) {
  .cc { flex-direction: column; align-items: stretch; gap: 12px; padding: 12px 16px 0; }
  /* 侧栏整体隐藏：功能入口由抽屉接管 */
  .cc__rail { display: none; }
  /* 顶栏显示菜单按钮；功能区图标不展示，只留菜单按钮 + 标题 */
  .cc__burger { display: grid; }
  .cc__page-ico { display: none; }
  .cc__top { --cc-top-item-height: 38px; width: 100%; max-width: none; top: 12px; }
  .cc__top-inner { min-height: 48px; gap: 8px; }
  .cc__page-head { padding-inline: 10px; }
  .cc__burger { width: var(--cc-top-item-height); height: var(--cc-top-item-height); }
  /* 与 .cc 的 padding-top(12px) 对齐，别用 20px：多扣的 8px 会让页脚线离底边一段 */
  .cc__body { min-height: calc(100dvh - 12px); }
  .cc__main { padding-top: 0; }
  /* 用户入口窄屏只留头像圆钮，名字隐藏 */
  /* 与首页顶栏保持一致：胶囊 38px、头像 32px */
  .cc__user-trigger { padding: 2px; gap: 0; }
  .cc__avatar { width: 32px; height: 32px; }
  .cc__user-copy { display: none; }
  .cc__user-chev { display: none; }
  /* 用户卡片：窄屏宽度自适应（位置由 JS 智能定位：放不下就翻转/夹取） */
  .cc__user-card { width: min(280px, calc(100vw - 24px)); }
}

@media (max-width: 600px) {
  .cc__top-inner { gap: 6px; }
  .cc__top-right { gap: 5px; }
  .cc__balance-label, .cc__balance-frozen { display: none; }
  .cc__top-lang :deep(.ls__trigger) { justify-content: center; width: var(--cc-top-item-height); padding: 0; }
  .cc__top-lang :deep(.ls__cur), .cc__top-lang :deep(.ls__chev) { display: none; }
  .cc__balance-details { right: auto; left: 0; }
}

@media (max-width: 420px) {
  .cc__top-inner { flex-wrap: wrap; }
  .cc__top-right { flex-basis: 100%; justify-content: flex-end; }
}

@media (prefers-reduced-motion: reduce) {
  .cc__rail, .cc__rail-item, .cc__avatar, .cc__card-link, .cc__card-logout { transition: none; }
  .cc-pop-enter-active, .cc-pop-leave-active, .cc-drawer-enter-active, .cc-drawer-leave-active { transition: none; }
}
</style>
