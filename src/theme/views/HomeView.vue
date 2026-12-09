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
      <section ref="heroRef" class="hero">
        <div class="hero__bg" aria-hidden="true"><GridBg /></div>
        <div class="st-shell hero__inner">
          <!-- 左：主张（kicker / 主标题 / 副标题 / 说明 / 按钮）；右：事实清单 -->
          <div class="hero__lead">
            <!-- 只有主标题与副标题做逐字升起；kicker 与说明文字静态呈现，避免整屏都在动 -->
            <p class="hero__kicker">{{ c('home.heroKicker') }}</p>
            <h1 class="hero__title">
              <span class="hero__name"><SplitText :text="siteName" tag="span" /></span>
              <span class="hero__sub"><SplitText :text="c('home.heroSubtitle')" tag="span" :delay="140" /></span>
            </h1>
            <p class="hero__line">{{ c('home.heroDescription') }}</p>
            <div class="hero__cta">
              <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">
                {{ isAuthenticated ? c('home.ctaConsole') : c('home.heroGetStarted') }}
              </router-link>
              <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
            </div>
          </div>
          <!-- 右侧竖排事实清单：编号 + 数字 + 说明，靠分隔线分组 -->
          <dl class="hero__facts">
            <div v-for="(f, i) in facts" :key="f.label" class="hero__fact">
              <dt class="hero__fact-num">{{ f.num }}</dt>
              <dd class="hero__fact-label">
                <span class="hero__fact-idx">{{ String(i + 1).padStart(2, '0') }}</span>
                {{ f.label }}
              </dd>
            </div>
          </dl>
        </div>
        <!-- 下滑提示：圆形描边按钮 + 向下箭头，点击滚到下一区块 -->
        <button type="button" class="hero__scroll" :aria-label="c('home.scrollHint')" @click="scrollToNext">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 5v14m0 0-6-6m6 6 6-6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </section>

      <!-- ============ 痛点 ============ -->
      <section class="hc hc--pain">
        <div class="st-shell pain">
          <div class="pain__head">
            <p class="hc__eyebrow">{{ c('home.painEyebrow') }}</p>
            <h2 class="hc__title"><SplitText :text="c('home.painTitle')" tag="span" /></h2>
          </div>
          <ol class="pain__list">
            <li v-for="(p, i) in pains" :key="p.title" class="pain__item">
              <span class="pain__num" aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</span>
              <div class="pain__body">
                <h3>{{ p.title }}</h3>
                <p>{{ p.desc }}</p>
              </div>
            </li>
          </ol>
        </div>
      </section>

      <!-- ============ 我们帮你解决 ============ -->
      <section class="hc hc--caps">
        <div class="st-shell">
          <p class="hc__eyebrow">{{ c('home.solutionsTitle') }}</p>
          <h2 class="hc__title"><SplitText :text="c('home.solutionsSubtitle')" tag="span" /></h2>
          <div class="bento">
            <!-- 主卡：统一鉴权，占左侧大方块 -->
            <StarBorder class="bento__lead" :duration="7">
              <article class="bento__lead-card">
                <span class="card__icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><path :d="caps[0].path" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                </span>
                <h3>{{ caps[0].title }}</h3>
                <p>{{ caps[0].desc }}</p>
                <ul class="bento__lead-points">
                  <li v-for="pt in capPoints" :key="pt">{{ pt }}</li>
                </ul>
              </article>
            </StarBorder>
            <!-- 右侧：其余能力紧凑成行，一屏内看完 -->
            <ul class="bento__list">
              <li v-for="item in caps.slice(1)" :key="item.title" class="bento__row">
                <span class="bento__row-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none"><path :d="item.path" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
                </span>
                <div>
                  <h3>{{ item.title }}</h3>
                  <p>{{ item.desc }}</p>
                </div>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <!-- ============ 对比 ============ -->
      <section class="hc hc--compare">
        <div class="st-shell">
          <p class="hc__eyebrow">{{ c('home.compareEyebrow') }}</p>
          <h2 class="hc__title"><SplitText :text="c('home.compareTitle')" tag="span" /></h2>
          <div class="cmp">
            <article class="cmp__col cmp__col--them">
              <h3 class="cmp__name">{{ c('home.compareOfficial') }}</h3>
              <ul class="cmp__list">
                <li v-for="row in compare" :key="row.feature">
                  <span class="cmp__feat">{{ row.feature }}</span>
                  <span class="cmp__val">{{ row.official }}</span>
                </li>
              </ul>
            </article>
            <article class="cmp__col cmp__col--us">
              <h3 class="cmp__name">{{ c('home.compareUs') }}</h3>
              <ul class="cmp__list">
                <li v-for="row in compare" :key="row.feature">
                  <span class="cmp__feat">{{ row.feature }}</span>
                  <span class="cmp__val">{{ row.us }}</span>
                </li>
              </ul>
            </article>
          </div>
        </div>
      </section>

      <!-- ============ 收尾：标题 + 三步 + 按钮，底部留版权 ============ -->
      <section class="fin">
        <div class="st-shell fin__inner">
          <div class="fin__panel">
          <div class="fin__head">
            <p class="fin__eyebrow">{{ c('home.ctaEyebrow') }}</p>
            <h2 class="fin__title"><SplitText :text="c('home.ctaTitle')" tag="span" /></h2>
            <p class="fin__line">{{ c('home.ctaDescription') }}</p>
          </div>

          <!-- 30 秒可视化：三步时间线 + 进度条，比纯文字更能表达「30 秒」 -->
          <ol ref="stepsRef" class="steps" :class="{ 'is-in': stepsIn }">
            <li v-for="(s, i) in steps" :key="s.t" class="steps__item" :style="{ '--i': i }">
              <span class="steps__dot" aria-hidden="true">{{ i + 1 }}</span>
              <span class="steps__t">{{ s.t }}</span>
              <span class="steps__d">{{ s.d }}</span>
            </li>
          </ol>

          <div class="fin__actions">
            <router-link :to="primaryTarget" class="st-btn st-btn--primary st-btn--lg">
              {{ isAuthenticated ? c('home.ctaConsole') : c('home.heroGetStarted') }}
            </router-link>
            <a v-if="docUrl" :href="docUrl" target="_blank" rel="noopener noreferrer" class="st-btn st-btn--quiet st-btn--lg">{{ c('home.ctaDocs') }}</a>
          </div>
          </div>
        </div>
        <!-- 页脚：版权一行，下面挂仓库入口（GitHub 图标 + owner/repo），
             与常见开源项目一致：小、安静、不抢收尾区 CTA 的注意力 -->
        <footer class="home-foot">
          <p class="home-foot__copy">© {{ new Date().getFullYear() }} {{ siteName }}</p>
          <a
            class="home-foot__repo"
            :href="repoUrl"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="c('home.footerRepoAria')"
            :title="repoUrl"
          >
            <GitHubMark class="home-foot__repo-icon" />
            <span class="home-foot__repo-name">{{ repoOwnerRepo }}</span>
            <span class="home-foot__repo-tag">{{ c('home.footerRepo') }}</span>
          </a>
        </footer>
      </section>
    </div>
  </UserShell>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useAppStore, useAuthStore } from '@/stores'
import UserShell from '@/theme/components/shell/UserShell.vue'
import { useUserPalette } from '@/theme/components/shell/userPalette'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { sanitizeUrl } from '@/utils/url'
import { ATTRIBUTION } from '@/utils/attribution'
import GitHubMark from '@/theme/components/auth/GitHubMark.vue'
import GridBg from './home/fx/GridBg.vue'
import SplitText from './home/fx/SplitText.vue'
import StarBorder from './home/fx/StarBorder.vue'
import './home/home.css'

useUserPalette()
const appStore = useAppStore()
const authStore = useAuthStore()
const { c } = useSimpleCopy()

const homeContent = computed(() => appStore.cachedPublicSettings?.home_content || '')

/**
 * 自定义首页 HTML 的净化结果。
 *
 * DOMPurify 约 40 kB(gzip 15 kB)，只有管理员配了 home_content 才用得上，
 * 所以做成按需加载：没配自定义首页的访客完全不下载它，首屏少一个依赖。
 * 净化完成前先不渲染，避免把未净化的 HTML 插进 DOM。
 */
const homeContentHtml = ref('')
watch(homeContent, async (raw) => {
  const content = raw.trim()
  // iframe 模式不走 v-html，无需净化
  if (!content || content.startsWith('http://') || content.startsWith('https://')) {
    homeContentHtml.value = ''
    return
  }
  const { default: DOMPurify } = await import('dompurify')
  homeContentHtml.value = DOMPurify.sanitize(content, { USE_PROFILES: { html: true } })
}, { immediate: true })
const hasHomeContent = computed(() => homeContent.value.trim().length > 0)
const isHomeContentUrl = computed(() => {
  const content = homeContent.value.trim()
  return content.startsWith('http://') || content.startsWith('https://')
})
const docUrl = computed(() => sanitizeUrl(appStore.cachedPublicSettings?.doc_url || appStore.docUrl || '', { allowRelative: true }))
const isAuthenticated = computed(() => authStore.isAuthenticated)
const consoleTarget = computed(() => appStore.backendModeEnabled && authStore.isAdmin ? '/admin/dashboard' : '/dashboard')
// 未登录默认进登录页（与顶栏一致），需要注册的入口在登录页内
const primaryTarget = computed(() => isAuthenticated.value ? consoleTarget.value : '/login')
const siteName = computed(() => appStore.siteName || 'Sub2API')
/** 页脚仓库入口：地址与 owner/repo 都从归属常量派生，不在页面里写第二份 */
const repoUrl = ATTRIBUTION.repository
const repoOwnerRepo = ATTRIBUTION.repository.replace(/^https?:\/\/github\.com\//, '')
/** 首屏事实标签：数字 + 说明，替代原先的标签行与数据条 */
const facts = computed(() => [
  { num: '3', label: c('home.statProtocols') },
  { num: '1', label: c('home.statBill') },
  { num: '0', label: c('home.statAccounts') },
])


/* ---------- 首屏下滑提示：点击滚到下一区块 ---------- */
const heroRef = ref<HTMLElement | null>(null)
function scrollToNext(): void {
  const next = heroRef.value?.nextElementSibling as HTMLElement | null
  if (!next) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  next.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
}

/* ---------- 三步时间线：进入视口后依次点亮 ---------- */
const stepsRef = ref<HTMLElement | null>(null)
const stepsIn = ref(false)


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

/** 30 秒三步：注册 → 建密钥 → 发请求，用时间轴表达「快」 */
const steps = computed(() => [
  { t: c('home.step1t'), d: c('home.step1d') },
  { t: c('home.step2t'), d: c('home.step2d') },
  { t: c('home.step3t'), d: c('home.step3d') },
])

/** 主卡要点：从原有能力里提炼的三条短句，避免主卡显得空 */
const capPoints = computed(() => [c('home.cap1p1'), c('home.cap1p2'), c('home.cap1p3')])

const compare = computed(() => [
  { feature: c('home.cmp1f'), official: c('home.cmp1o'), us: c('home.cmp1u') },
  { feature: c('home.cmp2f'), official: c('home.cmp2o'), us: c('home.cmp2u') },
  { feature: c('home.cmp3f'), official: c('home.cmp3o'), us: c('home.cmp3u') },
  { feature: c('home.cmp4f'), official: c('home.cmp4o'), us: c('home.cmp4u') },
  { feature: c('home.cmp5f'), official: c('home.cmp5o'), us: c('home.cmp5u') },
])

onMounted(() => {
  if (!authStore.isAuthenticated) authStore.checkAuth?.()
  appStore.fetchPublicSettings()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    stepsIn.value = true
  } else if (stepsRef.value) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { stepsIn.value = true; io.disconnect() }
    }, { threshold: 0.35 })
    io.observe(stepsRef.value)
  }

})


</script>
