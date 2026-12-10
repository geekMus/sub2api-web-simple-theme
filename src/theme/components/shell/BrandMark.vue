<template>
  <router-link :to="to" class="bm" :class="{ 'bm--lg': size === 'lg', 'bm--pending': !brandReady }">
    <span class="bm__mark">
      <img v-if="brandReady" :src="logo" alt="" />
    </span>
    <span v-if="brandReady" class="bm__name">{{ name }}</span>
    <span v-else class="bm__name bm__name--pending" aria-hidden="true"></span>
  </router-link>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from '@/stores'
import { sanitizeUrl } from '@/utils/url'

withDefaults(defineProps<{ size?: 'md' | 'lg'; to?: string }>(), { size: 'md', to: '/home' })
const appStore = useAppStore()

/**
 * 公开配置到达前（品牌未知）渲染中性占位，不显示任何内置品牌。
 * 后端慢时若退回某个写死的名称/图标，首屏就会闪出不属于本站的标识。
 */
const brandReady = computed(() => appStore.publicSettingsLoaded)
const name = computed(() => appStore.siteName)
// 后端未配置 site_logo 时用项目自带图标；品牌未知时不显示任何图标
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

/* 品牌未知：图标位与名称位都画成中性占位块，避免闪出不属于本站的标识。 */
.bm--pending .bm__mark { background: var(--st-bg-soft); }
.bm__name--pending {
  display: inline-block;
  width: 76px;
  height: 1.05em;
  border-radius: 5px;
  background: var(--st-bg-soft);
}
.bm--lg .bm__name--pending { width: 84px; }
</style>
