<template>
  <div v-if="hasHomeContent" class="st-root st-root--user-palette">
    <!-- 高度用 dvh：h-screen 写死 100vh，移动端地址栏收放时会比可视区高，底部被工具栏挡住 -->
    <iframe
      v-if="isHomeContentUrl"
      :src="homeContent.trim()"
      class="home-frame w-full border-0"
      title="home"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
      referrerpolicy="no-referrer"
    />
    <!-- 后台可配置富文本首页：与全站其它 Markdown 出口一致，先净化再注入 -->
    <div v-else v-html="homeContentHtml"></div>
  </div>

  <UserShell v-else>
    <div class="home">
      <!-- ============ 首屏：文案 + 产品预览，背景层随滚动淡出 ============ -->
      <section ref="heroRef" class="hero" :style="{ '--hero-p': String(heroProgress) }">
        <div class="hero__bg" aria-hidden="true">
          <span class="hero__glow hero__glow--a"></span>
          <span class="hero__glow hero__glow--b"></span>
          <span class="hero__glow hero__glow--c"></span>
          <span class="hero__mesh"></span>
        </div>

        <div class="st-shell hero__inner">
          <div class="hero__grid">
            <div class="hero__copy">
              <h1 class="hero__title">
                {{ c('home.heroTitle1') }}<br /><em>{{ c('home.heroTitle2') }}</em>
              </h1>
              <p class="hero__line">{{ c('home.heroLine') }}</p>
              <div class="hero__cta">
                <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">
                  {{ isAuthenticated ? c('home.ctaConsole') : c('home.ctaStart') }}
                </router-link>
                <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
              </div>
              <dl class="hero__stats">
                <div><dt>3</dt><dd>{{ c('home.statProtocols') }}</dd></div>
                <div><dt>0</dt><dd>{{ c('home.statCode') }}</dd></div>
                <div><dt>1</dt><dd>{{ c('home.statBill') }}</dd></div>
              </dl>
            </div>

            <div class="hero__art">
              <div class="hero__win">
                <div class="hero__win-bar"><i></i><i></i><i></i></div>
                <div v-for="(row, i) in heroRows" :key="i" class="hero__win-row" :style="{ '--d': i * 0.4 + 's' }">
                  <b :class="'hero__win-dot--' + row.dot"></b><s :style="{ width: row.w }"></s><em>{{ row.ms }}</em>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ============ 内容：厂商 → 四步 ============ -->
      <section class="hc hc--logos">
        <div class="st-shell">
          <p class="hc__cap">{{ c('home.logosCap') }}</p>
          <ul class="hc__logos">
            <li v-for="n in vendors" :key="n">{{ n }}</li>
          </ul>
        </div>
      </section>

      <section class="hc hc--steps">
        <div class="st-shell">
          <p class="hc__eyebrow">{{ c('home.stepsEyebrow') }}</p>
          <h2 class="hc__title">{{ c('home.stepsTitle') }}</h2>
          <ol class="hc__list">
            <li v-for="(s, i) in steps" :key="s.title" class="hc__step">
              <span class="hc__no" aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</span>
              <div class="hc__body">
                <h3>{{ s.title }}</h3>
                <p>{{ s.body }}</p>
              </div>
              <pre class="hc__code"><code>{{ s.code }}</code></pre>
            </li>
          </ol>
        </div>
      </section>

      <!-- ============ 底部：CTA + 嵌入式字标 ============ -->
      <section class="hc hc--cta">
        <div class="st-shell">
          <h2 class="hc__cta-title">{{ c('home.ctaHeadline') }}</h2>
          <p class="hc__cta-line">{{ c('home.ctaLine') }}</p>
          <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">{{ isAuthenticated ? c('home.ctaConsole') : c('home.ctaStart') }}</router-link>
        </div>
      </section>
      <footer class="hc-foot">
        <span class="hc-foot__mark" aria-hidden="true">{{ siteName }}</span>
      </footer>
    </div>
  </UserShell>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useAppStore, useAuthStore } from '@/stores'
import UserShell from '@/theme/components/shell/UserShell.vue'
import { useUserPalette } from '@/theme/components/shell/userPalette'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { sanitizeUrl } from '@/utils/url'
import DOMPurify from 'dompurify'
import './home.css'

useUserPalette()
const appStore = useAppStore()
const authStore = useAuthStore()
const { c } = useSimpleCopy()

const homeContent = computed(() => appStore.cachedPublicSettings?.home_content || '')
const homeContentHtml = computed(() => DOMPurify.sanitize(homeContent.value, { USE_PROFILES: { html: true } }))
const hasHomeContent = computed(() => homeContent.value.trim().length > 0)
// 自托管/内网场景常用 http 首页地址，这里不做协议限制；嵌入风险由 iframe sandbox 收敛
const isHomeContentUrl = computed(() => {
  const content = homeContent.value.trim()
  return content.startsWith('http://') || content.startsWith('https://')
})
const docUrl = computed(() => sanitizeUrl(appStore.cachedPublicSettings?.doc_url || appStore.docUrl || '', { allowRelative: true }))
const isAuthenticated = computed(() => authStore.isAuthenticated)
const consoleTarget = computed(() => appStore.backendModeEnabled && authStore.isAdmin ? '/admin/dashboard' : '/dashboard')
const primaryTarget = computed(() => isAuthenticated.value ? consoleTarget.value : '/register')
const siteName = computed(() => appStore.siteName || 'Sub2API')

const vendors = ['OpenAI', 'Anthropic', 'Google', 'DeepSeek', 'Qwen', 'xAI']
const heroRows = [
  { dot: 'b', w: '58%', ms: 'gpt-4.1' },
  { dot: 'g', w: '44%', ms: 'claude' },
  { dot: 'o', w: '52%', ms: 'gemini' },
  { dot: 'p', w: '38%', ms: 'deepseek' },
]
const steps = computed(() => [
  { title: c('home.u1t'), body: c('home.u1b'), code: 'from openai import OpenAI\n\nclient = OpenAI(\n    base_url="https://your-gateway/v1",\n    api_key="sk-***",\n)' },
  { title: c('home.u2t'), body: c('home.u2b'), code: 'sk-prod-****   quota ¥500   60/min\nsk-test-****   quota ¥50    30/min\nsk-personal-*  quota ¥20    10/min' },
  { title: c('home.u3t'), body: c('home.u3b'), code: 'channel A  OpenAI    128ms  ok\nchannel B  upstream  timeout → retry\nchannel C  takeover   96ms   ok' },
  { title: c('home.u4t'), body: c('home.u4b'), code: '2026-12-07  1,284,392 tokens   ¥310.20\n2026-12-06    918,274 tokens   ¥224.80\n2026-12-05    756,110 tokens   ¥186.10' },
])

/** 首屏滚动进度 0–1：驱动背景层淡出 */
const heroRef = ref<HTMLElement | null>(null)
const heroProgress = ref(0)
let frame = 0
function update(): void {
  frame = 0
  heroProgress.value = Math.min(1, Math.max(0, window.scrollY / Math.max(1, (heroRef.value?.offsetHeight || 600) * 0.75)))
}
function request(): void {
  if (!frame) frame = requestAnimationFrame(update)
}

onMounted(() => {
  if (!authStore.isAuthenticated) authStore.checkAuth?.()
  appStore.fetchPublicSettings()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  update()
  window.addEventListener('scroll', request, { passive: true })
  window.addEventListener('resize', request, { passive: true })
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  window.removeEventListener('scroll', request)
  window.removeEventListener('resize', request)
})
</script>
