<template>
  <header
    v-if="ready"
    class="nv"
    :class="{ 'nv--stuck': scrolled, 'nv--solid': !isHomeRoute, 'nv--console': !!user && isAppRoute }"
  >
    <div class="st-shell nv__in">
      <BrandMark :to="user ? '/dashboard' : '/home'" />

      <nav v-if="user && isAppRoute" class="nv__links" aria-label="primary">
        <router-link v-for="item in links" :key="item.to" :to="item.to" class="nv__link">{{ item.label }}</router-link>
      </nav>

      <div class="nv__right">
        <!-- 工具组：主题 | 语言，中线分隔，各自独立内边距 -->
        <div class="nv__tools">
          <span class="nv__tools-cell"><ThemeToggle /></span>
          <span class="nv__tools-sep" aria-hidden="true"></span>
          <span class="nv__tools-cell nv__tools-cell--lang"><LocaleSwitcher /></span>
        </div>

        <router-link v-if="user && isDesktop" to="/dashboard" class="nv__balance" :title="c('nav.balance')">
          <span class="nv__balance-full">{{ money }}</span>
          <span class="nv__balance-short">{{ moneyShort }}</span>
        </router-link>

        <!-- 未登录：首页显示「开始使用」跳登录；登录/注册等认证页显示「返回首页」 -->
        <router-link v-if="!user" :to="isAuthRoute ? '/home' : '/login'" class="st-btn nv__auth" :class="isAuthRoute ? 'st-btn--quiet' : 'st-btn--primary'">
          {{ isAuthRoute ? c('nav.backHome') : c('nav.authEntry') }}
        </router-link>

        <button
          v-if="user"
          ref="avatarRef"
          class="nv__avatar"
          type="button"
          :aria-label="c('nav.account')"
          :aria-expanded="sheetOpen"
          @click="toggleSheet"
        >{{ initial }}</button>

        <button
          ref="burgerRef"
          class="nv__burger"
          :class="{ 'nv__burger--guest': !user }"
          type="button"
          :aria-label="c('nav.menu')"
          :aria-expanded="sheetOpen"
          @click="toggleSheet"
        >
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6">
            <path v-if="!sheetOpen" d="M3.5 6h13M3.5 10h13M3.5 14h13" stroke-linecap="round" />
            <path v-else d="M5.5 5.5l9 9M14.5 5.5l-9 9" stroke-linecap="round" />
          </svg>
        </button>
      </div>
    </div>

    <transition name="sheet">
      <div v-if="sheetOpen" ref="sheetRef" class="nv__sheet" role="menu" @click.stop>
        <div v-if="user" class="nv__sheet-account">
          <span class="nv__sheet-avatar" aria-hidden="true">{{ initial }}</span>
          <span class="nv__sheet-who">
            <span class="nv__sheet-name">{{ user.username || user.email }}</span>
            <span class="nv__sheet-mail">{{ user.email }}</span>
          </span>
          <!-- 退出登录收到用户卡片右侧，不再占底部整行 -->
          <button
            class="nv__sheet-logout"
            type="button"
            :aria-label="c('account.logout')"
            :title="c('account.logout')"
            @click="signOut"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7">
              <path d="M15 4h3a1 1 0 011 1v14a1 1 0 01-1 1h-3" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M10 8l-4 4 4 4" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M6 12h10" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </div>

        <div class="nv__sheet-body">
          <!-- 余额 + 快捷充值：紧贴用户卡片，资金动线放最顺手的位置 -->
          <div v-if="user" class="nv__sheet-balance">
            <div class="nv__sheet-balance-row">
              <span class="nv__sheet-balance-label">{{ c('nav.balance') }}</span>
              <span class="nv__sheet-balance-num st-num">{{ money }}</span>
            </div>
            <router-link to="/purchase" class="st-btn st-btn--primary st-btn--sm nv__sheet-recharge" @click="sheetOpen = false">
              {{ c('nav.recharge') }}
            </router-link>
          </div>

          <div class="nv__sheet-section">
            <span class="nv__sheet-label">{{ c('nav.theme') }}</span>
            <ThemeToggle variant="tabs" @change="syncThemePreference" />
          </div>

          <div class="nv__sheet-section">
            <span class="nv__sheet-label">{{ c('nav.language') }}</span>
            <LocaleSwitcher block />
          </div>

          <!-- 功能页已全部进底部滑动功能区，手机菜单里不再重复 -->
          <!-- 账户分节：手机端底部 Tab 已有「我的」，只剩桌面端还列在这 -->
          <div v-if="user && isDesktop && sheetAccount.length" class="nv__sheet-section nv__sheet-section--links">
            <span class="nv__sheet-label">{{ c('nav.account') }}</span>
            <router-link
              v-for="item in sheetAccount"
              :key="item.to"
              :to="item.to"
              class="nv__sheet-item"
              @click="sheetOpen = false"
            >
              <span class="nv__sheet-item-ico" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65">
                  <path
                    v-for="(d, i) in iconForAccount(item.to)"
                    :key="i"
                    :d="d"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </span>
              <span>{{ item.label }}</span>
            </router-link>
          </div>

          <!-- 窄屏：主行动入口收进菜单（不再单列「登录」）；认证页上与 PC 一致切「返回首页」 -->
          <div v-if="!user" class="nv__sheet-cta">
            <router-link
              :to="isAuthRoute ? '/home' : '/login'"
              class="st-btn nv__sheet-cta-btn"
              :class="isAuthRoute ? 'st-btn--quiet' : 'st-btn--primary'"
              @click="sheetOpen = false"
            >
              {{ isAuthRoute ? c('nav.backHome') : c('nav.authEntry') }}
            </router-link>
          </div>
        </div>

      </div>
    </transition>
  </header>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppStore, useAuthStore } from '@/stores'
import BrandMark from './BrandMark.vue'
import { iconForAccount } from './navIcons'
import ThemeToggle from './ThemeToggle.vue'
import LocaleSwitcher from '@/components/common/LocaleSwitcher.vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { useNavLinks } from '@/composables/useNavLinks'
import { useTabBarNav } from '@/composables/useTabBarNav'
import { formatCurrency } from '@/utils/format'

let router: ReturnType<typeof useRouter> | null = null
let route: ReturnType<typeof useRoute> | null = null
let authStore: ReturnType<typeof useAuthStore> | null = null
let appStore: ReturnType<typeof useAppStore> | null = null
let navLinks: ReturnType<typeof useNavLinks> | null = null
let tabNav: ReturnType<typeof useTabBarNav> | null = null
try {
  router = useRouter()
  route = useRoute()
  authStore = useAuthStore()
  appStore = useAppStore()
  navLinks = useNavLinks()
  tabNav = useTabBarNav()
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
const accountMenu = computed(() => navLinks?.accountMenu.value ?? [{ to: '/profile', label: c('account.profile') }])
const tabPaths = computed(() => tabNav?.paths.value ?? new Set<string>())

/** 抽屉里只放底部 Tab 没有的入口，避免重复 */
const sheetAccount = computed(() => accountMenu.value.filter((item) => !tabPaths.value.has(item.to)))

const user = computed(() => authStore?.user ?? null)
const initial = computed(() => String(user.value?.username || user.value?.email || '?').trim().charAt(0).toUpperCase())
const money = computed(() => formatCurrency(user.value?.balance ?? 0))
/** 窄屏余额可能挤掉菜单按钮：整数部分 + 单位，省掉小数 */
const moneyShort = computed(() => {
  const value = Number(user.value?.balance ?? 0)
  return Number.isFinite(value) ? `$${Math.round(value)}` : money.value
})

/** 桌面端主导航已经列出页面，抽屉里就不再重复，只留语言与账户 */
const isDesktop = ref(false)
let mq: MediaQueryList | null = null
function syncDesktop(e?: MediaQueryListEvent) {
  isDesktop.value = e ? e.matches : !!mq?.matches
}

const sheetOpen = ref(false)
const sheetRef = ref<HTMLElement | null>(null)
const burgerRef = ref<HTMLElement | null>(null)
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
function closeSheetOnOutside(e: MouseEvent) {
  if (!sheetOpen.value) return
  const eventPath = typeof e.composedPath === 'function' ? e.composedPath() : []
  const isInside = (el: HTMLElement | null) => {
    if (!el) return false
    if (eventPath.includes(el)) return true
    const target = e.target as Node | null
    return !!target && target.isConnected && el.contains(target)
  }
  if (isInside(sheetRef.value) || isInside(burgerRef.value) || isInside(avatarRef.value)) return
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
// 主题切换发生在子组件里：面板内用 tabs 形态，切换后无需再同步标签
function syncThemePreference() {
  /* 预留：如需外部感知主题变化可在此处理 */
}
function onScroll() { scrolled.value = window.scrollY > 8 }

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
  transition: background-color 260ms var(--st-ease), border-color 260ms var(--st-ease),
    backdrop-filter 260ms var(--st-ease);
}
/* 滚动后才出现底色与描边 */
.nv--stuck {
  background: color-mix(in srgb, var(--st-bg) 86%, transparent);
  backdrop-filter: blur(16px) saturate(160%);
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
  backdrop-filter: none;
}

.nv__in { display: flex; align-items: center; gap: 24px; height: 60px; }

.nv__links { display: none; align-items: center; gap: 2px; margin-left: 6px; }
.nv__link { padding: 6px 10px; border-radius: 7px; font-weight: 450; user-select: none; color: var(--st-ink-2); text-decoration: none; transition: color var(--st-t) var(--st-ease), background-color var(--st-t) var(--st-ease); }
.nv__link:hover { color: var(--st-ink); background: var(--st-bg-soft); }
.nv__link.router-link-active { color: var(--st-ink); font-weight: 550; background: var(--st-bg-soft); }

.nv__right { display: flex; align-items: center; gap: 10px; margin-left: auto; }
/* 工具组：主题 | 语言 同处一个胶囊，中线分隔，各自独立内边距 */
.nv__tools {
  display: none;
  align-items: center;
  gap: 0;
  padding: 3px;
  border: 1px solid var(--st-line);
  border-radius: 999px;
  background: color-mix(in srgb, var(--st-bg-sink) 80%, transparent);
}
.nv__tools-cell {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding-inline: 5px;
}
.nv__tools-cell--lang { padding-inline: 6px 4px; }
/* 组内语言触发器去掉自己的描边与底色，融进胶囊，只靠中线分组 */
.nv__tools :deep(.ls__trigger) {
  border-color: transparent;
  background: transparent;
  height: 28px;
  padding-inline: 4px 6px;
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
.nv__avatar {
  display: none;
  place-items: center;
  width: 30px; height: 30px;
  border-radius: 50%;
  border: 1px solid var(--st-line-2);
  background: var(--st-bg-soft);
  color: var(--st-ink);
  font-family: inherit; font-size: 0.76rem; font-weight: 600;
  cursor: pointer;
  transition: border-color var(--st-t) var(--st-ease), background-color var(--st-t) var(--st-ease);
}
.nv__avatar:hover { border-color: var(--st-ink-3); }
.nv__avatar:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }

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
  .nv__auth { display: none; }
  /* 菜单紧贴汉堡按钮下方，右缘与按钮严格对齐 */
  .nv__sheet {
    top: calc(100% - 2px);
    right: var(--st-gutter);
    width: min(300px, calc(100vw - 24px));
    border-radius: 14px;
  }

  /* 登录后的功能页：顶栏换成悬浮胶囊，与 PC 控制台同一套语言 */
  .nv--console { top: 8px; background: transparent; border-bottom-color: transparent; backdrop-filter: none; }
  .nv--console.nv--stuck { background: transparent; backdrop-filter: none; border-bottom-color: transparent; }
  .nv--console .st-shell {
    display: flex;
    align-items: center;
    height: 50px;
    padding-inline: 12px 8px;
    border: 1px solid var(--st-line);
    border-radius: 999px;
    background: color-mix(in srgb, var(--st-bg) 86%, transparent);
    backdrop-filter: blur(18px) saturate(160%);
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
  .nv__tools { display: inline-flex; }
  .nv__avatar { display: grid; }
  .nv__burger { display: none; }
}

/* 只有宽到能放下完整主导航时才显示文字链接 */
@media (min-width: 1024px) {
  .nv__links { display: flex; }
}
</style>
