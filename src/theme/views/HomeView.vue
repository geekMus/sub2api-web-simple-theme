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

  <!-- 默认首页：营销页布局 + 滚动绑定动效（不是控制台外壳） -->
  <div v-else ref="rootRef" class="st-root st-root--user-palette home">
    <HomeTopBar :doc-url="docUrl" :primary-target="primaryTarget" :primary-label="primaryLabel" />
    <main>
      <HomeHero :doc-url="docUrl" :primary-target="primaryTarget" :primary-label="primaryLabel" />
      <HomeModels />
      <HomePipeline />
      <HomeCapabilities />
      <HomeMetrics />
      <HomeCta :doc-url="docUrl" :primary-target="primaryTarget" :primary-label="primaryLabel" />
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useAppStore, useAuthStore } from '@/stores'
import { useUserPalette } from '@/theme/components/shell/userPalette'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { useScrollReveal } from '@/theme/composables/useScrollReveal'
import { sanitizeUrl } from '@/utils/url'
import HomeTopBar from './home/HomeTopBar.vue'
import HomeHero from './home/HomeHero.vue'
import HomeModels from './home/HomeModels.vue'
import HomePipeline from './home/HomePipeline.vue'
import HomeCapabilities from './home/HomeCapabilities.vue'
import HomeMetrics from './home/HomeMetrics.vue'
import HomeCta from './home/HomeCta.vue'
import DOMPurify from 'dompurify'

useUserPalette()
const appStore = useAppStore()
const authStore = useAuthStore()
const { c } = useSimpleCopy()

const rootRef = ref<HTMLElement | null>(null)
useScrollReveal(rootRef)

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
const primaryLabel = computed(() => (isAuthenticated.value ? c('home.ctaConsole') : c('home.ctaStart')))

onMounted(() => {
  if (!authStore.isAuthenticated) authStore.checkAuth?.()
  appStore.fetchPublicSettings()
})
</script>

<style src="./home/home.css"></style>
