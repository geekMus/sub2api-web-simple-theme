<template>
  <router-link :to="to" class="bm" :class="{ 'bm--lg': size === 'lg' }">
    <span class="bm__mark">
      <img :src="logo" alt="" />
    </span>
    <span class="bm__copy">
      <span class="bm__name">{{ name }}</span>
      <span v-if="brand?.subtitle" class="bm__subtitle" lang="en">{{ brand.subtitle }}</span>
    </span>
  </router-link>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from '@/stores'
import { sanitizeUrl } from '@/utils/url'

const props = withDefaults(defineProps<{
  size?: 'md' | 'lg'
  to?: string
  brand?: { name: string; logo: string; subtitle?: string }
}>(), { size: 'md', to: '/home' })
const appStore = useAppStore()
const name = computed(() => props.brand?.name ?? (appStore.siteName || 'Sub2API'))
const logo = computed(() => sanitizeUrl(props.brand?.logo ?? (appStore.siteLogo || '/logo.svg'), { allowRelative: true, allowDataUrl: true }))
</script>

<style scoped>
.bm { display: inline-flex; align-items: center; gap: 10px; text-decoration: none; color: var(--st-ink); flex-shrink: 0; }
.bm__mark {
  display: grid; place-items: center;
  flex: none;
  width: 30px; height: 30px; overflow: hidden; border-radius: 9px;
  background: transparent;
}
.bm--lg .bm__mark { width: 32px; height: 32px; border-radius: 9px; }
.bm__mark img { width: 100%; height: 100%; object-fit: contain; border-radius: inherit; }
.bm__copy { display: flex; flex-direction: column; min-width: 0; }
.bm__copy:has(.bm__subtitle) { gap: 2px; line-height: 1.2; }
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
.bm__subtitle { overflow: hidden; color: var(--st-ink-2); font-size: 0.72rem; text-overflow: ellipsis; white-space: nowrap; }
</style>
