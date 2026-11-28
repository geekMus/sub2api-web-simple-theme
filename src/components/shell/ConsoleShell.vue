<template>
  <div class="st-root st-grain cc" :class="{ 'cc--collapsed': railCollapsed }">
    <aside class="cc__rail">
      <div class="cc__rail-head">
        <BrandMark to="/dashboard" class="cc__brand" />
        <!-- 收起/展开：收起后只留图标，宽度收到 76px -->
        <button
          class="cc__rail-toggle"
          type="button"
          :aria-label="railCollapsed ? c('console.expand') : c('console.collapse')"
          :title="railCollapsed ? c('console.expand') : c('console.collapse')"
          :aria-expanded="!railCollapsed"
          @click="toggleRail"
        >
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
            <path d="M10 3.5L5.5 8l4.5 4.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>

      <span class="cc__rail-caption">{{ c('console.functions') }}</span>

      <nav class="cc__rail-nav" aria-label="console">
        <router-link
          v-for="item in railLinks"
          :key="item.to"
          :to="item.to"
          class="cc__rail-item"
          :class="{ 'cc__rail-item--on': isActive(item.to) }"
          :title="railCollapsed ? item.label : undefined"
        >
          <span class="cc__rail-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.65">
              <path v-for="(d, i) in iconFor(item.to)" :key="i" :d="d" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <span class="cc__rail-label">{{ item.label }}</span>
        </router-link>
      </nav>

      <div v-show="!railCollapsed" class="cc__rail-prefs">
        <span class="cc__rail-prefs-title">{{ c('console.preferences') }}</span>
        <span class="cc__rail-pref-label">{{ c('console.theme') }}</span>
        <ThemeToggle variant="tabs" class="cc__rail-theme" />
        <span class="cc__rail-pref-label">{{ c('console.language') }}</span>
        <LocaleSwitcher block class="cc__rail-lang" />
      </div>
    </aside>

    <div class="cc__body">
      <header class="cc__top">
        <div class="cc__top-inner">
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
                <span class="cc__user-mail">{{ user?.email }}</span>
              </span>
              <svg class="cc__user-chev" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                <path d="M4.5 6l3.5 4 3.5-4" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>

            <transition name="cc-pop">
              <div v-if="menuOpen" ref="menuRef" class="cc__user-card" role="menu" @click.stop>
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
      </header>

      <main class="cc__main">
        <transition name="cc-page" mode="out-in">
          <div :key="route.path" class="cc__page" :class="pageDirClass">
            <slot />
          </div>
        </transition>
      </main>

      <UserFooter v-if="showFooter" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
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

const railLinks = computed(() => [
  { to: '/dashboard', label: c('nav.overview') },
  { to: '/keys', label: c('nav.passes') },
  { to: '/batch-image', label: t('nav.batchImage') },
  { to: '/usage', label: c('nav.usage') },
  { to: '/subscriptions', label: c('nav.plans') },
  { to: '/purchase', label: c('nav.recharge') },
  { to: '/model-plaza', label: c('nav.models') },
  { to: '/available-channels', label: c('nav.channels') },
  { to: '/orders', label: c('account.orders') },
  { to: '/redeem', label: c('account.redeem') },
  { to: '/affiliate', label: c('account.affiliate') },
  { to: '/settings/mcp', label: c('account.mcp') },
  { to: '/profile', label: c('nav.profile') },
  ...(authStore.isAdmin ? [{ to: '/admin/dashboard', label: c('account.admin') }] : []),
])

const activeItem = computed(() => railLinks.value.find((item) => isActive(item.to)))
const pageIcon = computed(() => iconFor(activeItem.value?.to ?? route.path))
const pageTitle = computed(() => {
  if (activeItem.value) return activeItem.value.label
  const titleKey = typeof route.meta.titleKey === 'string' ? route.meta.titleKey : ''
  const translated = titleKey ? t(titleKey) : ''
  if (translated && translated !== titleKey) return translated
  return typeof route.meta.title === 'string' ? route.meta.title : c('nav.overview')
})

const { accountMenu } = useNavLinks()
/** 用户卡片里的入口：个人资料 / 订单 / 兑换 / 设置 等，来自统一的账户菜单 */
const userMenu = computed(() => [
  { key: 'profile-self', to: '/profile', label: c('nav.profile') },
  ...accountMenu.value
    .filter((item) => item.to !== '/profile')
    .map((item) => ({ key: item.to, to: item.to, label: item.label })),
])

/* ---- 侧栏收起：只留图标，宽度 76px，状态持久化 ---- */
const RAIL_KEY = 'console_rail_collapsed'
const railCollapsed = ref<boolean>(false)
function toggleRail() {
  railCollapsed.value = !railCollapsed.value
  try {
    localStorage.setItem(RAIL_KEY, railCollapsed.value ? '1' : '0')
  } catch {
    /* 隐私模式忽略 */
  }
}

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
  if (e.key === 'Escape') menuOpen.value = false
}

async function signOut() {
  menuOpen.value = false
  await authStore.logout()
  router.push('/login')
}

/* ---- 页面方向过渡：按侧栏功能顺序判断进场方向 ---- */
const pageDirClass = ref('')
let lastNavIndex: number | null = null
function syncPageDirection() {
  const currentIndex = railLinks.value.findIndex((item) => isActive(item.to))
  if (lastNavIndex !== null && currentIndex >= 0 && currentIndex !== lastNavIndex) {
    pageDirClass.value = currentIndex > lastNavIndex ? 'cc-page--from-right' : 'cc-page--from-left'
  }
  if (currentIndex >= 0) lastNavIndex = currentIndex
}

watch(() => route.fullPath, () => {
  menuOpen.value = false
  syncPageDirection()
})

onMounted(() => {
  syncPageDirection()
  try {
    railCollapsed.value = localStorage.getItem(RAIL_KEY) === '1'
  } catch {
    /* 隐私模式忽略 */
  }
  document.addEventListener('click', closeMenuOnOutside)
  document.addEventListener('keydown', closeMenuOnEsc)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', closeMenuOnOutside)
  document.removeEventListener('keydown', closeMenuOnEsc)
})
</script>

<style scoped>
.cc {
  flex-direction: row;
  align-items: flex-start;
  gap: 14px;
  padding: 12px 16px 0 12px;
}

/* ---- 左侧功能胶囊 ---- */
/* 宽度随视口生长：笔记本宽度（≤1440）保持 214px 不抢内容；屏幕更宽时内容列两侧本来就有富余，
   胶囊按比例吃掉一部分，直到 280px 封顶。移动端走下方抽屉，不受这条影响 */
.cc__rail {
  position: sticky;
  top: 12px;
  z-index: 45;
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 8px;
  width: clamp(214px, calc(214px + (100vw - 1440px) * 0.12), 280px);
  height: calc(100dvh - 24px);
  padding: 10px;
  border: 1px solid var(--st-line);
  border-radius: 26px;
  background: color-mix(in srgb, var(--st-bg) 82%, transparent);
  box-shadow: var(--st-shadow-2);
  backdrop-filter: blur(22px) saturate(160%);
  user-select: none;
}
.cc__rail-head {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 32px;
  padding: 0 6px;
}
/* 收起/展开按钮：小圆形，悬停才显形 */
.cc__rail-toggle {
  display: grid;
  place-items: center;
  flex: none;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 50%;
  background: none;
  color: var(--st-ink-3);
  cursor: pointer;
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease),
    border-color var(--st-t-fast) var(--st-ease), transform 260ms var(--st-ease);
}
.cc__rail-toggle:hover {
  color: var(--st-ink);
  background: var(--st-bg-soft);
  border-color: var(--st-line);
}
.cc__rail-toggle:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 2px; }
.cc--collapsed .cc__rail-toggle { transform: rotate(180deg); }

/* ---- 收起态：定宽 76px，只留图标 ---- */
.cc--collapsed .cc__rail {
  width: 76px;
  min-width: 76px;
  max-width: 76px;
  padding-inline: 10px;
  align-items: center;
}
.cc--collapsed .cc__rail-head { justify-content: center; padding: 0; }
.cc--collapsed .cc__brand { display: none; }
.cc--collapsed .cc__rail-caption { display: none; }
.cc--collapsed .cc__rail-item {
  justify-content: center;
  gap: 0;
  padding: 0;
  width: 40px;
  height: 40px;
}
.cc--collapsed .cc__rail-label { display: none; }
.cc__rail-caption {
  flex: none;
  padding: 0 10px;
  color: var(--st-ink-3);
  font-size: 0.68rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

/* ---- 侧栏底部偏好区：和顶部首页工具组区分开 ---- */
.cc__rail-prefs {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 6px;
  padding-top: 10px;
  border-top: 1px solid var(--st-line);
}
.cc__rail-prefs-title {
  padding: 0 2px 2px;
  color: var(--st-ink-3);
  font-size: 0.68rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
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
  height: 28px;
  padding: 0 4px;
  border-radius: 8px;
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
  height: 30px;
  padding-inline: 10px;
  border-radius: 10px;
  font-size: 0.78rem;
}
.cc__rail-lang :deep(.ls__menu) {
  left: 0;
  right: 0;
  width: 100%;
}

/* ---- 侧栏功能列表：用浏览器原生滚动条，跟随全局样式（无箭头） ---- */
.cc__rail-nav {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 4px;
  min-height: 0;
  margin-right: -2px;
  padding: 2px 2px 2px 2px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.cc__rail-item {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 9px;
  min-height: 36px;
  padding: 0 10px;
  border-radius: 999px;
  color: var(--st-ink-2);
  font-size: 0.82rem;
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease), transform var(--st-t-fast) var(--st-ease);
}
.cc__rail-item:hover {
  color: var(--st-ink);
  background: var(--st-bg-soft);
}
.cc__rail-item:active {
  transform: scale(0.985);
}
.cc__rail-item--on,
.cc__rail-item--on:hover {
  color: var(--st-brand-ink);
  background: var(--st-brand);
  font-weight: 600;
  box-shadow: 0 6px 18px -12px color-mix(in srgb, var(--st-brand) 80%, transparent);
}
.cc__rail-ico {
  display: grid;
  place-items: center;
  flex: none;
  width: 20px;
  height: 20px;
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
  top: 12px;
  z-index: 40;
  flex: 0 0 auto;
  width: min(calc(100% - 2 * var(--st-gutter)), var(--st-max));
  margin-inline: auto;
}
.cc__top-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  min-height: 52px;
  padding: 0 16px;
  border: 1px solid var(--st-line);
  border-radius: 16px;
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
  width: 28px;
  height: 28px;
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
  font-size: 1.02rem;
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
  gap: 10px;
  max-width: 280px;
  padding: 4px 8px 4px 5px;
  border: 1px solid transparent;
  border-radius: 14px;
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
  width: 30px;
  height: 30px;
  overflow: hidden;
  border: 1px solid var(--st-line-2);
  border-radius: 50%;
  background: var(--st-bg-soft);
  color: var(--st-ink);
  font-size: 0.78rem;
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
  font-size: 0.8rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cc__user-mail {
  overflow: hidden;
  color: var(--st-ink-3);
  font-size: 0.7rem;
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
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease), transform var(--st-t-fast) var(--st-ease);
}
.cc__card-link:hover {
  color: var(--st-ink);
  background: var(--st-bg-soft);
  transform: translateX(2px);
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
.cc-page-enter-active { transition: opacity 260ms cubic-bezier(0.22, 1, 0.36, 1), transform 320ms cubic-bezier(0.22, 1, 0.36, 1); }
.cc-page-leave-active { transition: opacity 140ms ease-in, transform 160ms ease-in; }
.cc-page-enter-from { opacity: 0; transform: translateY(10px); }
.cc-page-leave-to { opacity: 0; transform: translateY(-6px); }
.cc-page--from-right.cc-page-enter-from { transform: translateX(26px); }
.cc-page--from-left.cc-page-enter-from { transform: translateX(-26px); }

@media (max-width: 1180px) {
  .cc { gap: 14px; padding-inline: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .cc__rail, .cc__rail-item, .cc__avatar, .cc__card-link, .cc__card-logout { transition: none; }
  .cc-pop-enter-active, .cc-pop-leave-active, .cc-page-enter-active, .cc-page-leave-active { transition: none; }
}
</style>
