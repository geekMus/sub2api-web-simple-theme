<template>
  <div class="st-root st-grain cc">
    <aside class="cc__rail">
      <div class="cc__rail-head">
        <BrandMark to="/dashboard" class="cc__brand" />
      </div>

      <nav ref="railNavEl" class="cc__rail-nav" aria-label="console">
        <span ref="railSliderEl" class="cc__rail-slider" :style="railSliderStyle" aria-hidden="true"></span>
        <component
          :is="item.action ? 'button' : 'router-link'"
          v-for="item in railLinks"
          :key="item.to"
          :ref="(el: unknown) => setRailItemRef(item.to, el)"
          :to="item.action ? undefined : item.to"
          :type="item.action ? 'button' : undefined"
          class="cc__rail-item"
          :class="[
            { 'cc__rail-item--on': pendingTo !== null ? pendingTo === item.to : isActive(item.to) },
            { 'cc__rail-item--action': !!item.action },
          ]"
          @pointerenter="preloadRouteFromEvent(item.to)"
          @pointerdown="preloadRouteFromEvent(item.to)"
          @click="item.action ? runRailAction(item.to, item.action) : undefined"
        >
          <span class="cc__rail-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65">
              <path v-for="(d, i) in iconFor(item.to)" :key="i" :d="d" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <span class="cc__rail-label">{{ item.label }}</span>
        </component>
      </nav>

      <div class="cc__rail-prefs">
        <span class="cc__rail-pref-label">{{ c('console.theme') }}</span>
        <ThemeToggle variant="tabs" class="cc__rail-theme" />
        <span class="cc__rail-pref-label">{{ c('console.language') }}</span>
        <LocaleSwitcher block class="cc__rail-lang" />
      </div>
    </aside>

    <div class="cc__body">
      <header class="cc__top">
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

          <div class="cc__user">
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
              <div v-if="menuOpen" ref="menuRef" class="cc__user-card" role="menu" :style="cardStyle" @click.stop>
                <div class="cc__card-head">
                  <span class="cc__card-avatar" aria-hidden="true">
                    <img v-if="avatarUrl" :src="avatarUrl" alt="" />
                    <span v-else>{{ initial }}</span>
                  </span>
                  <span class="cc__card-who">
                    <span class="cc__card-name">{{ displayName }}</span>
                    <span class="cc__card-mail">{{ user?.email }}</span>
                  </span>
                </div>

                <div class="cc__card-balance">
                  <span class="cc__card-balance-label">{{ c('nav.balance') }}</span>
                  <div class="cc__card-balance-row">
                    <span class="cc__card-balance-num st-num">{{ money }}</span>
                    <router-link to="/purchase" class="cc__card-topup" @click="menuOpen = false">{{ c('nav.recharge') }}</router-link>
                  </div>
                </div>

                <div class="cc__card-links">
                  <router-link
                    v-for="item in userMenu"
                    :key="item.key"
                    :to="item.to"
                    class="cc__card-link"
                    @click="menuOpen = false"
                  >
                    <span class="cc__card-ico" aria-hidden="true">
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65">
                        <path v-for="(d, i) in accountIconFor(item.to)" :key="i" :d="d" stroke-linecap="round" stroke-linejoin="round" />
                      </svg>
                    </span>
                    <span class="cc__card-label">{{ item.label }}</span>
                    <svg class="cc__card-chev" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                      <path d="M6 3.5l4 4.5-4 4.5" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                  </router-link>
                </div>

                <div class="cc__card-foot">
                  <button class="cc__card-logout" type="button" @click="signOut">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                      <path d="M15 4h3a1 1 0 011 1v14a1 1 0 01-1 1h-3" stroke-linecap="round" stroke-linejoin="round" />
                      <path d="M10 8l-4 4 4 4" stroke-linecap="round" stroke-linejoin="round" />
                      <path d="M6 12h10" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                    {{ c('account.logout') }}
                  </button>
                </div>
              </div>
            </transition>
          </div>
        </div>
          <transition name="cc-drawer">
            <div v-if="drawerOpen" ref="drawerRef" class="cc__drawer" role="menu" @click.stop>
              <div class="cc__drawer-links" aria-label="console">
                <component
                  :is="item.action ? 'button' : 'router-link'"
                  v-for="item in railLinks"
                  :key="item.to"
                  :to="item.action ? undefined : item.to"
                  :type="item.action ? 'button' : undefined"
                  class="cc__drawer-item"
                  :class="{ 'cc__drawer-item--on': pendingTo !== null ? pendingTo === item.to : isActive(item.to) }"
                  @pointerenter="preloadRouteFromEvent(item.to)"
                  @pointerdown="preloadRouteFromEvent(item.to)"
                  @click="item.action ? runRailAction(item.to, item.action) : undefined"
                >
                  <span class="cc__drawer-ico" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.65">
                      <path v-for="(d, i) in iconFor(item.to)" :key="i" :d="d" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                  </span>
                  <span class="cc__drawer-label">{{ item.label }}</span>
                </component>
              </div>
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
      </header>

      <main class="cc__main">
        <div :key="route.path" class="cc__page">
          <slot />
        </div>
      </main>

      <UserFooter v-if="showFooter" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { useNavLinks } from '@/composables/useNavLinks'
import BrandMark from './BrandMark.vue'
import ThemeToggle from './ThemeToggle.vue'
import LocaleSwitcher from '@/components/common/LocaleSwitcher.vue'
import UserFooter from './UserFooter.vue'
import { useAuthStore } from '@/stores'
import { formatCurrency } from '@/utils/format'
import { sanitizeUrl } from '@/utils/url'
import { useOnboardingTour } from '@/composables/useOnboardingTour'
import { useOnboardingStore } from '@/stores/onboarding'

withDefaults(defineProps<{ showFooter?: boolean }>(), { showFooter: true })
// 告诉页面里的 UserShell：外壳已经在 App 层，别再渲染一遍导航
provide('consoleShellActive', true)

const { c } = useSimpleCopy()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const user = computed(() => authStore.user)
const money = computed(() => formatCurrency(user.value?.balance ?? 0))
const displayName = computed(() => user.value?.username || user.value?.email?.split('@')[0] || '')
const initial = computed(() => String(user.value?.username || user.value?.email || '?').trim().charAt(0).toUpperCase())
const avatarUrl = computed(() => sanitizeUrl(user.value?.avatar_url || '', { allowRelative: true, allowDataUrl: true }))

const ICONS: Record<string, string[]> = {
  '/dashboard': ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
  '/keys': ['M14.5 4.5l5 5-3 3-1.5-1.5', 'M7.5 9.5l-3 3 2 2 3-3', 'M9.5 3.5l3 3', 'M3.5 12.5l3 3'],
  '/usage': ['M4 19V5', 'M4 19h16', 'M8 15l3.5-4 3 2.5L20 8'],
  '/purchase': ['M3 7.5h18v9H3z', 'M3 10.5h18', 'M8.5 14.5h3'],
  '/subscriptions': ['M12 3l2.6 5.6 6.1.8-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.4l6.1-.8z'],
  '/model-plaza': ['M12 3l7 4v10l-7 4-7-4V7z', 'M12 12v9', 'M5 7l7 5 7-5'],
  '/available-channels': ['M4 6h16', 'M4 12h16', 'M4 18h16'],
  '/batch-image': ['M4 5h16v14H4z', 'M8 13l2.2-2.6L12 12.8l2.3-3.3L18 14', 'M8 9h.01'],
  '/orders': ['M5 4h14v16H5z', 'M8 4v2h8V4', 'M8 10h8', 'M8 14h5'],
  '/redeem': ['M4 9h16v10H4z', 'M3 6h18v3H3z', 'M12 6v13', 'M12 6c-1.8 0-3.5-.9-3.5-2.4S10.2 2 12 4.5c1.8-2.5 3.5-1.4 3.5.1S13.8 6 12 6z'],
  '/affiliate': ['M8 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7z', 'M2.5 19c0-3.3 2.5-5 5.5-5s5.5 1.7 5.5 5', 'M16 11a3 3 0 100-6 3 3 0 000 6z', 'M15.5 14c2.8 0 5 1.6 5 4.5'],
  '/settings/mcp': ['M4 7h16v10H4z', 'M8 7V5h8v2', 'M8 12h.01', 'M12 12h.01', 'M16 12h.01'],
  '/profile': ['M12 12a4 4 0 100-8 4 4 0 000 8z', 'M4.5 20c0-3.6 3.4-5.5 7.5-5.5s7.5 1.9 7.5 5.5'],
  '/guide': ['M12 6.5C10 4.9 7.5 4.2 4 4.5v13c3.5-.3 6 .4 8 2 2-1.6 4.5-2.3 8-2v-13c-3.5-.3-6 .4-8 2z', 'M12 6.5v13'],
}

const ACCOUNT_ICONS: Record<string, string[]> = {
  '/profile': ['M12 12a4 4 0 100-8 4 4 0 000 8z', 'M4.5 20c0-3.6 3.4-5.5 7.5-5.5s7.5 1.9 7.5 5.5'],
  '/orders': ['M5 4h14v16H5z', 'M8 4v2h8V4', 'M8 10h8', 'M8 14h5'],
  '/redeem': ['M4 9h16v10H4z', 'M3 6h18v3H3z', 'M12 6v13', 'M12 6c-1.8 0-3.5-.9-3.5-2.4S10.2 2 12 4.5c1.8-2.5 3.5-1.4 3.5.1S13.8 6 12 6z'],
  '/affiliate': ['M8 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7z', 'M2.5 19c0-3.3 2.5-5 5.5-5s5.5 1.7 5.5 5', 'M16 11a3 3 0 100-6 3 3 0 000 6z', 'M15.5 14c2.8 0 5 1.6 5 4.5'],
  '/settings/mcp': ['M4 7h16v10H4z', 'M8 7V5h8v2', 'M8 12h.01', 'M12 12h.01', 'M16 12h.01'],
  '/admin/dashboard': ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
}

function iconFor(to: string): string[] {
  return ICONS[to] ?? ['M4 4h16v16H4z']
}
function accountIconFor(to: string): string[] {
  return ACCOUNT_ICONS[to] ?? ['M4 4h16v16H4z']
}
function isActive(to: string) {
  return route.path === to || route.path.startsWith(to + '/')
}

/* ---- 侧栏导航：用户端固定十项（仪表盘 / API Key / 充值 / 使用记录 / 可用渠道 /
   渠道状态 / 兑换 / 邀请返利 / 个人资料 / 新手教程）。
   这组入口由产品直接指定，不再按后端 feature flags 过滤——功能页自己处理空状态。
   新手教程不是路由，是触发引导的动作项（见 runRailAction）。 */
interface RailItem {
  to: string
  label: string
  /** 非路由项：点击时执行动作而不跳转 */
  action?: 'tour'
}

const railLinks = computed<RailItem[]>(() => {
  const items: RailItem[] = [
    { to: '/dashboard', label: c('nav.overview') },
    { to: '/keys', label: c('nav.passes') },
    { to: '/purchase', label: c('nav.recharge') },
    { to: '/usage', label: c('nav.usageRecords') },
    { to: '/available-channels', label: c('nav.channels') },
    { to: '/monitor', label: t('nav.channelStatus') },
    { to: '/redeem', label: c('account.redeem') },
    { to: '/affiliate', label: c('account.affiliate') },
    { to: '/profile', label: c('nav.profile') },
    { to: '/guide', label: c('nav.tutorial'), action: 'tour' },
  ]
  return items
})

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
  opacity: railSlider.value.ready ? 1 : 0,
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
watch([() => route.path, () => pendingTo.value, () => railLinks.value.length, isDesktop], syncRailSlider, { immediate: true })

const { accountMenu } = useNavLinks()
/** 用户卡片里的入口：个人资料 / 订单 / 兑换 / 设置 等，来自统一的账户菜单 */
const userMenu = computed(() => [
  { key: 'profile-self', to: '/profile', label: c('nav.profile') },
  ...accountMenu.value
    .filter((item) => item.to !== '/profile')
    .map((item) => ({ key: item.to, to: item.to, label: item.label })),
])

/* ---- 头像卡片 ---- */
const menuOpen = ref(false)
const menuRef = ref<HTMLElement | null>(null)
const avatarRef = ref<HTMLElement | null>(null)

function closeMenuOnOutside(e: MouseEvent) {
  if (!menuOpen.value) return
  const target = e.target as Node | null
  if (menuRef.value?.contains(target) || avatarRef.value?.contains(target)) return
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

/* ---- 新手教程：复用已有 driver.js 引导（getUserSteps），管理员走管理端步骤 ---- */
const { replayTour } = useOnboardingTour({ storageKey: 'user_guide', autoStart: false })
const onboardingStore = useOnboardingStore()
onMounted(() => {
  onboardingStore.setReplayCallback(replayTour)
})
function runRailAction(to: string, action?: 'tour') {
  if (action === 'tour') {
    drawerOpen.value = false
    // 引导第一步指向侧栏「API Key」，先把用户带到该页再开始
    if (!isActive('/keys')) void router.push('/keys')
    window.setTimeout(() => replayTour(), 320)
    return
  }
  void router.push(to)
}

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
  railLinks.value.forEach((item) => {
    if (!item.action) preloadRouteView(item.to)
  })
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
  const card = menuRef.value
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
  const belowTop = pr.bottom + 12 - o.top
  const fitsBelow = belowTop + ch <= vh - margin
  const fitsAbove = pr.top - 12 - ch >= margin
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

onMounted(() => {
  syncRailSlider()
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
/* ---- 侧栏底部偏好区：和顶部首页工具组区分开 ---- */
.cc__rail-prefs {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px solid var(--st-line);
}
.cc__rail-pref-label {
  padding: 0 2px;
  color: var(--st-ink-3);
  font-size: 0.72rem;
}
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
.cc__rail-lang {
  width: 100%;
}
.cc__rail-lang :deep(.ls__trigger) {
  height: 32px;
  padding-inline: 12px;
  border-radius: 10px;
  font-size: 0.8rem;
}

/* ---- 侧栏功能列表：用浏览器原生滚动条，跟随全局样式（无箭头） ---- */
.cc__rail-nav {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 5px;
  min-height: 0;
  margin-right: -2px;
  padding: 2px 2px 2px 2px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.cc__rail-item {
  display: flex;
  position: relative;
  z-index: 1;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  padding: 0 12px;
  border-radius: 999px;
  color: var(--st-ink-2);
  font-size: 0.86rem;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  /* 只过渡文字颜色；背景色不过渡——激活切换瞬时完成，旧项不会渐隐闪烁 */
  transition: color var(--st-t-fast) var(--st-ease), transform var(--st-t-fast) var(--st-ease);
}
/* 动作项（新手教程等）渲染为 <button>，清掉按钮默认样式使其与链接项一致 */
.cc__rail-item--action {
  width: 100%;
  border: 0;
  background: none;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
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
  color: var(--st-brand-ink);
  background: transparent;
  font-weight: 600;
}
.cc__rail-slider {
  position: absolute;
  left: 2px;
  right: 2px;
  z-index: 0;
  border-radius: 999px;
  background: var(--st-brand);
  box-shadow: 0 6px 18px -12px color-mix(in srgb, var(--st-brand) 80%, transparent);
  pointer-events: none;
  transition: opacity 200ms var(--st-ease);
  will-change: transform, height;
}
.cc__rail-ico {
  display: grid;
  place-items: center;
  flex: none;
  width: 22px;
  height: 22px;
}
.cc__rail-label {
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---- 右侧内容列 ---- */
.cc__body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: calc(100dvh - 14px);
}

.cc__top {
  position: sticky;
  /* 同 .cc__rail：吸附位置对齐 .cc 的 padding-top，避免滚动起始抖动 */
  top: 14px;
  z-index: 40;
  flex: 0 0 auto;
  /* 顶栏在内容列内浮动：跟随 gutter 内缩，超宽屏封顶居中，避免拉满整屏、用户入口贴边 */
  width: calc(100% - 2 * var(--st-gutter));
  max-width: 1560px;
  margin-inline: auto;
}
.cc__top-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  min-height: 50px;
  padding: 0 18px;
  border: 1px solid var(--st-line);
  border-radius: 17px;
  background: color-mix(in srgb, var(--st-bg) 66%, transparent);
  box-shadow: var(--st-shadow-2), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  backdrop-filter: blur(22px) saturate(160%);
  -webkit-backdrop-filter: blur(22px) saturate(160%);
}
.cc__page-head {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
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
  display: flex;
  align-items: center;
  gap: 9px;
  max-width: 280px;
  padding: 4px 12px 4px 5px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: none;
  color: inherit;
  font-family: inherit;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.cc__user-trigger:hover,
.cc__user-trigger--open {
  border-color: var(--st-line);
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

/* ---- 用户个人卡片 ---- */
.cc__user-card {
  position: absolute;
  top: calc(100% + 12px);
  right: 0;
  z-index: 80;
  width: 280px;
  padding: 8px;
  border: 1px solid var(--st-line);
  border-radius: 18px;
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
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
  gap: 2px;
  max-height: 52dvh;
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
/* 抽屉里的动作项同样是 <button>，清掉默认样式 */
.cc__drawer-item {
  width: 100%;
  border: 0;
  background: none;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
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
.cc__drawer-theme,
.cc__drawer-lang {
  flex: 0 0 auto;
  width: 148px;
  min-width: 0;
}
.cc__drawer-theme :deep(.ttg-tabs__label) { display: none; }
.cc__drawer-theme :deep(.ttg-tabs__seg) { height: 30px; }
.cc__drawer-lang :deep(.ls__trigger) { height: 30px; width: 100%; padding-inline: 10px; border-radius: 999px; font-size: 0.8rem; }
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
  .cc__top { width: 100%; max-width: none; top: 12px; }
  .cc__top-inner { min-height: 48px; padding: 0 14px; gap: 12px; }
  /* 标题紧挨菜单按钮居左，用户入口贴右 */
  .cc__page-head { flex: 1 1 auto; min-width: 0; }
  .cc__body { min-height: calc(100dvh - 20px); }
  .cc__main { padding-top: 0; }
  /* 用户入口窄屏只留头像圆钮，名字隐藏 */
  .cc__user-trigger { padding: 4px; gap: 0; }
  .cc__user-copy { display: none; }
  .cc__user-chev { display: none; }
  /* 用户卡片：窄屏宽度自适应（位置由 JS 智能定位：放不下就翻转/夹取） */
  .cc__user-card { width: min(280px, calc(100vw - 24px)); }
}

@media (prefers-reduced-motion: reduce) {
  .cc__rail, .cc__rail-item, .cc__avatar, .cc__card-link, .cc__card-logout { transition: none; }
  .cc-pop-enter-active, .cc-pop-leave-active, .cc-drawer-enter-active, .cc-drawer-leave-active { transition: none; }
}
</style>
