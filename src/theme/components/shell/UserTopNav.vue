<template>
  <header
    v-if="ready"
    class="nv"
    :class="{ 'nv--stuck': scrolled, 'nv--solid': !isHomeRoute, 'nv--console': !!user && isAppRoute, 'nv--home': isHomeRoute, 'nv--float': navFloating, 'nv--hidden': navHidden }"
    :style="homeNavStyle"
    @focusin="revealNav"
  >
    <div class="st-shell nv__in">
      <BrandMark class="nv__brand" :to="user ? '/dashboard' : '/home'" />

      <nav v-if="user && isAppRoute" class="nv__links" aria-label="primary">
        <router-link v-for="item in links" :key="item.to" :to="item.to" class="nv__link">{{ item.label }}</router-link>
      </nav>

      <div class="nv__right">
        <!-- 用户端工具组：明暗、配色、语言。 -->
        <div class="nv__tools">
          <span class="nv__tools-cell"><ThemeToggle /></span>
          <span class="nv__tools-sep" aria-hidden="true"></span>
          <PaletteSwitcher />
          <span class="nv__tools-sep" aria-hidden="true"></span>
          <span class="nv__tools-cell nv__tools-cell--lang"><LocaleSwitcher /></span>
        </div>

        <!-- 未登录：首页显示「开始使用」跳登录；登录/注册等认证页显示「返回首页」 -->
        <router-link v-if="!user" :to="isAuthRoute ? '/home' : '/login'" class="st-btn nv__auth" :class="isAuthRoute ? 'st-btn--quiet' : 'st-btn--primary'">
          {{ isAuthRoute ? c('nav.backHome') : c('nav.authEntry') }}
        </router-link>

        <!-- 已登录：与控制台顶栏完全一致 —— 用户胶囊（头像 + 名字 + 展开箭头）
             公告铃铛只在控制台页面出现；首页是营销页，不展示公告 -->
        <template v-if="user">
          <AnnouncementPopover v-if="!isHomeRoute" />

          <!-- 与控制台同构：卡片挂在用户胶囊自己的容器里，右缘贴着胶囊右缘 -->
          <div ref="userRef" class="nv__user">
          <button
            ref="avatarRef"
            class="nv__user-trigger"
            :class="{ 'nv__user-trigger--open': sheetOpen }"
            type="button"
            :aria-label="c('nav.account')"
            aria-haspopup="menu"
            :aria-expanded="sheetOpen"
            @click="toggleSheet"
          >
            <span class="nv__user-avatar" aria-hidden="true">
              <img v-if="avatarUrl" :src="avatarUrl" alt="" />
              <span v-else>{{ initial }}</span>
            </span>
            <span class="nv__user-copy">
              <span class="nv__user-name">{{ displayName }}</span>
            </span>
            <svg class="nv__user-chev" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
              <path d="M4.5 6l3.5 4 3.5-4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>

          <transition name="sheet">
            <UserAccountCard
              v-if="sheetOpen"
              ref="sheetRef"
              class="nv__sheet nv__sheet--account"
              @click.stop
              @navigate="sheetOpen = false"
              @logout="signOut"
            />
          </transition>
          </div>
        </template>

      </div>
    </div>

  </header>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppStore, useAuthStore } from '@/stores'
import BrandMark from './BrandMark.vue'
import UserAccountCard from './UserAccountCard.vue'
import AnnouncementPopover from './AnnouncementPopover.vue'
import ThemeToggle from './ThemeToggle.vue'
import PaletteSwitcher from './PaletteSwitcher.vue'
import LocaleSwitcher from '@/theme/components/common/LocaleSwitcher.vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { useNavLinks } from '@/composables/useNavLinks'
import { sanitizeUrl } from '@/utils/url'
import { useHideOnScroll } from '@/theme/composables/useHideOnScroll'

let router: ReturnType<typeof useRouter> | null = null
let route: ReturnType<typeof useRoute> | null = null
let authStore: ReturnType<typeof useAuthStore> | null = null
let appStore: ReturnType<typeof useAppStore> | null = null
let navLinks: ReturnType<typeof useNavLinks> | null = null
try {
  router = useRouter()
  route = useRoute()
  authStore = useAuthStore()
  appStore = useAppStore()
  navLinks = useNavLinks()
} catch {
  router = null
}
const ready = !!authStore && !!appStore
const { c } = useSimpleCopy()
const isAppRoute = computed(() => route?.meta?.requiresAuth === true)
/** 只有首页 hero 需要透明导航；其余页面（登录/注册/法律等）统一给实底，避免与页面背景错位 */
const isHomeRoute = computed(() => route?.path === '/home' || route?.path === '/')
/** 认证页（登录/注册/找回密码等）：右上角入口改为「返回首页」 */
const AUTH_ROUTE_PREFIXES = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email']
const isAuthRoute = computed(() => {
  const path = route?.path ?? ''
  return AUTH_ROUTE_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix + '/'))
})
const links = computed(() => navLinks?.links.value ?? [])
const user = computed(() => authStore?.user ?? null)
const displayName = computed(() => user.value?.username || user.value?.email?.split('@')[0] || '')
const initial = computed(() => String(user.value?.username || user.value?.email || '?').trim().charAt(0).toUpperCase())
const avatarUrl = computed(() =>
  sanitizeUrl(user.value?.avatar_url || '', { allowRelative: true, allowDataUrl: true })
)

/** 桌面端主导航已经列出页面，抽屉里就不再重复，只留语言与账户 */
const isDesktop = ref(false)
let mq: MediaQueryList | null = null
function syncDesktop(e?: MediaQueryListEvent) {
  isDesktop.value = e ? e.matches : !!mq?.matches
}

const sheetOpen = ref(false)
const sheetRef = ref<HTMLElement | null>(null)
/** 用户入口容器（胶囊 + 弹出的卡片）：点击其中任意位置都不应关闭 */
const userRef = ref<HTMLElement | null>(null)
const avatarRef = ref<HTMLElement | null>(null)

function toggleSheet() {
  sheetOpen.value = !sheetOpen.value
}

/**
 * 点击外部关闭。
 * 用 composedPath 而不是 e.target：按钮里的图标会随开关状态被 v-if 替换，
 * 等冒泡到 document 时原始 <path> 已经脱离 DOM，contains(target) 会误判成「点在外面」，
 * 结果就是刚打开就被自己关掉。
 */
/** 把 ref 解析成真实 DOM 节点：挂在组件上时拿到的是组件实例，需要取 $el */
function toElement(value: unknown): HTMLElement | null {
  if (value instanceof HTMLElement) return value
  if (value && typeof value === 'object' && '$el' in value) {
    const el = (value as { $el?: unknown }).$el
    if (el instanceof HTMLElement) return el
  }
  return null
}

function closeSheetOnOutside(e: MouseEvent) {
  if (!sheetOpen.value) return
  const eventPath = typeof e.composedPath === 'function' ? e.composedPath() : []
  const isInside = (value: unknown) => {
    const el = toElement(value)
    if (!el) return false
    if (eventPath.includes(el)) return true
    const target = e.target as Node | null
    return !!target && target.isConnected && el.contains(target)
  }
  // 用户入口容器（胶囊 + 卡片）整体算「内部」，点卡片里的任何位置都不会误关
  if (
    isInside(userRef.value) ||
    isInside(sheetRef.value) ||
    isInside(avatarRef.value)
  ) {
    return
  }
  sheetOpen.value = false
}

function closeSheetOnEsc(e: KeyboardEvent) {
  if (e.key === 'Escape') sheetOpen.value = false
}

// 切换路由后抽屉自动收起
watch(() => route?.fullPath, () => { sheetOpen.value = false })
// 宽度跨到桌面端（汉堡隐藏）时也收起，避免抽屉悬空
watch(isDesktop, (desktop) => { if (desktop) sheetOpen.value = false })

const scrolled = ref(false)
/** 下滑隐藏、上滑出现（焦点进入导航时强制出现） */
/** headroom 状态机（见 useHideOnScroll）：offset 取导航自身高度，是 headroom 的标准用法 */
const { pinned: navPinned, scrollY: navScrollY, reveal: revealNav } = useHideOnScroll({ offset: 61 })
const navHidden = computed(() => !navPinned.value)
/** 向上滚出来过就不再「长在页面里」，保持固定直到真正回到顶部 */
const navDocked = ref(false)
/** 固定态（已离开首屏且可见）才给底色与模糊：顶部时保持与首屏融为一体 */
const navFloating = computed(() => isHomeRoute.value && navDocked.value && !navHidden.value)
/**
 * 首页导航两种形态：
 * - 从顶部往下滚的前 61px：反向平移，模拟它就长在页面顶部，随页面一起滚走；
 * - 离开首屏后：headroom 固定层。向上滚出来就保持固定在顶部，
 *   回到 y=0 时 navDocked 复位，无缝切回「长在页面里」的形态。
 */
const homeNavStyle = computed(() => {
  if (!isHomeRoute.value || navDocked.value) return undefined
  return { transform: `translateY(-${navScrollY.value}px)`, transition: 'none' }
})
function onScroll() {
  scrolled.value = window.scrollY > 8
  if (window.scrollY > 61) navDocked.value = true
  else if (window.scrollY <= 0) navDocked.value = false
}

async function signOut() {
  sheetOpen.value = false
  await authStore?.logout()
  router?.push('/login')
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('click', closeSheetOnOutside)
  document.addEventListener('keydown', closeSheetOnEsc)
  if (typeof window.matchMedia === 'function') {
    mq = window.matchMedia('(min-width: 1024px)')
    syncDesktop()
    if (typeof mq.addEventListener === 'function') mq.addEventListener('change', syncDesktop)
    else mq.addListener?.(syncDesktop)
  }
  onScroll()
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  document.removeEventListener('click', closeSheetOnOutside)
  document.removeEventListener('keydown', closeSheetOnEsc)
  if (typeof mq?.removeEventListener === 'function') mq.removeEventListener('change', syncDesktop)
  else mq?.removeListener?.(syncDesktop)
  mq = null
})
</script>

<style scoped>
.nv {
  position: sticky;
  top: 0;
  z-index: 40;
  /* 顶部透明：让首屏渐变直接透上来 */
  background: transparent;
  border-bottom: 1px solid transparent;
  transition: background-color 260ms var(--st-ease), border-color 260ms var(--st-ease), transform 320ms var(--st-ease);
  will-change: transform;
}
/* 向下滚动时整条导航收起，向上滚动再滑回来 */
.nv--hidden { transform: translateY(-100%); }
@media (prefers-reduced-motion: reduce) { .nv { transition: none; } .nv--hidden { transform: none; } }
/* 滚动后才出现底色与描边 */
.nv--stuck {
  background: var(--st-bg);
  border-bottom-color: var(--st-line);
}
/* 透明态下滚动（或登录页这类短页）都不该出现色带 */
.nv--solid.nv--stuck {
  background: color-mix(in srgb, var(--st-canvas) 88%, transparent);
  border-bottom-color: var(--st-line);
}
/* 所有页面统一透明：让页面自身的背景/光晕透上来，滚动后才出现底色 */
.nv--solid {
  background: transparent;
  border-bottom-color: transparent;
}
/* 首页：导航固定在视口顶部、始终透明，与内容融为一体。
   在首屏时它就是页面的一部分，向下滚动先随页面「离开」，
   滚过首屏后再下滑才收起；向上滚动立刻滑回。 */
.nv--home {
  position: fixed;
  inset-inline: 0;
  top: 0;
  background: transparent;
  border-bottom-color: transparent;
}
.nv--home.nv--stuck {
  background: transparent;
  border-bottom-color: transparent;
}
/* 首页固定态：与页面同色的半透明底 + 细描边。
   模糊用 SVG 的 feColorMatrix 饱和度矩阵近似：只压低透过去的颜色饱和度、
   不做 feGaussianBlur，既有「毛玻璃」的层次又不会糊成一团。 */
.nv--home.nv--float {
  background: color-mix(in srgb, #fbfbfd 78%, transparent);
  border-bottom-color: color-mix(in srgb, #0b0c10 10%, transparent);
  box-shadow: 0 8px 24px -16px color-mix(in srgb, #0b0c10 30%, transparent);
  /* 毛玻璃：底下内容被模糊后透上来 */
  -webkit-backdrop-filter: blur(14px) saturate(1.6);
  backdrop-filter: blur(14px) saturate(1.6);
  transition: background-color 260ms var(--st-ease), border-color 260ms var(--st-ease), transform 320ms var(--st-ease);
}
html.dark .nv--home.nv--float {
  background: color-mix(in srgb, #0a0a0a 72%, transparent);
  border-bottom-color: color-mix(in srgb, #f7f8fa 10%, transparent);
  box-shadow: 0 8px 24px -16px rgba(0, 0, 0, 0.6);
}

.nv__in { display: flex; align-items: center; gap: 24px; height: 60px; }

.nv__links { display: none; align-items: center; gap: 2px; margin-left: 6px; }
.nv__link { padding: 6px 10px; border-radius: 7px; font-weight: 450; user-select: none; color: var(--st-ink-2); text-decoration: none; transition: color var(--st-t) var(--st-ease), background-color var(--st-t) var(--st-ease); }
.nv__link:hover { color: var(--st-ink); background: var(--st-bg-soft); }
.nv__link.router-link-active { color: var(--st-ink); font-weight: 550; background: var(--st-bg-soft); }

.nv__right { display: flex; align-items: center; gap: 10px; margin-left: auto; }
/* 工具组：主题 | 语言 同处一个胶囊，中线分隔，各自独立内边距 */
.nv__tools {
  display: inline-flex;
  align-items: center;
  gap: 0;
  /* 与右侧用户胶囊同高（38px）：两者并排，高度不一致会显得参差 */
  height: 38px;
  padding: 0 3px;
  border: 1px solid var(--st-line);
  border-radius: 999px;
  background: color-mix(in srgb, var(--st-bg-sink) 80%, transparent);
}
/* 两格同高同内边距，主题图标与语言触发器在中线上对齐 */
.nv__tools-cell {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 34px;
  padding-inline: 5px;
}
.nv__tools-cell--lang { height: 34px; padding-inline: 6px 4px; }
/* 组内语言触发器去掉自己的描边与底色，融进胶囊，只靠中线分组 */
.nv__tools :deep(.ls__trigger) {
  border-color: transparent;
  background: transparent;
  height: 28px;
  padding-inline: 4px 6px;
}
/* 窄屏省空间：语言只留图标，不显示当前语言名 */
@media (max-width: 767px) {
  .nv__tools :deep(.ls__cur),
  .nv__tools :deep(.ls__chev) { display: none; }
  .nv__tools :deep(.ls__trigger) { padding-inline: 5px; gap: 0; }
  .nv__tools-cell--lang { padding-inline: 4px; }
  .nv__brand { flex: 0 1 auto; min-width: 0; }
  .nv__brand :deep(.bm__mark) { flex: none; }
  .nv__tools-cell { padding-inline: 2px; }
  .nv__auth { white-space: nowrap; }
}
.nv__tools :deep(.ls__trigger:hover) { background: var(--st-bg-soft); }
/* 中线：细竖线，两侧各留一点呼吸 */
.nv__tools-sep {
  flex: none;
  width: 1px;
  height: 16px;
  margin-inline: 2px;
  background: var(--st-line);
}
/* 桌面端语言直接放导航栏；手机上收进菜单 */
.nv__lang { display: none; }
.nv__balance { font-size: 0.82rem; font-weight: 550; color: var(--st-ink); text-decoration: none; padding: 5px 9px; border-radius: 6px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.nv__balance:hover { background: var(--st-bg-soft); }
.nv__balance-short { display: none; }

/* 主行动按钮：与左侧工具组之间留出更大间距，形成「工具 / 行动」两段 */
.nv__auth {
  display: inline-flex;
  height: 36px;
  padding-inline: 20px;
  margin-left: 4px;
  font-size: 0.86rem;
}

/* 桌面端用头像打开同一个菜单，手机上用汉堡 */
/* 已登录的用户入口：与控制台顶栏同一形态（头像 + 名字 + 展开箭头 的胶囊） */
.nv__user-trigger {
  display: flex;
  align-items: center;
  gap: 9px;
  max-width: 200px;
  padding: 4px 12px 4px 5px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: none;
  color: inherit;
  font-family: inherit;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), border-color var(--st-t-fast) var(--st-ease);
}
.nv__user-trigger:hover,
.nv__user-trigger--open {
  border-color: var(--st-line);
  background: var(--st-bg-soft);
}
.nv__user-trigger:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.nv__user-avatar {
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
.nv__user-avatar img { width: 100%; height: 100%; object-fit: cover; }
.nv__user-copy { display: flex; flex-direction: column; gap: 1px; min-width: 0; text-align: left; }
.nv__user-name {
  overflow: hidden;
  color: var(--st-ink);
  font-size: 0.84rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nv__user-chev { flex: none; color: var(--st-ink-3); transition: transform var(--st-t-fast) var(--st-ease); }
.nv__user-trigger--open .nv__user-chev { transform: rotate(180deg); }

.nv__burger { display: inline-grid; place-items: center; width: 34px; height: 34px; border-radius: 8px; border: 1px solid var(--st-line-2); background: var(--st-bg-soft); color: var(--st-ink-2); cursor: pointer; transition: color var(--st-t) var(--st-ease), background-color var(--st-t) var(--st-ease), border-color var(--st-t) var(--st-ease); }
.nv__burger:hover { color: var(--st-ink); border-color: var(--st-ink-3); }
.nv__burger:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }

.nv__sheet {
  position: absolute;
  top: calc(100% + 10px);
  right: var(--st-gutter);
  width: min(288px, calc(100vw - 24px));
  /* 内容少时自然高度，不再出现内部滚动条 */
  max-height: none;
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  border: 1px solid var(--st-line);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
  z-index: 60;
  /* 不用 overflow:hidden：下拉菜单要能溢出，否则会被裁切/触发内部滚动 */
  overflow: visible;
  transform-origin: top right;
}

/* 已登录：元素本身就是 UserAccountCard 根节点，这里只补定位尺寸，
   视觉（圆角/描边/阴影/内边距）由组件自己的 .uac 负责，不再重复声明 */
/* 用户胶囊的定位容器：卡片右缘因此贴着胶囊右缘（与控制台一致） */
.nv__user {
  position: relative;
  display: flex;
  align-items: center;
}

/* 账户卡片：与控制台同一张组件、同一套视觉；只补定位 */
.nv__sheet--account {
  position: absolute;
  /* 与胶囊之间留 8px，比原来的 10px 更紧凑 */
  top: calc(100% + 8px);
  right: 0;
  width: min(296px, calc(100vw - 24px));
  padding: 8px;
  border: 1px solid var(--st-line);
  border-radius: 18px;
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
  overflow: visible;
  transform-origin: top right;
  z-index: 60;
}

.nv__sheet-account {
  display: flex; align-items: center; gap: 10px;
  padding: 14px 14px 12px;
  border-bottom: 1px solid var(--st-line);
  flex: 0 0 auto;
}
.nv__sheet-avatar {
  display: grid; place-items: center; flex: 0 0 auto;
  width: 30px; height: 30px; border-radius: 50%;
  background: var(--st-bg-soft); border: 1px solid var(--st-line-2);
  font-size: 0.76rem; font-weight: 600; color: var(--st-ink);
}
.nv__sheet-who { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.nv__sheet-name { font-size: 0.84rem; font-weight: 600; color: var(--st-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nv__sheet-mail { font-size: 0.72rem; color: var(--st-ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* 余额卡：用户卡片下方独立一块，充值入口就在钱旁边 */
.nv__sheet-balance {
  margin: 12px 14px 0;
  padding: 10px 12px 12px;
  border: 1px solid var(--st-line);
  border-radius: 12px;
  background: var(--st-bg-soft);
}
.nv__sheet-balance-row { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.nv__sheet-balance-label { font-size: 0.72rem; color: var(--st-ink-3); letter-spacing: 0.04em; }
.nv__sheet-balance-num { font-family: var(--st-font-display); font-size: 1.15rem; font-weight: 600; letter-spacing: -0.02em; color: var(--st-ink); }
.nv__sheet-recharge { width: 100%; margin-top: 8px; height: 34px; }
/* 退出登录：贴在用户卡片右侧的图标按钮 */
.nv__sheet-logout {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
  margin-left: auto;
  border: 1px solid var(--st-line-2);
  border-radius: 9px;
  background: none;
  color: var(--st-ink-3);
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease),
    border-color var(--st-t-fast) var(--st-ease);
}
.nv__sheet-logout:hover { color: var(--st-danger); border-color: var(--st-danger); background: var(--st-danger-soft); }
.nv__sheet-logout:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }

/* 菜单主体：内容多了自己滚，高度受限 */
.nv__sheet-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: visible;
  padding: 12px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* 抽屉里语言切换用下拉形态，触发器撑满一行更顺手 */
.nv__sheet-theme {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 40px;
  padding: 4px 6px 4px 12px;
  border: 1px solid var(--st-line);
  border-radius: 10px;
  background: var(--st-bg);
}
.nv__sheet-theme-name { font-size: 0.84rem; color: var(--st-ink-2); }
.nv__sheet :deep(.ls) { display: flex; width: 100%; }
.nv__sheet :deep(.ls__trigger) { flex: 1 1 auto; justify-content: space-between; height: 36px; }
/* 账户面板偏窄：主题三档收紧图标间距与内边距，保证「跟随系统 / System」不被截断 */
.nv__sheet :deep(.ttg-tabs__seg) {
  gap: 5px;
  padding: 0 5px;
}
.nv__sheet :deep(.ttg-tabs__label) {
  overflow: visible;
}
.nv__sheet-section { display: flex; flex-direction: column; gap: 6px; }
.nv__sheet-section--links { border-top: 1px solid var(--st-line); padding-top: 12px; }
.nv__sheet-label { font-size: 0.68rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--st-ink-3); margin-bottom: 4px; }

/* 菜单内的主行动按钮：通栏、和分组同宽 */
.nv__sheet-cta {
  padding-top: 12px;
  border-top: 1px solid var(--st-line);
}
.nv__sheet-cta-btn {
  width: 100%;
  height: 42px;
  font-size: 0.88rem;
}
.nv__sheet-item {
  display: flex; align-items: center; gap: 9px;
  width: 100%; min-height: 40px; text-align: left; user-select: none;
  padding: 9px 10px; border: 0; border-radius: 9px; background: none;
  font-family: inherit; font-size: 0.88rem; color: var(--st-ink-2);
  text-decoration: none; cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.nv__sheet-item:hover { background: var(--st-bg-soft); color: var(--st-ink); }
.nv__sheet-item-ico { display: grid; place-items: center; flex: 0 0 auto; width: 18px; color: var(--st-ink-3); }
.nv__sheet-item:hover .nv__sheet-item-ico { color: var(--st-ink-2); }
.nv__sheet-item.router-link-active { color: var(--st-ink); background: var(--st-bg-soft); font-weight: 550; }



/* 抽屉进出场：从右上角展开，收起时轻微回缩 */
.sheet-enter-active { transition: opacity 170ms cubic-bezier(0.16, 1, 0.3, 1), transform 200ms cubic-bezier(0.16, 1, 0.3, 1); }
.sheet-leave-active { transition: opacity 130ms ease, transform 130ms ease; }
.sheet-enter-from { opacity: 0; transform: translateY(-8px) scale(0.96); }
.sheet-leave-to { opacity: 0; transform: translateY(-6px) scale(0.98); }

@media (prefers-reduced-motion: reduce) {
  .sheet-enter-active, .sheet-leave-active { transition: none; }
}

/* 窄屏（<768）：只留品牌 + 菜单；开始使用收进菜单，余额在底部 Tab 页里看 */
@media (max-width: 767px) {
  .nv__in { gap: 10px; height: 56px; }
  .nv__balance { display: none; }
  .nv__right { gap: 4px; }
  /* 主行动按钮进菜单，顶栏不再显示 */
  /* 未登录：主行动按钮直接显示在顶栏（不再收进汉堡菜单） */
  .nv__auth {
    display: inline-flex;
    height: 34px;
    padding-inline: 10px;
    margin-left: 0;
    font-size: 0.82rem;
  }
  /* 未登录的整页抽屉：挂在 header 上，所以按页面 gutter 对齐 */
  .nv__sheet:not(.nv__sheet--account) {
    top: calc(100% - 2px);
    right: var(--st-gutter);
    width: min(300px, calc(100vw - 24px));
    border-radius: 14px;
  }

  /* 已登录的账户卡片：挂在用户胶囊容器里，位置由 .nv__sheet--account 决定，
     这里只收窄宽度，绝不能再写 right/top，否则会脱离胶囊 */
  .nv__sheet--account {
    width: min(calc(100vw - 32px), 296px);
  }

  /* 登录后的功能页：顶栏换成悬浮胶囊，与 PC 控制台同一套语言 */
  .nv--console { top: 8px; background: transparent; border-bottom-color: transparent; }
  .nv--console.nv--stuck { background: transparent; border-bottom-color: transparent; }
  .nv--console .st-shell {
    display: flex;
    align-items: center;
    height: 50px;
    padding-inline: 12px 8px;
    border: 1px solid var(--st-line);
    border-radius: 999px;
    background: var(--st-bg);
    box-shadow: var(--st-shadow-2);
  }
  .nv--console .nv__in { height: 50px; flex: 1 1 auto; min-width: 0; }
  .nv--console .nv__burger { border-color: transparent; background: var(--st-bg-sink); }
  /* 抽屉跟着胶囊的右缘对齐 */
  .nv--console .nv__sheet { right: calc(var(--st-gutter) + 8px); top: calc(100% + 8px); }
  .nv--console + * { margin-top: -8px; }
}

/* 平板及以上（>=768）就保留完整 PC 导航：工具组、头像、主按钮都在顶栏 */
@media (min-width: 768px) {
  .nv__burger { display: none; }
}
/* 窄屏：用户胶囊只留头像（与控制台一致），工具组仍然保留 */
@media (max-width: 767px) {
  /* 只留头像时把内边距收到 2px、头像放大到 32px：
     胶囊仍是 38px 高，与左侧「主题 | 语言」胶囊等高，圆钮也不会显得比左边小一圈 */
  .nv__user-trigger { padding: 2px; gap: 0; }
  .nv__user-avatar { width: 32px; height: 32px; }
  .nv__user-copy { display: none; }
  .nv__user-chev { display: none; }
  /* 手机上只留头像，胶囊只剩 2px 余量：hover/展开时的底色与描边会在圆钮外
     画出一圈「光环」，很突兀。这里直接取消反馈——头像本身就是点击目标 */
  .nv__user-trigger:hover,
  .nv__user-trigger--open {
    background: none;
    border-color: transparent;
  }
}

/* 只有宽到能放下完整主导航时才显示文字链接 */
@media (min-width: 1024px) {
  .nv__links { display: flex; }
}
</style>
