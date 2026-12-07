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
      <!-- ============ 首屏：开局文字逐行升起 ============ -->
      <section class="hero" :class="{ 'is-open': opened }">
        <div class="hero__bg" aria-hidden="true"><AuroraBg /></div>
        <div class="st-shell hero__inner">
          <div class="hero__copy">
            <p class="hero__kicker"><span class="hero__mask"><span class="hero__mask-in">{{ c('home.heroKicker') }}</span></span></p>
            <h1 class="hero__title">
              <span class="hero__mask"><span class="hero__mask-in hero__name">{{ siteName }}</span></span>
              <span class="hero__mask"><span class="hero__mask-in hero__sub">{{ c('home.heroSubtitle') }}</span></span>
            </h1>
            <p class="hero__line"><span class="hero__mask"><span class="hero__mask-in">{{ c('home.heroDescription') }}</span></span></p>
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
            <dl class="hero__stats">
              <div><dt>3</dt><dd>{{ c('home.statProtocols') }}</dd></div>
              <div><dt>1</dt><dd>{{ c('home.statBill') }}</dd></div>
              <div><dt>0</dt><dd>{{ c('home.statAccounts') }}</dd></div>
            </dl>
          </div>
          <div class="hero__visual">
            <GlobeScene />
          </div>
        </div>
      </section>

      <!-- ============ 宣言：滚动进度点亮每个字 ============ -->
      <section ref="stateRef" class="state">
        <div class="state__sticky">
          <div class="st-shell">
            <p class="state__text" :aria-label="c('home.statement')">
              <span
                v-for="(ch, i) in statementChars"
                :key="i"
                class="state__ch"
                :style="{ opacity: charOpacity(i) }"
                aria-hidden="true"
              >{{ ch }}</span>
            </p>
          </div>
        </div>
      </section>

      <!-- ============ 痛点 ============ -->
      <section class="hc hc--pain">
        <div class="st-shell">
          <p class="hc__eyebrow">{{ c('home.painEyebrow') }}</p>
          <h2 class="hc__title"><SplitText :text="c('home.painTitle')" tag="span" /></h2>
          <div class="hc__grid hc__grid--4">
            <GlareHover v-for="p in pains" :key="p.title">
              <article class="card"><span class="card__dot"></span><h3>{{ p.title }}</h3><p>{{ p.desc }}</p></article>
            </GlareHover>
          </div>
        </div>
      </section>

      <!-- ============ 核心能力 ============ -->
      <section class="hc hc--caps">
        <div class="st-shell">
          <p class="hc__eyebrow">{{ c('home.solutionsTitle') }}</p>
          <h2 class="hc__title"><SplitText :text="c('home.solutionsSubtitle')" tag="span" /></h2>
          <div class="hc__grid hc__grid--3">
            <StarBorder v-for="(item, i) in caps" :key="item.title" :duration="6 + i * 1.4">
              <article class="card card--feature">
                <span class="card__icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><path :d="item.path" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                </span>
                <h3>{{ item.title }}</h3><p>{{ item.desc }}</p>
              </article>
            </StarBorder>
          </div>
        </div>
      </section>

      <!-- ============ 对比 ============ -->
      <section class="hc hc--compare">
        <div class="st-shell">
          <p class="hc__eyebrow">{{ c('home.compareEyebrow') }}</p>
          <h2 class="hc__title"><SplitText :text="c('home.compareTitle')" tag="span" /></h2>
          <div class="cmp">
            <div class="cmp__row cmp__row--head"><span></span><span>{{ c('home.compareOfficial') }}</span><span class="cmp__us">{{ c('home.compareUs') }}</span></div>
            <div v-for="row in compare" :key="row.feature" class="cmp__row">
              <span class="cmp__feat">{{ row.feature }}</span>
              <span :data-label="c('home.compareOfficial')">{{ row.official }}</span>
              <span class="cmp__us" :data-label="c('home.compareUs')">{{ row.us }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- ============ 常见问题 ============ -->
      <section class="hc hc--faq">
        <div class="st-shell">
          <p class="hc__eyebrow">{{ c('home.faqEyebrow') }}</p>
          <h2 class="hc__title"><SplitText :text="c('home.faqTitle')" tag="span" /></h2>
          <div class="faq">
            <details v-for="(item, i) in faqs" :key="item.q" class="faq__item" :open="i === 0">
              <summary>{{ item.q }}</summary>
              <p>{{ item.a }}</p>
            </details>
          </div>
        </div>
      </section>

      <!-- ============ 收尾：CTA 与镂空字标合成一块，滚动时字标被渐变填满 ============ -->
      <section ref="finRef" class="fin" :style="{ '--fin-p': String(finProgress) }">
        <div class="st-shell fin__inner">
          <div class="fin__meta">
            <span>{{ c('home.finEyebrow') }}</span>
            <span class="st-num">SUB2API</span>
          </div>
          <h2 class="fin__title"><SplitText :text="c('home.ctaTitle')" tag="span" /></h2>
          <p class="fin__line">{{ c('home.ctaDescription') }}</p>
          <div class="fin__actions">
            <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">
              {{ isAuthenticated ? c('home.ctaConsole') : c('home.ctaButton') }}
            </router-link>
            <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
          </div>
        </div>
        <div class="fin__mark-wrap" aria-hidden="true">
          <span class="fin__mark fin__mark--stroke">{{ siteName }}</span>
          <span class="fin__mark fin__mark--fill">{{ siteName }}</span>
        </div>
      </section>
    </div>
  </UserShell>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useAppStore, useAuthStore } from '@/stores'
import UserShell from '@/theme/components/shell/UserShell.vue'
import { useUserPalette } from '@/theme/components/shell/userPalette'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { useSmoothScroll } from '@/theme/composables/useSmoothScroll'
import { sanitizeUrl } from '@/utils/url'
import DOMPurify from 'dompurify'
import AuroraBg from './home/fx/AuroraBg.vue'
import SplitText from './home/fx/SplitText.vue'
import StarBorder from './home/fx/StarBorder.vue'
import GlareHover from './home/fx/GlareHover.vue'
const GlobeScene = defineAsyncComponent(() => import('./home/fx/GlobeScene.vue'))
import './home/home.css'

useUserPalette()
useSmoothScroll()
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

/* ---------- 开局文字：挂载后放开遮罩，逐行升起 ---------- */
const opened = ref(false)

/* ---------- 滚动点亮宣言 ---------- */
const stateRef = ref<HTMLElement | null>(null)
const progress = ref(0)
const finRef = ref<HTMLElement | null>(null)
const finProgress = ref(0)
const statement = computed(() => c('home.statement'))
const statementChars = computed(() => [...statement.value])
let frame = 0

/** 每个字的亮度由滚动进度决定：读到哪个字，哪个字亮起来 */
function charOpacity(index: number): number {
  const total = statementChars.value.length || 1
  const lead = progress.value * (total + 8) - index
  return Math.min(1, Math.max(0.16, lead / 6))
}

function updateProgress(): void {
  frame = 0
  const el = stateRef.value
  if (el) {
    const rect = el.getBoundingClientRect()
    const travel = rect.height - window.innerHeight
    progress.value = travel <= 0 ? 1 : Math.min(1, Math.max(0, -rect.top / travel))
  }
  // 收尾字标：进入视口后由左往右被渐变填满
  const fin = finRef.value
  if (fin) {
    const r = fin.getBoundingClientRect()
    const vh = window.innerHeight || 1
    finProgress.value = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.85)))
  }
}

function onScroll(): void {
  if (!frame) frame = requestAnimationFrame(updateProgress)
}

const pains = computed(() => [
  { title: c('home.pain1t'), desc: c('home.pain1d') },
  { title: c('home.pain2t'), desc: c('home.pain2d') },
  { title: c('home.pain3t'), desc: c('home.pain3d') },
  { title: c('home.pain4t'), desc: c('home.pain4d') },
])

const caps = computed(() => [
  { title: c('home.cap1t'), desc: c('home.cap1d'), path: 'M15 7a4 4 0 1 0-3.5 3.97L9 13.5H7v2H5v2H3v-3l6.03-6.03A4 4 0 0 1 15 7Z' },
  { title: c('home.cap2t'), desc: c('home.cap2d'), path: 'M4 8h12l-3-3m7 11H8l3 3' },
  { title: c('home.cap3t'), desc: c('home.cap3d'), path: 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3Zm-2.5 9 2 2 4-4' },
  { title: c('home.cap4t'), desc: c('home.cap4d'), path: 'M4 19V11m5 8V6m5 13v-6m5 6H3' },
  { title: c('home.cap5t'), desc: c('home.cap5d'), path: 'M12 3l8 4.5-8 4.5-8-4.5L12 3Zm8 9-8 4.5L4 12m16 4.5-8 4.5-8-4.5' },
  { title: c('home.cap6t'), desc: c('home.cap6d'), path: 'M9 15a4 4 0 0 0 5.66 0l2.83-2.83a4 4 0 1 0-5.66-5.66L10.5 8m4.5 1a4 4 0 0 0-5.66 0L6.5 11.8a4 4 0 1 0 5.66 5.66L13.5 16' },
])

const compare = computed(() => [
  { feature: c('home.cmp1f'), official: c('home.cmp1o'), us: c('home.cmp1u') },
  { feature: c('home.cmp2f'), official: c('home.cmp2o'), us: c('home.cmp2u') },
  { feature: c('home.cmp3f'), official: c('home.cmp3o'), us: c('home.cmp3u') },
  { feature: c('home.cmp4f'), official: c('home.cmp4o'), us: c('home.cmp4u') },
  { feature: c('home.cmp5f'), official: c('home.cmp5o'), us: c('home.cmp5u') },
])

const faqs = computed(() => [
  { q: c('home.faq1q'), a: c('home.faq1a') },
  { q: c('home.faq2q'), a: c('home.faq2a') },
  { q: c('home.faq3q'), a: c('home.faq3a') },
  { q: c('home.faq4q'), a: c('home.faq4a') },
  { q: c('home.faq5q'), a: c('home.faq5a') },
])

onMounted(() => {
  if (!authStore.isAuthenticated) authStore.checkAuth?.()
  appStore.fetchPublicSettings()
  void nextTick(() => { requestAnimationFrame(() => { opened.value = true }) })
  updateProgress()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) finProgress.value = 1
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
})
</script>
