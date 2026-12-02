<template>
  <div v-if="hasHomeContent" class="st-root st-root--user-palette">
    <!-- 高度用 dvh：h-screen 写死 100vh，移动端地址栏收放时会比可视区高，底部被工具栏挡住 -->
    <iframe v-if="isHomeContentUrl" :src="homeContent.trim()" class="home-frame w-full border-0" title="home" />
    <div v-else v-html="homeContent"></div>
  </div>

  <UserShell v-else-if="compactHomeEnabled">
    <section class="st-section">
      <div class="st-shell compact" data-testid="compact-home">
        <img v-if="siteLogo" :src="siteLogo" alt="" class="compact__logo" />
        <h1 class="st-display-1 compact__t">{{ siteName }}</h1>
        <div class="compact__a">
          <router-link :to="compactTarget" class="st-btn st-btn--primary st-btn--lg">
            {{ isAuthenticated ? c('home.ctaConsole') : c('home.signIn') }}
          </router-link>
          <router-link v-if="showModelPlazaEntry" to="/model-plaza" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.models') }}</router-link>
        </div>
      </div>
    </section>
  </UserShell>

  <UserShell v-else :show-footer="false">
    <!-- ============ HERO：自带顶部栏，占满一屏 ============ -->
    <section class="hero terminal-container">
      <div class="hero__bg" aria-hidden="true">
        <span class="hero__glow hero__glow--a"></span>
        <span class="hero__glow hero__glow--b"></span>
        <span class="hero__mesh"></span>
      </div>

      <div class="st-shell hero__inner">
        <div class="hero__grid">
          <div class="hero__copy">
            <h1 class="hero__title st-reveal" style="--i: 1">
              {{ c('home.heroTitle1') }}<br /><em>{{ c('home.heroTitle2') }}</em>
            </h1>
            <p class="hero__line st-reveal" style="--i: 2">{{ c('home.heroLine') }}</p>
            <div class="hero__cta st-reveal" style="--i: 4">
              <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">
                {{ isAuthenticated ? c('home.ctaConsole') : c('home.ctaStart') }}
              </router-link>
              <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
              <router-link v-if="showModelPlazaEntry" to="/model-plaza" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.models') }}</router-link>
            </div>
            <dl class="hero__stats st-reveal" style="--i: 5">
              <div><dt>3</dt><dd>{{ c('home.statProtocols') }}</dd></div>
              <div><dt>0</dt><dd>{{ c('home.statCode') }}</dd></div>
              <div><dt>1</dt><dd>{{ c('home.statBill') }}</dd></div>
            </dl>
          </div>

          <div class="hero__art">
            <TerminalArt />
          </div>
        </div>
      </div>

    </section>
  </UserShell>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useAppStore, useAuthStore } from '@/stores'
import UserShell from '@/theme/components/shell/UserShell.vue'
import { useUserPalette } from '@/theme/components/shell/userPalette'
import TerminalArt from '@/theme/components/shell/art/TerminalArt.vue'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { sanitizeUrl } from '@/utils/url'
import { FeatureFlags, isFeatureFlagEnabled } from '@/utils/featureFlags'

useUserPalette()
const appStore = useAppStore()
const authStore = useAuthStore()
const { c } = useSimpleCopy()

const homeContent = computed(() => appStore.cachedPublicSettings?.home_content || '')
const hasHomeContent = computed(() => homeContent.value.trim().length > 0)
const isHomeContentUrl = computed(() => {
  const content = homeContent.value.trim()
  return content.startsWith('http://') || content.startsWith('https://')
})
const docUrl = computed(() => sanitizeUrl(appStore.cachedPublicSettings?.doc_url || appStore.docUrl || '', { allowRelative: true }))
const isAuthenticated = computed(() => authStore.isAuthenticated)
const isAdmin = computed(() => authStore.isAdmin)
const siteName = computed(() => appStore.cachedPublicSettings?.site_name || appStore.siteName || 'Sub2API')
const siteLogo = computed(() => sanitizeUrl(appStore.cachedPublicSettings?.site_logo || appStore.siteLogo || '/logo.svg', { allowRelative: true, allowDataUrl: true }))
const compactHomeEnabled = computed(
  () => !hasHomeContent.value && appStore.cachedPublicSettings?.compact_home_enabled === true,
)
const primaryTarget = computed(() => (isAuthenticated.value ? (isAdmin.value ? '/admin/dashboard' : '/dashboard') : '/register'))
const compactTarget = computed(() => (isAuthenticated.value ? (isAdmin.value ? '/admin/dashboard' : '/dashboard') : '/login'))
const modelPlazaEnabled = computed(() => isFeatureFlagEnabled(FeatureFlags.modelPlaza))
const showModelPlazaEntry = computed(
  () => modelPlazaEnabled.value && (isAuthenticated.value || appStore.cachedPublicSettings?.model_plaza_require_auth !== true),
)

onMounted(() => {
  if (!authStore.isAuthenticated || authStore.isAdmin) authStore.checkAuth?.()
  if (!authStore.isAdmin) appStore.fetchPublicSettings?.()
})

</script>

<style scoped>
/* ---------- hero ---------- */
/* 自定义首页内容为 URL 时：iframe 高度跟随动态视口，不留 100vh 的口径差 */
.home-frame {
  display: block;
  height: 100dvh;
  min-height: 480px;
}

.hero {
  position: relative;
  display: flex;
  align-items: center;
  /* 一屏刚好填满：padding 算进高度，dvh 跟随移动端地址栏 */
  box-sizing: border-box;
  min-height: calc(100vh - 61px);
  min-height: calc(100dvh - 61px);
  padding-block: clamp(24px, 3vw, 44px) clamp(24px, 4vw, 48px);
  /* 允许背景层向上覆盖到导航栏后面 */
  overflow: visible;
}
.hero__inner { width: 100%; display: flex; flex-direction: column; justify-content: center; }

/* 背景：冷光 + 网格 */
.hero__bg { position: absolute; inset: -60px 0 0 0; pointer-events: none; z-index: 0; }
.hero__glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.75;
  animation: hero-drift 22s var(--st-ease) infinite alternate;
}
@keyframes hero-drift {
  from { transform: translate3d(0, 0, 0) scale(1); }
  to { transform: translate3d(-3%, 4%, 0) scale(1.08); }
}
@media (prefers-reduced-motion: reduce) { .hero__glow { animation: none; } }
/* 顶部再多铺一点，避免导航栏背后出现断层 */
.hero__bg::after {
  content: '';
  position: absolute;
  inset: 0 0 auto 0;
  height: 220px;
  background: linear-gradient(to bottom, color-mix(in srgb, var(--st-bg) 0%, transparent), transparent);
}
.hero__glow--a { width: 900px; height: 620px; right: -160px; top: -260px; background: var(--st-brand-soft); }
.hero__glow--b { width: 760px; height: 520px; left: -220px; top: 30%; background: color-mix(in srgb, var(--st-brand) 9%, transparent); }
.hero__mesh {
  position: absolute; inset: 0;
  background-image:
    linear-gradient(to right, var(--st-line) 1px, transparent 1px),
    linear-gradient(to bottom, var(--st-line) 1px, transparent 1px);
  background-size: 88px 88px;
  mask-image: radial-gradient(ellipse 78% 62% at 50% 0%, #000 12%, transparent 72%);
  -webkit-mask-image: radial-gradient(ellipse 78% 62% at 50% 0%, #000 12%, transparent 72%);
  opacity: 0.7;
}

.hero__grid { position: relative; z-index: 1; flex: 1; display: grid; grid-template-columns: 1fr; gap: clamp(32px, 4vw, 52px); align-items: center; padding-block: clamp(20px, 3vw, 40px); }
/* 主标题 */
.hero__title {
  margin: 0;
  font-family: var(--st-font-display);
  font-size: clamp(2.9rem, 5.4vw, 4.6rem);
  font-weight: 600;
  line-height: 0.98;
  letter-spacing: -0.045em;
  color: var(--st-ink);
}
.hero__title em {
  font-style: normal;
  display: inline-block;
  white-space: nowrap;
  color: var(--st-brand-text);
}
.hero__line {
  margin: 20px 0 0;
  font-size: clamp(1rem, 1.15vw, 1.1rem);
  line-height: 1.6;
  color: var(--st-ink-2);
  letter-spacing: -0.01em;
}
.hero__cta { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 26px; }

/* 首屏数据条：补足信息密度 */
.hero__stats { display: flex; flex-wrap: wrap; gap: 28px; margin: 34px 0 0; padding-top: 22px; border-top: 1px solid var(--st-line); }
.hero__stats div { display: flex; align-items: baseline; gap: 8px; }
.hero__stats dt { font-family: var(--st-font-display); font-size: 1.5rem; font-weight: 600; letter-spacing: -0.04em; color: var(--st-ink); line-height: 1; }
.hero__stats dd { margin: 0; font-size: 0.8rem; color: var(--st-ink-3); }

.hero__art {
  position: relative;
  min-width: 0;
  width: 106%;
  margin-right: -6%;
  animation: hero-float 9s var(--st-ease) infinite;
  will-change: transform;
}
@keyframes hero-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-8px); }
}
@media (prefers-reduced-motion: reduce) { .hero__art { animation: none; } }

/* ---------- 移动端（放在最后，确保覆盖基础规则） ---------- */
@media (max-width: 899px) {
  .hero__art { width: 100%; margin-right: 0; }
  .hero {
    min-height: auto;
    display: block;
    padding-block: clamp(20px, 5vw, 32px) clamp(24px, 6vw, 40px);
  }
  .hero__grid { padding-block: 0; }
}

.compact { display: flex; flex-direction: column; align-items: flex-start; gap: 18px; padding-block: clamp(64px, 12vw, 140px); }
.compact__logo { width: 44px; height: 44px; object-fit: contain; }
.compact__t { margin: 0; }
.compact__a { display: flex; flex-wrap: wrap; gap: 10px; }

@media (min-width: 900px) {
  .hero__grid { grid-template-columns: 0.72fr 1.28fr; gap: clamp(8px, 1.5vw, 24px); }
}
</style>
