<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { useUserCoreCopy } from '@/composables/copy/userCore'
import { useBatchImageAccess } from '@/composables/useBatchImageAccess'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { useAppStore } from '@/stores/app'
import { sanitizeUrl } from '@/utils/url'
import Icon from '@/theme/components/icons/Icon.vue'

const appStore = useAppStore()
const { c } = useUserCoreCopy()
const { c: navCopy } = useSimpleCopy()
const docUrl = computed(() => sanitizeUrl(appStore.docUrl, { allowRelative: true }))
const { canUseBatchImage, refreshBatchImageAccess } = useBatchImageAccess()

interface QuickAction {
  to: string
  icon: InstanceType<typeof Icon>['$props']['name']
  title: string
}

const actions = computed(() => {
  const items: QuickAction[] = [
    { to: '/keys', icon: 'key', title: c('usercore.dash.quickKeyTitle') },
    { to: '/usage', icon: 'chart', title: c('usercore.dash.quickUsageTitle') },
    { to: '/topup', icon: 'creditCard', title: navCopy('nav.recharge') },
    { to: '/redeem', icon: 'gift', title: navCopy('account.redeem') },
  ]
  items.push({ to: '/available-channels', icon: 'server', title: c('usercore.dash.quickChannelsTitle') })
  if (canUseBatchImage.value) {
    items.push({ to: '/batch-image', icon: 'sparkles', title: c('usercore.dash.quickBatchTitle') })
  }
  return items
})

onMounted(() => {
  void refreshBatchImageAccess()
})
</script>

<template>
  <section class="dash-quick st-card st-card--pad" :aria-labelledby="'dash-quick-title'">
    <header class="dash-quick__head">
      <div class="dash-quick__heading">
        <p class="dash-quick__eyebrow">{{ c('usercore.dash.quickEyebrow') }}</p>
        <h2 id="dash-quick-title" class="dash-quick__title">{{ c('usercore.dash.quickTitle') }}</h2>
      </div>
      <p class="dash-quick__lede">{{ c('usercore.dash.quickLede') }}</p>
    </header>

    <nav class="dash-quick__grid" :aria-label="c('usercore.dash.quickTitle')">
      <RouterLink v-for="item in actions" :key="item.to" :to="item.to" class="dash-quick__item">
        <Icon :name="item.icon" class="dash-quick__icon" size="sm" aria-hidden="true" />
        <span class="dash-quick__label">{{ item.title }}</span>
      </RouterLink>
      <a
        v-if="docUrl"
        :href="docUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="dash-quick__item"
      >
        <Icon name="questionCircle" class="dash-quick__icon" size="sm" aria-hidden="true" />
        <span class="dash-quick__label">{{ navCopy('home.ctaDocs') }}</span>
      </a>
    </nav>
  </section>
</template>

<style scoped>
.dash-quick {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  container-type: inline-size;
}

/* 标题区：说明这块是快捷入口，不只是一堆没头没尾的按钮 */
.dash-quick__head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 9px;
  border-bottom: 1px solid var(--st-line);
  min-width: 0;
}
.dash-quick__heading { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.dash-quick__eyebrow {
  margin: 0;
  font-size: 0.68rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--st-ink-3);
}
.dash-quick__title {
  margin: 0;
  font-family: var(--st-font-display);
  font-size: 0.95rem;
  font-weight: 650;
  letter-spacing: -0.01em;
  color: var(--st-ink);
}
.dash-quick__lede {
  margin: 0;
  color: var(--st-ink-3);
  font-size: 0.72rem;
  line-height: 1.4;
  white-space: nowrap;
}

/* 入口：小尺寸横向按钮，靠剩余高度均匀分布，卡片整体高度不变 */
.dash-quick__grid {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: minmax(38px, auto);
  align-content: space-evenly;
  gap: 6px 8px;
  min-height: 0;
  margin: 0;
  padding: 0;
}
.dash-quick__item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  min-height: 38px;
  padding: 7px 10px;
  border: 1px solid var(--st-line);
  border-radius: 10px;
  background: var(--st-bg-soft);
  color: var(--st-ink-2);
  font-size: 0.78rem;
  font-weight: 550;
  line-height: 1.25;
  text-decoration: none;
  transition: background-color var(--st-t) var(--st-ease), border-color var(--st-t) var(--st-ease), color var(--st-t) var(--st-ease);
}
.dash-quick__icon { flex: none; color: var(--st-brand-text); }
.dash-quick__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dash-quick__item:hover,
.dash-quick__item:focus-visible {
  border-color: var(--st-brand-line);
  background: var(--st-brand-soft);
  color: var(--st-brand-text);
}
.dash-quick__item:focus-visible { outline: 2px solid var(--st-brand); outline-offset: 1px; }

@container (max-width: 240px) {
  .dash-quick__lede { display: none; }
  .dash-quick__grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
