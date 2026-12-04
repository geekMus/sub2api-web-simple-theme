<template>
  <div
    class="st-root st-root--user-palette st-grain cc"
    :class="{ 'cc--rail-collapsed': railCollapsed, 'cc--hscroll': hscroll }"
  >
    <div class="cc__rail-column">
      <aside class="cc__rail" :class="{ 'cc__rail--collapsed': railCollapsed }">
        <div class="cc__rail-head">
          <BrandMark to="/dashboard" class="cc__brand" :aria-label="railCollapsed ? brandName : undefined" />
          <span v-if="railVersion" class="cc__rail-version st-num" :title="railVersion" :aria-hidden="railCollapsed">{{ railVersion }}</span>
        </div>

        <nav id="cc-rail-nav" ref="railNavEl" class="cc__rail-nav" :aria-label="c('console.navigation')">
          <span ref="railSliderEl" class="cc__rail-slider" :style="railSliderStyle" aria-hidden="true"></span>
          <div v-for="group in railGroups" :key="group.key" class="cc__rail-group" role="group" :aria-label="group.label">
            <span class="cc__nav-caption" aria-hidden="true">{{ group.label }}</span>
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
                <span v-if="item.iconSvg" class="cc__custom-ico" v-html="item.iconSvg"></span>
                <svg v-else viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65">
                  <path v-for="(d, i) in iconFor(item.to)" :key="i" :d="d" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
              <span class="cc__rail-label">{{ item.label }}</span>
            </router-link>
          </div>
        </nav>

        <div class="cc__rail-prefs">
          <div class="cc__rail-theme">
            <div class="cc__rail-theme-tabs" :inert="railCollapsed" :aria-hidden="railCollapsed">
              <ThemeToggle variant="tabs" />
            </div>
            <div class="cc__rail-theme-icon" :inert="!railCollapsed" :aria-hidden="!railCollapsed">
              <ThemeToggle variant="icon" />
            </div>
          </div>
          <button
            type="button"
            class="cc__rail-toggle"
            aria-controls="cc-rail-nav"
            :aria-expanded="!railCollapsed"
            :aria-label="railToggleLabel"
            :title="railToggleLabel"
            @click="railCollapsed = !railCollapsed"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
              <path d="M9 5v14" />
              <path class="cc__rail-toggle-chevron" d="m16 9-3 3 3 3" />
            </svg>
          </button>
        </div>
      </aside>
    </div>

    <div class="cc__body">
      <header ref="topRef" class="cc__top" :class="{ 'cc__top--scrolled': hasScrolled }">
        <div ref="topContentRef" class="cc__top-content">
          <div class="cc__top-inner">
            <div class="cc__page-head">
              <button
                ref="burgerRef"
                class="cc__burger"
                type="button"
                :aria-label="c('nav.menu')"
                :aria-expanded="drawerOpen"
                aria-controls="cc-drawer"
                @click="drawerOpen = !drawerOpen"
              >
                <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6">
                  <path v-if="!drawerOpen" d="M3.5 6h13M3.5 10h13M3.5 14h13" stroke-linecap="round" />
                  <path v-else d="M5.5 5.5l9 9M14.5 5.5l-9 9" stroke-linecap="round" />
                </svg>
              </button>
              <span class="cc__page-ico" aria-hidden="true">
                <span v-if="activeItem?.iconSvg" class="cc__custom-ico cc__custom-ico--heading" v-html="activeItem.iconSvg"></span>
                <svg v-else viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65">
                  <path v-for="(d, i) in pageIcon" :key="i" :d="d" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
              <h1 class="cc__page-title" :title="pageTitle">{{ pageTitle }}</h1>
            </div>

            <div class="cc__top-right">
              <ConsoleBalance v-if="user && isDesktop" :available="user.balance" :frozen="user.frozen_balance" />
              <LocaleSwitcher v-if="isDesktop" class="cc__top-lang" />
              <AnnouncementPopover class="cc__top-announcement" />

              <div ref="userRef" class="cc__user">
                <button
                  ref="avatarRef"
                  class="cc__user-trigger"
                  :class="{ 'cc__user-trigger--open': menuOpen }"
                  type="button"
                  :aria-label="c('nav.account')"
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
                    :palette="palette"
                    :palette-name="paletteName"
                    @select-palette="palette = $event"
                    @click.stop
                    @navigate="menuOpen = false"
                    @logout="signOut"
                  />
                </transition>
              </div>
            </div>
          </div>
          <transition name="cc-drawer">
            <div v-if="drawerOpen" id="cc-drawer" ref="drawerRef" class="cc__drawer" @click.stop>
              <nav class="cc__drawer-links" :aria-label="c('console.navigation')">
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
                      <span v-if="item.iconSvg" class="cc__custom-ico" v-html="item.iconSvg"></span>
                      <svg v-else viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65">
                        <path v-for="(d, i) in iconFor(item.to)" :key="i" :d="d" stroke-linecap="round" stroke-linejoin="round" />
                      </svg>
                    </span>
                    <span class="cc__drawer-label">{{ item.label }}</span>
                  </router-link>
                </div>
              </nav>
              <div class="cc__drawer-prefs">
                <div class="cc__drawer-row">
                  <span class="cc__drawer-row-label">{{ c('console.theme') }}</span>
                  <ThemeToggle variant="tabs" class="cc__drawer-theme" />
                </div>
                <div class="cc__drawer-row">
                  <span class="cc__drawer-row-label">{{ c('console.language') }}</span>
                  <LocaleSwitcher block class="cc__drawer-lang" />
                </div>
              </div>
            </div>
          </transition>
        </div>
      </header>

      <main class="cc__main">
        <div :key="route.path" class="cc__page">
          <slot />
        </div>
      </main>

    </div>
    <UserContextMenu />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useLocalStorage } from '@vueuse/core'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { useBatchImageAccess } from '@/composables/useBatchImageAccess'
import { mcpAPI } from '@/api/mcp'
import BrandMark from './BrandMark.vue'
import { iconForNav } from './navIcons'
import UserAccountCard from './UserAccountCard.vue'
import { useUserPalette } from './userPalette'
import ThemeToggle from './ThemeToggle.vue'
import AnnouncementPopover from './AnnouncementPopover.vue'
import ConsoleBalance from './ConsoleBalance.vue'
import LocaleSwitcher from '@/theme/components/common/LocaleSwitcher.vue'
import { useAppStore, useAuthStore } from '@/stores'
import { sanitizeUrl } from '@/utils/url'
import { useConsoleCapabilities } from '@/theme/composables/useConsoleCapabilities'
import { sanitizeSvg } from '@/utils/sanitize'
import { provideUserShell } from '@/composables/useUserShell'
import UserContextMenu from './UserContextMenu.vue'
import { useContextMenu } from '@/theme/composables/useUserContextMenu'
import type { UserContextMenuItem } from '@/theme/composables/useUserContextMenu'
import { useClipboard } from '@/composables/useClipboard'
import { parseContactInfo } from '@/theme/utils/contactChannels'

// 告诉页面里的 UserShell：外壳已经在 App 层，别再渲染一遍导航
provide('consoleShellActive', true)
// 同时声明本子树属于用户端外壳（共享组件判断外观用，见 composables/useUserShell）
provideUserShell()

const { c } = useSimpleCopy()
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const appStore = useAppStore()
const caps = useConsoleCapabilities()
const { openMenu: openContextMenu, closeMenu: closeContextMenu } = useContextMenu()
const { copyToClipboard } = useClipboard()
const lc = (zh: string, en: string) => (String(locale.value ?? '').toLowerCase().startsWith('zh') ? zh : en)
const brandName = computed(() => appStore.siteName || 'Sub2API')
const railVersion = computed(() => {
  const version = appStore.siteVersion.trim()
  return /^\d/.test(version) ? 'v' + version : version
})

const user = computed(() => authStore.user)
const displayName = computed(() => user.value?.username || user.value?.email?.split('@')[0] || '')
const initial = computed(() => String(user.value?.username || user.value?.email || '?').trim().charAt(0).toUpperCase())
const avatarUrl = computed(() => sanitizeUrl(user.value?.avatar_url || '', { allowRelative: true, allowDataUrl: true }))

const iconFor = iconForNav
function isActive(to: string) {
  return route.path === to || route.path.startsWith(to + '/')
}

// 桌面折叠状态与移动端抽屉状态独立，跨断点时保留桌面偏好。
const railCollapsed = useLocalStorage('st-console-rail-collapsed', false)
const railToggleLabel = computed(() => c(railCollapsed.value ? 'console.expand' : 'console.collapse'))

const mcpEnabled = computed(() => appStore.cachedPublicSettings?.mcp_enabled === true)
const canUseMcp = ref(false)
const { canUseBatchImage, refreshBatchImageAccess } = useBatchImageAccess()
const userId = computed(() => authStore.isAuthenticated ? user.value?.id : undefined)

watch([userId, mcpEnabled], async ([id, enabled], _, onCleanup) => {
  canUseMcp.value = false
  if (id === undefined || !enabled) return
  let current = true
  onCleanup(() => { current = false })
  try {
    const config = await mcpAPI.getConnectionConfig()
    if (current) canUseMcp.value = Boolean(sanitizeUrl(config?.resource ?? ''))
  } catch {
    // 连接配置不可用时，入口保持隐藏。
  }
}, { immediate: true })

watch(userId, () => { void refreshBatchImageAccess(true) }, { immediate: true })
watch(() => route.name, (name, previous) => {
  if (previous === 'Keys' && name !== 'Keys') void refreshBatchImageAccess(true)
})

interface ConsoleNavItem {
  to: string
  label: string
  iconSvg?: string
}

interface ConsoleNavGroup {
  key: string
  label: string
  items: ConsoleNavItem[]
}

const customPageLinks = computed<ConsoleNavItem[]>(() =>
  (appStore.cachedPublicSettings?.custom_menu_items ?? [])
    .filter(item => item.visibility === 'user')
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(item => ({
      to: router.resolve({ name: 'CustomPage', params: { id: item.id } }).path,
      label: item.label,
      iconSvg: sanitizeSvg(item.icon_svg),
    })),
)

// 桌面侧栏和移动抽屉共用菜单：功能开关关掉时整组/整条入口消失。
const railGroups = computed<ConsoleNavGroup[]>(() => {
  const billing = caps.billing.value
  const groups: ConsoleNavGroup[] = [
    {
      key: 'workspace',
      label: c('console.groups.workspace'),
      items: [
        { to: '/dashboard', label: c('nav.overview') },
        { to: '/keys', label: c('nav.passes') },
        ...(canUseMcp.value ? [{ to: '/settings/mcp', label: 'MCP' }] : []),
        ...(canUseBatchImage.value ? [{ to: '/batch-image', label: t('batchImageGuide.title') }] : []),
        // 使用记录是「查明细」的入口，放到工作台分组最后
        { to: '/usage', label: c('nav.usageRecords') },
      ],
    },
    {
      key: 'models',
      label: c('console.groups.models'),
      items: [
        ...(caps.modelPlaza.value ? [{ to: '/model-plaza', label: t('modelPlaza.title') }] : []),
        ...(caps.availableChannels.value ? [{ to: '/available-channels', label: c('nav.channels') }] : []),
        ...(caps.channelMonitor.value ? [{ to: '/monitor', label: t('nav.channelStatus') }] : []),
      ],
    },
    {
      key: 'account',
      label: c('console.groups.account'),
      items: [
        { to: '/profile', label: c('nav.profile') },
        ...(billing.showBillingCenter ? [{ to: '/topup', label: c('nav.recharge') }] : []),
        ...(billing.showOrders ? [{ to: '/orders', label: t('nav.myOrders') }] : []),
        { to: '/redeem', label: c('account.redeem') },
        ...(caps.affiliate.value ? [{ to: '/affiliate', label: c('account.affiliate') }] : []),
      ],
    },
    // 管理员才出现的入口：管理端页面自带 AppLayout，点击即离开用户端外壳。
    ...(authStore.isAdmin
      ? [{
          key: 'admin',
          label: c('console.groups.admin'),
          items: [{ to: '/admin/dashboard', label: c('account.admin') }],
        }]
      : []),
    ...(customPageLinks.value.length ? [{
      key: 'other',
      label: t('dashboard.consoleResources'),
      items: customPageLinks.value,
    }] : []),
  ]
  return groups.filter(group => group.items.length > 0)
})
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
let railSliderAnimation: Animation | null = null
let railLayoutFrame = 0
let railLayoutAnimating = false
function setRailItemRef(to: string, el: unknown) {
  const dom = el instanceof HTMLElement ? el : ((el as { $el?: unknown } | null)?.$el instanceof HTMLElement ? (el as { $el: HTMLElement }).$el : null)
  if (dom) railItemEls.set(to, dom)
  else railItemEls.delete(to)
}
const railSliderTarget = computed(() => pendingTo.value ?? activeItem.value?.to ?? null)
const railSliderStyle = computed(() => ({
  top: `${railSlider.value.y}px`,
  height: `${railSlider.value.h}px`,
  opacity: railSlider.value.ready ? 1 : 0,
}))
async function syncRailSlider() {
  await nextTick()
  const nav = railNavEl.value
  const el = railSliderTarget.value ? railItemEls.get(railSliderTarget.value) : undefined
  // 侧栏隐藏（窄屏）时跳过，避免把胶囊定位到 0,0
  if (!nav || nav.offsetWidth === 0) return
  if (!el) {
    railSliderAnimation?.cancel()
    railSliderAnimation = null
    railSlider.value = { y: 0, h: 0, ready: false }
    return
  }
  // 点击缩放只改变视觉尺寸，定位使用稳定的布局尺寸。
  const to = { y: el.offsetTop, h: el.offsetHeight }
  if (railSlider.value.ready && railSlider.value.y === to.y && railSlider.value.h === to.h) return
  const slider = railSliderEl.value
  const fromY = railSlider.value.ready && slider && !railLayoutAnimating
    ? slider.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop
    : null
  railSliderAnimation?.cancel()
  railSliderAnimation = null
  railSlider.value = { y: to.y, h: to.h, ready: true }
  if (fromY !== null && slider && Math.abs(fromY - to.y) > 0.5) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    railSliderAnimation = slider.animate(
      [{ transform: `translateY(${fromY - to.y}px)` }, { transform: 'translateY(0)' }],
      { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    )
  }
}
watch([railSliderTarget, railCollapsed, isDesktop, () => railLinks.value.length], syncRailSlider, { immediate: true })

// 标题和间距一起收起时，滑块逐帧贴合真实菜单位置。
watch(railCollapsed, () => {
  cancelAnimationFrame(railLayoutFrame)
  const nav = railNavEl.value
  if (!nav || !isDesktop.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    railLayoutAnimating = false
    return
  }
  railLayoutAnimating = true
  const duration = parseFloat(getComputedStyle(nav).getPropertyValue('--cc-rail-duration'))
  const end = performance.now() + duration + 34
  const followLayout = () => {
    void syncRailSlider()
    if (performance.now() < end) railLayoutFrame = requestAnimationFrame(followLayout)
    else {
      railLayoutAnimating = false
      railLayoutFrame = 0
    }
  }
  railLayoutFrame = requestAnimationFrame(followLayout)
}, { flush: 'sync' })

/* ---- 头像卡片 ---- */
const menuOpen = ref(false)
const palette = useUserPalette()
const paletteName = computed(() => c('console.palette.' + palette.value))
const menuRef = ref<InstanceType<typeof UserAccountCard> | null>(null)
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
    menuRef.value?.containsPaletteTarget(target) ||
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
  if (isInside(drawerRef.value) || isInside(burgerRef.value)) return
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
  closeContextMenu()
})

/* ---- 自定义右键：控制台内统一使用定制菜单；剪切/复制/粘贴由菜单自己处理 ---- */
/** 空白处右键：通用操作（刷新/回到顶部/复制链接/主题/文档/客服） */
function openBlankContextMenu(event: MouseEvent) {
  const contact = parseContactInfo(appStore.cachedPublicSettings?.contact_info).channels[0]
  const docUrl = sanitizeUrl(appStore.docUrl, { allowRelative: true })
  const items: UserContextMenuItem[] = [
    { key: 'reload', label: lc('刷新页面', 'Refresh page'), icon: 'refresh' },
    { key: 'top', label: lc('回到顶部', 'Back to top'), icon: 'arrowUp', disabled: window.scrollY <= 0 },
    { key: 'copy-link', label: lc('复制页面链接', 'Copy page link'), icon: 'link', separated: true },
    ...(docUrl
      ? [{ key: 'docs', label: lc('打开使用文档', 'Open documentation'), icon: 'book', separated: true }]
      : []),
    ...(contact?.id
      ? [{ key: 'copy-contact', label: lc('复制客服 QQ 号', 'Copy support QQ'), icon: 'copy' }]
      : []),
    ...(contact?.url
      ? [{ key: 'join-contact', label: lc('加入客服群', 'Join support group'), icon: 'externalLink' }]
      : []),
  ]
  openContextMenu(event, items, (key) => {
    switch (key) {
      case 'reload':
        window.location.reload()
        break
      case 'top':
        window.scrollTo({ top: 0, behavior: 'smooth' })
        break
      case 'copy-link':
        void copyToClipboard(window.location.href, lc('已复制页面链接', 'Page link copied'))
        break
      case 'docs':
        if (docUrl) window.open(docUrl, '_blank', 'noopener,noreferrer')
        break
      case 'copy-contact':
        if (contact?.id) void copyToClipboard(contact.id, lc('已复制客服 QQ 号', 'Support QQ copied'))
        break
      case 'join-contact':
        if (contact?.url) window.open(contact.url, '_blank', 'noopener,noreferrer')
        break
    }
  })
}

const EDITABLE_TARGET_SELECTOR = 'input, textarea, [contenteditable="true"], [contenteditable=""]'

/**
 * 可编辑目标（input / textarea / contenteditable）的兜底：
 * 在**捕获阶段**就拦住原生菜单并直接弹定制菜单。
 * 这样即使某个组件在冒泡阶段 stopPropagation（或 input 自身有特殊行为），
 * 也不会回退成浏览器原生菜单。冒泡阶段看到 defaultPrevented 会跳过，不会重复弹。
 */
function suppressEditableNativeContextMenu(e: MouseEvent) {
  const target = e.target as HTMLElement | null
  if (!target?.closest(EDITABLE_TARGET_SELECTOR)) return
  e.preventDefault()
  openBlankContextMenu(e)
}

function suppressNativeContextMenu(e: MouseEvent) {
  const target = e.target as HTMLElement | null
  if (!target) return
  // 行/卡片自己处理过（preventDefault）时不再弹空白菜单；
  // 可编辑目标已由捕获阶段兜底处理，这里同样跳过。
  if (e.defaultPrevented) return
  e.preventDefault()
  openBlankContextMenu(e)
}

const hasScrolled = shallowRef(false)
/** 整页是否出现横向滚动（极窄屏仍撑宽时用） */
const hscroll = ref(false)

/**
 * 极窄屏下如果仍出现整页横向滚动（内容本身撑宽），固定顶栏/侧栏原本钉在视口上，
 * 会和横向滚动的内容错位；这里按横滚距离反向平移，让导航始终跟着内容走。
 */
function syncHorizontalOverflow() {
  const doc = document.documentElement
  hscroll.value = doc.scrollWidth > doc.clientWidth + 1
  doc.style.setProperty('--cc-doc-scroll-x', window.scrollX + 'px')
}

function syncTopScroll() {
  hasScrolled.value = window.scrollY > 0
  syncHorizontalOverflow()
}

const topRef = ref<HTMLElement | null>(null)
const topContentRef = ref<HTMLElement | null>(null)
let toastAlignObserver: ResizeObserver | null = null

/**
 * 全局 Toast 被 Teleport 到 body，默认贴视口右缘；
 * 使用顶栏右边线对齐 Toast，并留出滚动定位和键盘聚焦的顶部安全区。
 */
function syncTopGeometry() {
  const frame = topRef.value
  const content = topContentRef.value
  if (!frame || !content) return
  const gap = Math.max(8, Math.round(window.innerWidth - content.getBoundingClientRect().right))
  document.documentElement.style.setProperty('--cc-top-right', gap + 'px')
  document.documentElement.style.setProperty('--cc-top-safe', Math.ceil(frame.getBoundingClientRect().bottom) + 'px')
}

onMounted(() => {
  syncRailSlider()
  syncTopGeometry()
  syncTopScroll()
  window.addEventListener('scroll', syncTopScroll, { passive: true })
  window.addEventListener('pageshow', syncTopScroll)
  if (typeof ResizeObserver !== 'undefined' && topRef.value) {
    toastAlignObserver = new ResizeObserver(syncTopGeometry)
    toastAlignObserver.observe(topRef.value)
  }
  window.addEventListener('resize', syncTopGeometry)
  window.addEventListener('resize', syncHorizontalOverflow)
  document.addEventListener('contextmenu', suppressEditableNativeContextMenu, true)
  document.addEventListener('contextmenu', suppressNativeContextMenu)
  if (typeof window.matchMedia === 'function') {
    railMq = window.matchMedia('(min-width: 1024px)')
    syncRailDesktop()
    if (typeof railMq.addEventListener === 'function') railMq.addEventListener('change', syncRailDesktop)
    else railMq.addListener?.(syncRailDesktop)
  }
  document.addEventListener('click', closeMenuOnOutside, true)
  document.addEventListener('click', closeDrawerOnOutside, true)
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
  cancelAnimationFrame(railLayoutFrame)
  railLayoutAnimating = false
  railSliderAnimation?.cancel()
  railSliderAnimation = null
  toastAlignObserver?.disconnect()
  toastAlignObserver = null
  window.removeEventListener('resize', syncTopGeometry)
  window.removeEventListener('resize', syncHorizontalOverflow)
  window.removeEventListener('scroll', syncTopScroll)
  window.removeEventListener('pageshow', syncTopScroll)
  document.documentElement.style.removeProperty('--cc-top-right')
  document.documentElement.style.removeProperty('--cc-top-safe')
  document.documentElement.style.removeProperty('--cc-doc-scroll-x')
  document.removeEventListener('contextmenu', suppressEditableNativeContextMenu, true)
  document.removeEventListener('contextmenu', suppressNativeContextMenu)
  removePendingGuards.forEach((remove) => remove())
  if (typeof railMq?.removeEventListener === 'function') railMq.removeEventListener('change', syncRailDesktop)
  else railMq?.removeListener?.(syncRailDesktop)
  railMq = null
  document.removeEventListener('click', closeMenuOnOutside, true)
  document.removeEventListener('click', closeDrawerOnOutside, true)
  document.removeEventListener('keydown', closeMenuOnEsc)
  window.removeEventListener('resize', syncRailSlider)
  window.removeEventListener('resize', positionUserCard)
})
</script>

<style scoped>
.cc {
  --cc-rail-inset: clamp(14px, 1.53vw, 22px);
  --cc-content-gutter: clamp(26px, 2.5vw, 36px);
  --cc-top-inset: 14px;
  --cc-top-block-height: 46px;
  --cc-rail-width: 236px;
  --cc-rail-duration: 360ms;
  --cc-rail-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --cc-content-start: calc(var(--cc-rail-inset) + var(--cc-rail-width) + var(--cc-content-gutter));
  flex-direction: row;
  align-items: flex-start;
  gap: var(--cc-content-gutter);
  padding-block: var(--cc-top-inset) 0;
  padding-inline: var(--cc-rail-inset) var(--cc-content-gutter);
  /* 控制台优先保证 320px 起可读，但视口本身更窄时跟随视口收缩，
     不再强制撑出横向滚动条；万一仍有横向滚动，固定导航跟随内容偏移（见 html.cc-hscroll）。 */
  min-width: 0;
}

/* 保留侧栏列宽，侧栏本身与文档滚动独立。 */
.cc__rail-column {
  flex: none;
  width: var(--cc-rail-width);
  transition: width var(--cc-rail-duration) var(--cc-rail-ease);
}
.cc--rail-collapsed { --cc-rail-width: 72px; }
.cc__rail {
  position: fixed;
  inset-block: var(--cc-top-inset);
  inset-inline-start: var(--cc-rail-inset);
  z-index: 45;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: var(--cc-rail-width);
  padding: 12px;
  border: 1px solid var(--st-line);
  border-radius: 28px;
  background: color-mix(in srgb, var(--st-bg) 82%, transparent);
  box-shadow: var(--st-shadow-2);
  backdrop-filter: blur(22px) saturate(160%);
  user-select: none;
  transition: width var(--cc-rail-duration) var(--cc-rail-ease),
    padding-inline var(--cc-rail-duration) var(--cc-rail-ease);
}
.cc__rail--collapsed { padding-inline: 9px; }
.cc__rail-head {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 6px;
  height: 43px;
  padding: 2px 8px 10px;
  /* 头部与功能区的分界：极淡内缩分隔线，比偏好区的分隔线更弱 */
  border-bottom: 1px solid color-mix(in srgb, var(--st-line) 55%, transparent);
  margin-bottom: 2px;
  transition: padding-inline var(--cc-rail-duration) var(--cc-rail-ease),
    gap var(--cc-rail-duration) var(--cc-rail-ease);
}
.cc__brand {
  flex: 1 1 auto;
  min-width: 0;
  padding-inline-start: 0;
  transition: gap var(--cc-rail-duration) var(--cc-rail-ease),
    padding-inline-start var(--cc-rail-duration) var(--cc-rail-ease);
}
.cc__brand :deep(.bm__mark) { flex: none; }
.cc__brand :deep(.bm__name) {
  min-width: 0;
  max-width: 160px;
  opacity: 1;
  transition: max-width var(--cc-rail-duration) var(--cc-rail-ease), opacity 160ms ease;
}
.cc__rail--collapsed .cc__rail-head { padding-inline: 0; gap: 0; }
.cc__rail--collapsed .cc__brand { gap: 0; padding-inline-start: calc(50% - 15px); }
.cc__rail--collapsed .cc__brand :deep(.bm__name) { max-width: 0; opacity: 0; }
.cc__rail-version {
  flex: none;
  max-width: 5rem;
  overflow: hidden;
  padding: 2px 6px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-xs);
  background: var(--st-bg-sink);
  color: var(--st-ink-2);
  font-size: 0.68rem;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: max-width var(--cc-rail-duration) var(--cc-rail-ease),
    padding-inline var(--cc-rail-duration) var(--cc-rail-ease),
    border-width var(--cc-rail-duration) var(--cc-rail-ease), opacity 160ms ease;
}
.cc__rail--collapsed .cc__rail-version { max-width: 0; padding-inline: 0; border-width: 0; opacity: 0; }
.cc__rail-prefs {
  position: relative;
  flex: none;
  height: 47px;
  border-top: 1px solid var(--st-line);
  transition: height var(--cc-rail-duration) var(--cc-rail-ease);
}
.cc__rail--collapsed .cc__rail-prefs { height: 87px; }
.cc__rail-theme {
  position: absolute;
  top: 8px;
  left: 0;
  width: calc(100% - 44px);
  height: 38px;
  transition: left var(--cc-rail-duration) var(--cc-rail-ease),
    width var(--cc-rail-duration) var(--cc-rail-ease), height var(--cc-rail-duration) var(--cc-rail-ease);
}
.cc__rail-theme-tabs, .cc__rail-theme-icon {
  position: absolute;
  inset: 0;
  transition: opacity 160ms ease, transform 240ms var(--cc-rail-ease);
}
.cc__rail-theme-tabs { overflow: hidden; border-radius: var(--st-r-sm); opacity: 1; transform: none; }
.cc__rail-theme-icon { display: grid; place-items: center; opacity: 0; pointer-events: none; transform: translateY(6px) scale(0.9); }
.cc__rail--collapsed .cc__rail-theme-tabs { opacity: 0; pointer-events: none; transform: translateY(-6px) scale(0.9); }
.cc__rail--collapsed .cc__rail-theme-icon { opacity: 1; pointer-events: auto; transform: none; }
.cc__rail-theme :deep(.ttg-tabs) {
  gap: 2px;
  padding: 3px;
  border-radius: var(--st-r-sm);
  background: var(--st-bg-sink);
}
.cc__rail-theme :deep(.ttg-tabs__seg) {
  height: 30px;
  padding: 0 4px;
  border-radius: 8px;
}
.cc__rail-theme :deep(.ttg-tabs__label) { display: none; }
.cc__rail-theme :deep(.ttg-tabs__ico) { width: 16px; height: 16px; }
.cc__rail-theme :deep(.ttg-tabs__seg--on) {
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
  box-shadow: none;
}
.cc__rail-toggle {
  position: absolute;
  right: 0;
  bottom: 0;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-sm);
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
  cursor: pointer;
  transition: right var(--cc-rail-duration) var(--cc-rail-ease),
    color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease);
}
.cc__rail-toggle-chevron { transform-box: fill-box; transform-origin: center; transition: transform var(--cc-rail-duration) var(--cc-rail-ease); }
.cc__rail--collapsed .cc__rail-toggle-chevron { transform: rotate(180deg); }
.cc__rail--collapsed .cc__rail-toggle { right: calc(50% - 18px); }
.cc__rail-toggle:hover { background: var(--st-brand-soft); color: var(--st-brand-text); }
.cc__rail-toggle:focus-visible,
.cc__rail-item:focus-visible,
.cc__drawer-item:focus-visible { outline: 2px solid var(--st-brand-text); outline-offset: -2px; }
.cc__rail--collapsed .cc__rail-theme { left: calc(50% - 18px); width: 36px; height: 36px; }
.cc__rail-theme-icon :deep(.ttg) {
  width: 36px;
  height: 36px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-sm);
  background: var(--st-bg-soft);
}
.cc__rail-theme-icon :deep(.ttg:hover) { background: var(--st-brand-soft); }


/* ---- 侧栏功能列表：用浏览器原生滚动条，跟随全局样式（无箭头） ---- */
.cc__rail-nav {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 14px;
  min-height: 0;
  padding: 2px;
  margin-inline-end: calc(-1 * var(--st-scrollbar-size));
  overflow: hidden auto;
  scrollbar-gutter: stable;
  overscroll-behavior: contain;
  transition: gap var(--cc-rail-duration) var(--cc-rail-ease);
}
.cc__rail-group,
.cc__drawer-group {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 3px;
}
.cc__rail-group { gap: 5px; }
.cc__rail-group + .cc__rail-group {
  padding-top: 0;
  border-top: 0 solid var(--st-line);
  transition: padding-top var(--cc-rail-duration) var(--cc-rail-ease),
    border-top-width var(--cc-rail-duration) var(--cc-rail-ease);
}
.cc__nav-caption {
  padding: 4px 12px 2px;
  color: var(--st-ink-2);
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
}
.cc__rail--collapsed .cc__rail-group + .cc__rail-group {
  padding-top: 8px;
  border-top: 1px solid var(--st-line);
}
.cc__rail--collapsed .cc__rail-nav { gap: 8px; }
.cc__rail-nav .cc__nav-caption {
  flex: none;
  height: calc(1.35em + 6px);
  opacity: 1;
  transition: height var(--cc-rail-duration) var(--cc-rail-ease),
    padding-block var(--cc-rail-duration) var(--cc-rail-ease),
    margin-bottom var(--cc-rail-duration) var(--cc-rail-ease), opacity 160ms ease;
}
.cc__rail--collapsed .cc__nav-caption { height: 0; padding-block: 0; margin-bottom: -5px; opacity: 0; }
.cc__rail--collapsed .cc__rail-label { max-width: 0; opacity: 0; transform: translateX(-4px); }
.cc__rail--collapsed .cc__rail-item { gap: 0; padding-inline: calc((100% - 22px) / 2); }
.cc__rail-item {
  display: flex;
  position: relative;
  z-index: 1;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  padding: 0 12px;
  border-radius: var(--st-r-sm);
  color: var(--st-ink-2);
  font-size: 0.93rem;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  /* 只过渡文字颜色；背景色不过渡——激活切换瞬时完成，旧项不会渐隐闪烁 */
  transition: color var(--st-t-fast) var(--st-ease), transform var(--st-t-fast) var(--st-ease),
    padding-inline var(--cc-rail-duration) var(--cc-rail-ease), gap var(--cc-rail-duration) var(--cc-rail-ease);
}
.cc__rail-item:hover {
  color: var(--st-ink);
  background: var(--st-bg-soft);
}
.cc__rail-item:active {
  transform: scale(0.985);
}
/* 滑块绘制底色和标记，链接负责文字、焦点和点击。 */
.cc__rail-item--on,
.cc__rail-item--on:hover {
  color: var(--st-brand-text);
  background: transparent;
  font-weight: 600;
}
.cc__rail-slider {
  position: absolute;
  left: 2px;
  right: 2px;
  z-index: 0;
  border-radius: var(--st-r-sm);
  background: var(--st-brand-soft);
  pointer-events: none;
  transition: opacity 200ms var(--st-ease);
  will-change: transform, height;
}
.cc__rail-slider::before {
  content: '';
  position: absolute;
  inset-block: 11px;
  inset-inline-start: 3px;
  width: 2px;
  border-radius: 999px;
  background: var(--st-brand-text);
}
.cc__rail-ico {
  display: grid;
  place-items: center;
  flex: none;
  width: 22px;
  height: 22px;
}
.cc__rail-label {
  min-width: 0;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  opacity: 1;
  transform: translateX(0);
  transition: max-width var(--cc-rail-duration) var(--cc-rail-ease), opacity 160ms ease,
    transform 240ms var(--cc-rail-ease);
}

/* ---- 右侧内容列 ---- */
/* 保留滚动条宽度，短页和长页切换时内容边线保持一致。 */
:global(html:has(.st-root.cc)) {
  scrollbar-gutter: stable;
  scroll-padding-block-start: var(--cc-top-safe, 0px);
}

/* 极窄屏整页横向滚动时：固定导航跟随横滚反向平移，避免和内容错位 */
.cc--hscroll .cc__top,
.cc--hscroll .cc__rail {
  transform: translateX(calc(-1 * var(--cc-doc-scroll-x, 0px)));
}

.cc__body {
  --cc-content-max: 2200px;
  --cc-content-width: min(100%, var(--cc-content-max));
  --cc-top-outset: clamp(0px, calc(4vw - 48px), 8px);
  --st-console-gap: 16px;
  /* 页面内容顶部相对视口的偏移（外壳内边距 + 顶栏内容块 + 内容间距）：
     页面里的吸顶元素用它避开固定顶栏；<1024 时上面两个变量会变小。 */
  --cc-desktop-top: calc(var(--cc-top-inset) + var(--cc-top-block-height) + var(--st-console-gap));
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: calc(100dvh - var(--cc-top-inset));
}

/* 外层负责固定与背景，内层负责对齐控件和定位抽屉。 */
.cc__top {
  --cc-top-frame-padding: 8px;
  position: fixed;
  inset-block-start: 0;
  inset-inline: calc(var(--cc-content-start) - var(--cc-top-outset) - var(--cc-top-frame-padding))
    calc(var(--cc-content-gutter) - var(--cc-top-outset) - var(--cc-top-frame-padding));
  z-index: 40;
  max-width: calc(var(--cc-content-max) + 2 * (var(--cc-top-outset) + var(--cc-top-frame-padding)));
  margin-inline: auto;
  padding-block: var(--cc-top-inset) var(--cc-top-frame-padding);
  padding-inline: var(--cc-top-frame-padding);
  pointer-events: none;
  transition: inset-inline-start var(--cc-rail-duration) var(--cc-rail-ease);
}
.cc__top-content {
  position: relative;
  pointer-events: auto;
}
/* 底板常驻，滚动状态只改变透明度，避免重新创建背景与毛玻璃图层。 */
.cc__top::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border: 1px solid color-mix(in srgb, var(--st-line-2) 70%, transparent);
  border-block-start: 0;
  border-radius: 0 0 var(--st-r-lg) var(--st-r-lg);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-2);
  pointer-events: none;
  opacity: 0;
  transition: opacity var(--st-t-fast) var(--st-ease);
}
.cc__top--scrolled::before {
  opacity: 1;
  transition-duration: var(--st-t);
}
@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .cc__top::before {
    background: color-mix(in srgb, var(--st-bg) 77%, transparent);
    backdrop-filter: blur(20px) saturate(155%);
    -webkit-backdrop-filter: blur(20px) saturate(155%);
  }
}
.cc__main {
  width: var(--cc-content-width);
  margin-inline: auto;
}
.cc__top-inner,
.cc__top-right {
  display: flex;
  align-items: center;
  gap: 8px;
}
.cc__top-right { flex: none; }
.cc__custom-ico { display: grid; place-items: center; width: 18px; height: 18px; }
.cc__custom-ico--heading { width: 16px; height: 16px; }
.cc__custom-ico :deep(svg) { width: 100%; height: 100%; }
.cc__page-head,
.cc__user-trigger {
  display: flex;
  align-items: center;
}
.cc__page-head,
.cc__user-trigger,
.cc__top-lang :deep(.ls__trigger),
.cc__top-announcement :deep(.ann__btn) {
  height: var(--cc-top-block-height);
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-1);
}
.cc__page-head {
  flex: 1 1 auto;
  gap: 10px;
  min-width: 0;
  padding: 0 14px 0 8px;
}
.cc__top-lang :deep(.ls__trigger) { padding-inline: 11px; }
.cc__top-announcement :deep(.ann__btn) { width: var(--cc-top-block-height); }
.cc__top-lang :deep(.ls__trigger:hover),
.cc__top-lang.ls--open :deep(.ls__trigger),
.cc__top-announcement :deep(.ann__btn:hover),
.cc__top-announcement :deep(.ann__btn--active) {
  border-color: var(--st-line-2);
  background: var(--st-bg-soft);
}
.cc__page-ico {
  display: grid;
  place-items: center;
  flex: none;
  width: 30px;
  height: 30px;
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
.cc__user-trigger {
  gap: 8px;
  max-width: 180px;
  padding: 0 10px 0 7px;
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
  max-height: calc(100dvh - 80px);
  overflow-y: auto;
  overscroll-behavior: contain;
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

/* 外壳统一处理内容首尾和区块间距。页面只决定内部排版。 */
.cc__main {
  flex: 1 0 auto;
  min-height: 0;
  /* 底部内边距与外壳内边距（侧栏 14px）对齐，内容区底边和左侧栏底边同高 */
  padding-block: calc(var(--cc-top-block-height) + var(--st-console-gap)) var(--cc-top-inset);
}
.cc__page { display: flex; flex-direction: column; gap: var(--st-console-gap); }
.cc__page > :deep(section) { padding-block: 0; }
.cc__page > :deep(.st-shell),
.cc__page > :deep(section > .st-shell) {
  max-width: var(--cc-panel-max, 100%);
  padding: 0;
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
  gap: 8px;
  max-height: min(60dvh, max(8rem, calc(100dvh - 220px)));
  overflow-y: auto;
  overscroll-behavior: contain;
}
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
  color: var(--st-brand-text);
  background: var(--st-brand-soft);
  font-weight: 600;
  box-shadow: inset 2px 0 var(--st-brand-text);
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
.cc__drawer-theme,
.cc__drawer-lang {
  flex: 0 0 auto;
  width: 148px;
  min-width: 0;
}
.cc__drawer-lang :deep(.ls__trigger) {
  height: 36px;
  border-radius: var(--st-r-sm);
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
  .cc {
    --cc-top-inset: 12px;
    --cc-top-block-height: 42px;
    --cc-content-gutter: 16px;
    --cc-content-start: var(--cc-content-gutter);
    flex-direction: column;
    align-items: stretch;
    padding-inline: var(--cc-content-gutter);
  }
  .cc__top { transition: none; }
  /* 侧栏整体隐藏：功能入口由抽屉接管 */
  .cc__rail-column { display: none; }
  /* 顶栏显示菜单按钮；功能区图标不展示，只留菜单按钮 + 标题 */
  .cc__burger { display: grid; }
  .cc__page-ico { display: none; }
  .cc__page-head { gap: 8px; padding-inline: 4px 10px; }
  .cc__user-trigger { justify-content: center; width: var(--cc-top-block-height); padding: 0; }
  .cc__avatar { width: 30px; height: 30px; }
  .cc__user-copy,
  .cc__user-chev { display: none; }
  /* 用户卡片：窄屏宽度自适应（位置由 JS 智能定位：放不下就翻转/夹取） */
  .cc__user-card { width: min(280px, calc(100vw - 24px)); }
}

@media (max-width: 639px) {
  .cc__body { --st-console-gap: 12px; }
}

@media (prefers-reduced-motion: reduce) {
  .cc__top, .cc__top::before, .cc__rail-column, .cc__rail, .cc__rail :deep(*) { transition: none !important; }
  .cc__rail-column, .cc__rail, .cc__rail-item, .cc__avatar, .cc__card-link, .cc__card-logout { transition: none; }
  .cc-pop-enter-active, .cc-pop-leave-active, .cc-drawer-enter-active, .cc-drawer-leave-active { transition: none; }
}
</style>
