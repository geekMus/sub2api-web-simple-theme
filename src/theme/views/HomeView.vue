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

      <!-- ============ 快速开始：改一行接入（协议级，与具体站点无关） ============ -->
      <section class="hc hc--quickstart">
        <div class="st-shell">
          <p class="hc__eyebrow">{{ c('home.qsEyebrow') }}</p>
          <h2 class="hc__title"><SplitText :text="c('home.qsTitle')" tag="span" /></h2>
          <p class="hc__line">{{ c('home.qsLine') }}</p>
          <div class="qs">
            <div class="qs__tabs" role="tablist">
              <button
                v-for="(tab, i) in qsTabs"
                :key="tab.key"
                class="qs__tab"
                :class="{ 'qs__tab--on': qsActive === i }"
                type="button"
                role="tab"
                :aria-selected="qsActive === i"
                @click="qsActive = i"
              >{{ tab.label }}</button>
            </div>
            <div class="qs__code">
              <div class="qs__code-bar"><i></i><i></i><i></i></div>
              <pre><code>{{ qsTabs[qsActive].code }}</code></pre>
            </div>
            <p class="qs__note">{{ c('home.qsNote') }}</p>
          </div>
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

      <!-- ============ 核心能力：网关机制，与站点接入的模型无关 ============ -->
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
          <h2 class="hc__title"><SplitText :text="c('home.compareTitle')" tag="span" /></h2>
          <div class="cmp">
            <div class="cmp__row cmp__row--head"><span></span><span>{{ c('home.compareOfficial') }}</span><span class="cmp__us">{{ c('home.compareUs') }}</span></div>
            <div v-for="row in compare" :key="row.feature" class="cmp__row">
              <span class="cmp__feat">{{ row.feature }}</span><span>{{ row.official }}</span><span class="cmp__us">{{ row.us }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- ============ 常见问题 ============ -->
      <section class="hc hc--faq">
        <div class="st-shell">
          <h2 class="hc__title"><SplitText :text="c('home.faqTitle')" tag="span" /></h2>
          <div class="faq">
            <details v-for="(item, i) in faqs" :key="item.q" class="faq__item" :open="i === 0">
              <summary>{{ item.q }}</summary>
              <p>{{ item.a }}</p>
            </details>
          </div>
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

/** 快速开始：三套官方协议的调用示例，base_url 用占位符，不绑定具体域名 */
const qsActive = ref(0)
const qsTabs = [
  {
    key: 'openai',
    label: 'OpenAI SDK',
    code: [
      'from openai import OpenAI',
      '',
      'client = OpenAI(',
      '    base_url="https://your-gateway/v1",',
      '    api_key="sk-***",',
      ')',
      '',
      'client.chat.completions.create(',
      '    model="your-model",',
      '    messages=[{"role": "user", "content": "Hello"}],',
      ')',
    ].join('\n'),
  },
  {
    key: 'anthropic',
    label: 'Anthropic SDK',
    code: [
      'from anthropic import Anthropic',
      '',
      'client = Anthropic(',
      '    base_url="https://your-gateway",',
      '    api_key="sk-***",',
      ')',
      '',
      'client.messages.create(',
      '    model="your-model",',
      '    max_tokens=256,',
      '    messages=[{"role": "user", "content": "Hello"}],',
      ')',
    ].join('\n'),
  },
  {
    key: 'curl',
    label: 'cURL',
    code: [
      'curl https://your-gateway/v1/messages \\',
      '  -H "x-api-key: sk-***" \\',
      '  -H "content-type: application/json" \\',
      '  -d \'{',
      '    "model": "your-model",',
      '    "max_tokens": 256,',
      '    "messages": [{"role": "user", "content": "Hello"}]',
      '  }\'',
    ].join('\n'),
  },
]

const pains = computed(() => [
  { title: c('home.pain1t'), desc: c('home.pain1d') },
  { title: c('home.pain2t'), desc: c('home.pain2d') },
  { title: c('home.pain3t'), desc: c('home.pain3d') },
  { title: c('home.pain4t'), desc: c('home.pain4d') },
])

/** 核心能力：只描述网关本身的机制，不涉及具体接了哪些模型 */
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
  termTimer = window.setInterval(() => { termStep.value = (termStep.value + 1) % (termLines.length + 6) }, 1100)
})
onBeforeUnmount(() => clearInterval(termTimer))
</script>
