<template>
  <div v-bind="$attrs" class="uac" :role="palette === undefined ? 'menu' : 'group'" :aria-label="c('nav.account')">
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
        <!-- 只有「余额充值」真可用时才显示充值快捷键：
             充值中心可能仅因订阅/已购订阅而存在（subscription_only、支付关闭），此时里面没有充值入口。 -->
        <router-link v-if="billing.canRecharge" to="/topup" class="uac__topup" @click="emit('navigate')">
          {{ c('nav.rechargeShort') }}
        </router-link>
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
      <PopoverRoot v-if="palette !== undefined" v-model:open="paletteOpen">
        <PopoverTrigger as-child>
          <button type="button" class="uac__link uac__palette" :aria-label="c('console.palette.label')">
            <span class="uac__ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65">
                <path d="M12 3a9 9 0 0 0 0 18h1.5a1.5 1.5 0 0 0 1.1-2.5 1.5 1.5 0 0 1 1.1-2.5H17a4 4 0 0 0 4-4 9 9 0 0 0-9-9Z" stroke-linejoin="round" />
                <circle cx="7.5" cy="11" r="0.8" fill="currentColor" stroke="none" />
                <circle cx="11" cy="7.5" r="0.8" fill="currentColor" stroke="none" />
                <circle cx="16" cy="9" r="0.8" fill="currentColor" stroke="none" />
              </svg>
            </span>
            <span class="uac__label">{{ c('console.palette.label') }}</span>
            <span class="uac__palette-current">
              <span class="uac__palette-dot" :style="{ backgroundColor: `var(--st-palette-${palette})` }" aria-hidden="true"></span>
              <span class="uac__palette-name">{{ c(`console.palette.${palette}`) }}</span>
            </span>
            <svg class="uac__chev" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
              <path d="M6 3.5l4 4.5-4 4.5" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </PopoverTrigger>
        <PopoverPortal>
          <PopoverContent class="uac__palette-panel" align="end" :side-offset="8" :collision-padding="12">
            <p class="uac__palette-panel-title">{{ c('console.palette.label') }}</p>
            <div class="uac__palette-grid" role="radiogroup" :aria-label="c('console.palette.label')">
              <button
                v-for="option in paletteOptions"
                :key="option"
                type="button"
                class="uac__palette-chip"
                role="radio"
                :aria-checked="palette === option"
                @click="selectPalette(option)"
              >
                <span class="uac__palette-chip-dot" :style="{ backgroundColor: `var(--st-palette-${option})` }" aria-hidden="true"></span>
                <span class="uac__palette-chip-name">{{ c(`console.palette.${option}`) }}</span>
                <Icon v-if="palette === option" name="check" size="sm" class="uac__palette-chip-check" aria-hidden="true" />
              </button>
            </div>
          </PopoverContent>
        </PopoverPortal>
      </PopoverRoot>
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
import { computed, ref } from 'vue'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import Icon from '@/theme/components/icons/Icon.vue'
import { useAuthStore } from '@/stores'
import { useSimpleCopy } from '@/composables/useSimpleCopy'
import { useNavLinks } from '@/composables/useNavLinks'
import { useConsoleCapabilities } from '@/theme/composables/useConsoleCapabilities'
import { iconForAccount } from './navIcons'
import { formatCurrency } from '@/utils/format'
import { sanitizeUrl } from '@/utils/url'
import { paletteOptions, type UserPalette } from './userPalette'

/**
 * 用在控制台顶栏和首页顶栏。
 * 控制台传入 palette（当前配色）时，「配色」项打开二级菜单；
 * 不传则不显示配色项（首页顶栏）。
 */
const props = defineProps<{
  palette?: UserPalette
  paletteName?: string
}>()

const emit = defineEmits<{
  (e: 'navigate'): void
  (e: 'logout'): void
  (e: 'selectPalette', palette: UserPalette): void
}>()

/** 外壳直接绑定 class/style 到卡片根节点（不再额外包一层容器） */
defineOptions({ inheritAttrs: false })

const authStore = useAuthStore()
const { c } = useSimpleCopy()
const { accountMenu } = useNavLinks()
const { billing } = useConsoleCapabilities()

/** 配色改为行内色块，不再有 Teleport 出去的二级菜单；保留该方法兼容外壳调用。 */
function containsPaletteTarget(_target: Node | null) {
  return false
}

defineExpose({ containsPaletteTarget })

const user = computed(() => authStore.user)
const money = computed(() => formatCurrency(user.value?.balance ?? 0))
const displayName = computed(() => user.value?.username || user.value?.email?.split('@')[0] || '')
const initial = computed(() =>
  String(user.value?.username || user.value?.email || '?').trim().charAt(0).toUpperCase()
)
const avatarUrl = computed(() =>
  sanitizeUrl(user.value?.avatar_url || '', { allowRelative: true, allowDataUrl: true })
)
const palette = computed(() => props.palette)

/** 个人资料固定第一项，其余来自统一的账户菜单 */
const menuItems = computed(() => [
  { key: 'profile-self', to: '/profile', label: c('nav.profile') },
  ...accountMenu.value
    .filter((item) => item.to !== '/profile')
    .map((item) => ({ key: item.to, to: item.to, label: item.label })),
])

const paletteOpen = ref(false)

function selectPalette(option: UserPalette) {
  emit('selectPalette', option)
  paletteOpen.value = false
}
</script>

<style scoped>
.uac {
  position: relative;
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
.dark .uac__balance { background: var(--st-bg-soft); }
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
/* 配色：Reka Popover + 预设色板 */
.uac__palette {
  border: 0;
  background: none;
  font-family: inherit;
  text-align: start;
  cursor: pointer;
}
.uac__palette-current { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
.uac__palette-dot { flex: none; width: 12px; height: 12px; border: 1px solid var(--st-line-2); border-radius: 50%; }
.uac__palette-name {
  min-width: 0;
  overflow: hidden;
  color: var(--st-ink-3);
  font-size: 0.74rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:global(.uac__palette-panel) {
  width: min(220px, calc(100vw - 24px));
  padding: 10px;
  border: 1px solid var(--st-line);
  border-radius: var(--st-r-md);
  background: var(--st-bg);
  box-shadow: var(--st-shadow-3);
  outline: none;
}
:global([data-reka-popper-content-wrapper]:has(> .uac__palette-panel)) { z-index: 100000020 !important; }
.uac__palette-panel-title {
  margin: 0 0 8px;
  padding: 0 4px;
  color: var(--st-ink-3);
  font-size: 0.72rem;
  letter-spacing: 0.06em;
}
.uac__palette-grid { display: grid; gap: 2px; }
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

.uac__palette-chip {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 38px;
  padding: 6px 8px;
  border: 0;
  border-radius: 9px;
  background: none;
  color: var(--st-ink-2);
  font-family: inherit;
  font-size: 0.84rem;
  text-align: start;
  cursor: pointer;
  transition: background-color var(--st-t-fast) var(--st-ease), color var(--st-t-fast) var(--st-ease);
}
.uac__palette-chip:hover,
.uac__palette-chip[aria-checked='true'] { background: var(--st-bg-soft); color: var(--st-ink); }
.uac__palette-chip:focus-visible { outline: 2px solid var(--st-brand-text); outline-offset: -2px; }
.uac__palette-chip-dot { flex: none; width: 16px; height: 16px; border: 1px solid var(--st-line-2); border-radius: 50%; }
.uac__palette-chip-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.uac__palette-chip-check { flex: none; color: var(--st-brand-text); }
@media (max-width: 639px) {
  .uac__palette-chip { min-height: 44px; }
}
</style>
