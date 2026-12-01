<template>
  <div v-bind="$attrs" class="uac" role="menu">
    <div class="uac__head">
      <span class="uac__avatar" aria-hidden="true">
        <img v-if="avatarUrl" :src="avatarUrl" alt="" />
        <span v-else>{{ initial }}</span>
      </span>
      <span class="uac__who">
        <span class="uac__name">{{ displayName }}</span>
        <span class="uac__mail">{{ user?.email }}</span>
      </span>
    </div>

    <div class="uac__balance">
      <span class="uac__balance-label">{{ c('nav.balance') }}</span>
      <div class="uac__balance-row">
        <span class="uac__balance-num st-num">{{ money }}</span>
        <router-link to="/topup" class="uac__topup" @click="emit('navigate')">{{ c('nav.rechargeShort') }}</router-link>
      </div>
    </div>

    <div class="uac__links">
      <router-link
        v-for="item in menuItems"
        :key="item.key"
        :to="item.to"
        class="uac__link"
        @click="emit('navigate')"
      >
        <span class="uac__ico" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65">
            <path v-for="(d, i) in iconForAccount(item.to)" :key="i" :d="d" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
        <span class="uac__label">{{ item.label }}</span>
        <svg class="uac__chev" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <path d="M6 3.5l4 4.5-4 4.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </router-link>
    </div>

    <div class="uac__foot">
      <button
        v-if="paletteName !== undefined"
        class="uac__link uac__palette"
        type="button"
        aria-haspopup="dialog"
        @click="emit('openPalette')"
      >
        <span class="uac__ico" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65">
            <path d="M12 3a9 9 0 0 0 0 18h1.5a1.5 1.5 0 0 0 1.1-2.5 1.5 1.5 0 0 1 1.1-2.5H17a4 4 0 0 0 4-4 9 9 0 0 0-9-9Z" stroke-linejoin="round" />
            <circle cx="7.5" cy="11" r="0.8" fill="currentColor" stroke="none" />
            <circle cx="11" cy="7.5" r="0.8" fill="currentColor" stroke="none" />
            <circle cx="16" cy="9" r="0.8" fill="currentColor" stroke="none" />
          </svg>
        </span>
        <span class="uac__label">{{ c('console.palette.label') }}</span>
        <span class="uac__palette-name">{{ paletteName }}</span>
        <svg class="uac__chev" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <path d="M6 3.5l4 4.5-4 4.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <button class="uac__logout" type="button" @click="emit('logout')">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <path d="M15 4h3a1 1 0 011 1v14a1 1 0 01-1 1h-3" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M10 8l-4 4 4 4" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M6 12h10" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        {{ c('account.logout') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAuthStore } from '@/stores'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { useNavLinks } from '@/composables/useNavLinks'
import { iconForAccount } from './navIcons'
import { formatCurrency } from '@/utils/format'
import { sanitizeUrl } from '@/utils/url'

/** 用在控制台顶栏和首页顶栏，控制台可提供当前配色名称。 */
defineProps<{ paletteName?: string }>()

const emit = defineEmits<{
  (e: 'navigate'): void
  (e: 'logout'): void
  (e: 'openPalette'): void
}>()

/** 外壳直接绑定 class/style 到卡片根节点（不再额外包一层容器） */
defineOptions({ inheritAttrs: false })

const authStore = useAuthStore()
const { c } = useSimpleCopy()
const { accountMenu } = useNavLinks()

const user = computed(() => authStore.user)
const money = computed(() => formatCurrency(user.value?.balance ?? 0))
const displayName = computed(() => user.value?.username || user.value?.email?.split('@')[0] || '')
const initial = computed(() =>
  String(user.value?.username || user.value?.email || '?').trim().charAt(0).toUpperCase()
)
const avatarUrl = computed(() =>
  sanitizeUrl(user.value?.avatar_url || '', { allowRelative: true, allowDataUrl: true })
)

/** 个人资料固定第一项，其余来自统一的账户菜单 */
const menuItems = computed(() => [
  { key: 'profile-self', to: '/profile', label: c('nav.profile') },
  ...accountMenu.value
    .filter((item) => item.to !== '/profile')
    .map((item) => ({ key: item.to, to: item.to, label: item.label })),
])
</script>

<style scoped>
.uac {
  display: flex;
  flex-direction: column;
  padding: 8px;
  border: 1px solid var(--st-line);
  border-radius: 18px;
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
}
.uac__head { display: flex; align-items: center; gap: 10px; padding: 10px; }
.uac__avatar {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  overflow: hidden;
  border: 1px solid var(--st-line-2);
  border-radius: 50%;
  background: var(--st-bg-soft);
  color: var(--st-ink);
  font-size: 0.76rem;
  font-weight: 600;
}
.uac__avatar img { width: 100%; height: 100%; object-fit: cover; }
.uac__who { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.uac__name {
  overflow: hidden;
  color: var(--st-ink);
  font-size: 0.84rem;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.uac__mail {
  overflow: hidden;
  color: var(--st-ink-3);
  font-size: 0.72rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.uac__balance {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0 4px 6px;
  padding: 12px;
  border: 1px solid var(--st-line);
  border-radius: 14px;
  background: linear-gradient(135deg, var(--st-brand-soft), var(--st-bg-soft));
}
.uac__balance-label { color: var(--st-ink-3); font-size: 0.7rem; letter-spacing: 0.04em; }
.uac__balance-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.uac__balance-num {
  color: var(--st-ink);
  font-family: var(--st-font-display);
  font-size: 1.32rem;
  font-weight: 600;
  letter-spacing: -0.04em;
}
.uac__topup {
  flex: none;
  height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--st-brand);
  color: var(--st-brand-ink);
  font-size: 0.7rem;
  font-weight: 600;
  line-height: 26px;
  text-decoration: none;
  transition: transform var(--st-t-fast) var(--st-ease), filter var(--st-t-fast) var(--st-ease);
}
.uac__topup:hover { filter: brightness(1.04); }
.uac__topup:active { transform: scale(0.96); }
.uac__links {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 4px 0;
  border-top: 1px solid var(--st-line);
}
.uac__link {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 35px;
  padding: 6px 9px;
  border-radius: 10px;
  color: var(--st-ink-2);
  font-size: 0.82rem;
  text-decoration: none;
  user-select: none;
  transition: color var(--st-t-fast) var(--st-ease), background-color var(--st-t-fast) var(--st-ease);
}
.uac__link:hover { color: var(--st-ink); background: var(--st-bg-soft); }
.uac__ico { display: grid; place-items: center; flex: none; width: 18px; height: 18px; color: var(--st-ink-3); }
.uac__label { flex: 1; }
.uac__chev { flex: none; color: var(--st-ink-3); }
.uac__foot { padding-top: 4px; border-top: 1px solid var(--st-line); }
.uac__palette {
  border: 0;
  background: none;
  font-family: inherit;
  text-align: start;
  cursor: pointer;
}
.uac__palette-name {
  min-width: 0;
  overflow: hidden;
  color: var(--st-ink-3);
  font-size: 0.74rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.uac__logout {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 35px;
  padding: 6px 9px;
  border: 0;
  border-radius: 10px;
  background: none;
  color: var(--st-danger);
  font-family: inherit;
  font-size: 0.82rem;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease);
}
.uac__logout:hover { background: var(--st-danger-soft); }
</style>
