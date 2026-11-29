<template>
  <router-link :to="to" class="bm" :class="{ 'bm--lg': size === 'lg' }">
    <span class="bm__mark">
      <img :src="logo" alt="" />
    </span>
    <span class="bm__name">{{ name }}</span>
  </router-link>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from '@/stores'
import { sanitizeUrl } from '@/utils/url'

withDefaults(defineProps<{ size?: 'md' | 'lg'; to?: string }>(), { size: 'md', to: '/home' })
const appStore = useAppStore()
const name = computed(() => appStore.siteName || 'Sub2API')
// 默认使用项目原本的 Sub2API 图标；后端提供 site_logo 时优先使用后端设置
const logo = computed(() => sanitizeUrl(appStore.siteLogo || '/logo.svg', { allowRelative: true, allowDataUrl: true }))
</script>

<style scoped>
.bm { display: inline-flex; align-items: center; gap: 10px; text-decoration: none; color: var(--st-ink); flex-shrink: 0; }
.bm__mark {
  display: grid; place-items: center;
  width: 30px; height: 30px; overflow: hidden; border-radius: 9px;
  background: transparent;
}
.bm--lg .bm__mark { width: 32px; height: 32px; border-radius: 9px; }
.bm__mark img { width: 100%; height: 100%; object-fit: contain; border-radius: inherit; }
.bm__name {
  overflow: hidden;
  font-family: var(--st-font-display);
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bm--lg .bm__name { font-size: 1.04rem; }
</style>
