<template>
  <div v-if="hasHomeContent" class="st-root st-root--user-palette">
    <iframe
      v-if="isHomeContentUrl"
      :src="homeContent.trim()"
      class="home-frame w-full border-0"
      title="home"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
      referrerpolicy="no-referrer"
    />
    <div v-else v-html="homeContentHtml"></div>
  </div>

  <UserShell v-else>
    <div class="home">
      <!-- ============ Hero ============ -->
      <section class="hero">
        <div class="hero__bg" aria-hidden="true"><AuroraBg /></div>
        <div class="st-shell hero__inner">
          <p class="hero__kicker">{{ c('home.heroKicker') }}</p>
          <h1 class="hero__title">
            <SplitText :text="siteName" tag="span" class="hero__name" />
            <SplitText :text="c('home.heroSubtitle')" tag="span" :delay="260" class="hero__sub" />
          </h1>
          <p class="hero__line">{{ c('home.heroDescription') }}</p>
          <div class="hero__cta">
            <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">
              {{ isAuthenticated ? c('home.ctaConsole') : c('home.heroGetStarted') }}
              <span class="hero__arrow" aria-hidden="true">→</span>
            </router-link>
            <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
          </div>
          <ul class="hero__tags">
            <li v-for="t in tags" :key="t">{{ t }}</li>
          </ul>
        </div>
        <div class="st-shell hero__terminal-wrap">
          <StarBorder :duration="7">
            <div class="term">
              <div class="term__bar"><i></i><i></i><i></i><span>terminal</span></div>
              <div class="term__body">
                <div v-for="(ln, i) in termLines" :key="i" class="term__ln" :class="{ 'term__ln--on': termStep > i }">
                  <span class="term__prompt">$</span><span v-html="ln"></span>
                </div>
                <div class="term__ln"><span class="term__prompt">$</span><span class="term__cursor" aria-hidden="true"></span></div>
              </div>
            </div>
          </StarBorder>
        </div>
      </section>

      <!-- ============ 痛点 ============ -->
      <section class="hc hc--pain">
        <div class="st-shell">
          <h2 class="hc__title"><SplitText :text="c('home.painTitle')" tag="span" /></h2>
          <div class="hc__grid hc__grid--4">
            <GlareHover v-for="p in pains" :key="p.title">
              <article class="card"><span class="card__dot"></span><h3>{{ p.title }}</h3><p>{{ p.desc }}</p></article>
            </GlareHover>
          </div>
        </div>
      </section>

      <!-- ============ 功能 ============ -->
      <section class="hc hc--features">
        <div class="st-shell">
          <p class="hc__eyebrow">{{ c('home.solutionsTitle') }}</p>
          <h2 class="hc__title"><SplitText :text="c('home.solutionsSubtitle')" tag="span" /></h2>
          <div class="hc__grid hc__grid--3">
            <StarBorder v-for="(f, i) in features" :key="f.title" :duration="6 + i * 1.5">
              <article class="card card--feature">
                <span class="card__icon" :class="'card__icon--' + i" aria-hidden="true">
                  <svg v-if="i === 0" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="12" rx="2" stroke="currentColor" stroke-width="1.6" /><path d="M7 8h4M7 11h7M8 20h8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
                  <svg v-else-if="i === 1" viewBox="0 0 24 24" fill="none"><circle cx="9" cy="8" r="3" stroke="currentColor" stroke-width="1.6" /><circle cx="16" cy="9" r="2.4" stroke="currentColor" stroke-width="1.6" /><path d="M3.5 19c.6-3 2.8-5 5.5-5s4.9 2 5.5 5M14.5 14.5c2.3.2 4.2 1.9 5 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
                  <svg v-else viewBox="0 0 24 24" fill="none"><path d="M4 18V10m5 8V6m5 12v-5m5 5H3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
                </span>
                <h3>{{ f.title }}</h3><p>{{ f.desc }}</p>
              </article>
            </StarBorder>
          </div>
        </div>
      </section>

      <!-- ============ 对比 ============ -->
      <section class="hc hc--compare">
        <div class="st-shell">
          <h2 class="hc__title"><SplitText :text="c('home.compareTitle')" tag="span" /></h2>
          <div class="cmp">
            <div class="cmp__row cmp__row--head"><span></span><span>{{ c('home.compareOfficial') }}</span><span class="cmp__us">{{ c('home.compareUs') }}</span></div>
            <div v-for="row in compare" :key="row.feature" class="cmp__row">
              <span class="cmp__feat">{{ row.feature }}</span><span>{{ row.official }}</span><span class="cmp__us">{{ row.us }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- ============ 支持的模型 ============ -->
      <section class="hc hc--providers">
        <div class="st-shell">
          <h2 class="hc__title hc__title--sm"><SplitText :text="c('home.providersTitle')" tag="span" /></h2>
          <p class="hc__line">{{ c('home.providersDescription') }}</p>
          <ul class="prov">
            <li v-for="p in providers" :key="p.name" class="prov__item" :class="{ 'prov__item--soon': !p.on }">
              <span class="prov__logo" :style="{ background: p.color }">{{ p.name[0] }}</span>
              <span class="prov__name">{{ p.name }}</span>
              <span class="prov__badge">{{ p.on ? c('home.providersSupported') : c('home.providersSoon') }}</span>
            </li>
          </ul>
        </div>
      </section>

      <!-- ============ CTA + 页脚 ============ -->
      <section class="hc hc--cta">
        <div class="st-shell">
          <h2 class="hc__title"><SplitText :text="c('home.ctaTitle')" tag="span" /></h2>
          <p class="hc__line">{{ c('home.ctaDescription') }}</p>
          <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg hc__btn">{{ isAuthenticated ? c('home.ctaConsole') : c('home.ctaButton') }}</router-link>
        </div>
      </section>
      <footer class="home-foot">
        <span class="home-foot__mark" aria-hidden="true">{{ siteName }}</span>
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
import AuroraBg from './home/fx/AuroraBg.vue'
import SplitText from './home/fx/SplitText.vue'
import StarBorder from './home/fx/StarBorder.vue'
import GlareHover from './home/fx/GlareHover.vue'
import './home/home.css'

useUserPalette()
const appStore = useAppStore()
const authStore = useAuthStore()
const { c } = useSimpleCopy()

const homeContent = computed(() => appStore.cachedPublicSettings?.home_content || '')
const homeContentHtml = computed(() => DOMPurify.sanitize(homeContent.value, { USE_PROFILES: { html: true } }))
const hasHomeContent = computed(() => homeContent.value.trim().length > 0)
const isHomeContentUrl = computed(() => {
  const content = homeContent.value.trim()
  return content.startsWith('http://') || content.startsWith('https://')
})
const docUrl = computed(() => sanitizeUrl(appStore.cachedPublicSettings?.doc_url || appStore.docUrl || '', { allowRelative: true }))
const isAuthenticated = computed(() => authStore.isAuthenticated)
const consoleTarget = computed(() => appStore.backendModeEnabled && authStore.isAdmin ? '/admin/dashboard' : '/dashboard')
const primaryTarget = computed(() => isAuthenticated.value ? consoleTarget.value : '/register')
const siteName = computed(() => appStore.siteName || 'Sub2API')

const tags = computed(() => [c('home.tagSubscription'), c('home.tagSticky'), c('home.tagBilling')])
const pains = computed(() => [
  { title: c('home.pain1t'), desc: c('home.pain1d') },
  { title: c('home.pain2t'), desc: c('home.pain2d') },
  { title: c('home.pain3t'), desc: c('home.pain3d') },
  { title: c('home.pain4t'), desc: c('home.pain4d') },
])
const features = computed(() => [
  { title: c('home.feat1t'), desc: c('home.feat1d') },
  { title: c('home.feat2t'), desc: c('home.feat2d') },
  { title: c('home.feat3t'), desc: c('home.feat3d') },
])
const compare = computed(() => [
  { feature: c('home.cmp1f'), official: c('home.cmp1o'), us: c('home.cmp1u') },
  { feature: c('home.cmp2f'), official: c('home.cmp2o'), us: c('home.cmp2u') },
  { feature: c('home.cmp3f'), official: c('home.cmp3o'), us: c('home.cmp3u') },
  { feature: c('home.cmp4f'), official: c('home.cmp4o'), us: c('home.cmp4u') },
  { feature: c('home.cmp5f'), official: c('home.cmp5o'), us: c('home.cmp5u') },
])
const providers = [
  { name: 'Claude', color: '#d97757', on: true },
  { name: 'Gemini', color: '#4285f4', on: true },
  { name: 'GPT', color: '#10a37f', on: true },
  { name: 'Antigravity', color: '#8b5cf6', on: false },
]

/** 终端逐行打出 */
const termLines = [
  '<b>curl</b> -X POST /v1/messages',
  '<i># Routing to upstream...</i>',
  '<u>200 OK</u> { "content": "Hello!" }',
]
const termStep = ref(0)
let termTimer = 0

onMounted(() => {
  if (!authStore.isAuthenticated) authStore.checkAuth?.()
  appStore.fetchPublicSettings()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { termStep.value = termLines.length; return }
  // 逐行打出后停留一会儿，再整段重播：循环太短会显得一直在闪
  termTimer = window.setInterval(() => { termStep.value = (termStep.value + 1) % (termLines.length + 6) }, 1100)
})
onBeforeUnmount(() => clearInterval(termTimer))
</script>
