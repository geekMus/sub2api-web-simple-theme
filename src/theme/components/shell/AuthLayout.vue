<template>
  <UserShell>
    <section class="auth">
      <div class="auth__bg" aria-hidden="true">
        <span class="auth__glow"></span>
        <span class="auth__grid"></span>
      </div>

      <div class="st-shell auth__wrap">
        <div class="auth__card st-card" :class="{ 'auth__card--compact': !showTabs || compact }">
          <nav v-if="showTabs" ref="tabsEl" class="auth__tabs" role="tablist">
            <!-- 滑块指示器：随当前 tab 平移，切换时是滑过去而不是瞬间跳 -->
            <span
              class="auth__tabs-glider"
              :class="{ 'is-moving': gliderMoving }"
              :style="gliderStyle"
              aria-hidden="true"
            ></span>
            <router-link to="/login" class="auth__tab" :class="{ 'auth__tab--on': isLogin }" role="tab">
              {{ c('auth.tab.login') }}
            </router-link>
            <router-link to="/register" class="auth__tab" :class="{ 'auth__tab--on': !isLogin }" role="tab">
              {{ c('auth.tab.register') }}
            </router-link>
          </nav>

          <!-- 动画只在「从另一个 tab 切过来」时播放；首次进入直接呈现 -->
          <div class="auth__body">
            <div
              :key="route.path"
              class="auth__body-in"
              :class="enteredFrom === 'left' ? 'auth__body-in--from-left' : enteredFrom === 'right' ? 'auth__body-in--from-right' : ''"
            >
              <slot />
            </div>
          </div>
        </div>

        <div v-if="$slots.footer" class="auth__footer">
          <slot name="footer" />
        </div>
      </div>
    </section>
  </UserShell>
</template>

<script lang="ts">
/* 模块级状态：<script setup> 里的顶层变量是「每个实例各一份」，
   路由切换时组件重建，变量也跟着重置，记不住上一次停在哪个 tab。
   放在普通 <script> 块里才是整个模块共享一份。 */
let prevTab: 'login' | 'register' | null = null
export function claimAuthEntry(cur: 'login' | 'register'): 'none' | 'left' | 'right' {
  const dir = prevTab && prevTab !== cur ? (cur === 'register' ? 'right' : 'left') : 'none'
  prevTab = cur
  return dir
}
</script>

<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import { useAppStore } from '@/stores'
import UserShell from '@/theme/components/shell/UserShell.vue'
import { readIndicatorBox, useSlidingIndicator } from '@/theme/composables/useSlidingIndicator'
import { useAuthCopy } from '@/composables/copy/auth'

/** 内容比表单短（如「注册已关闭」）时不再撑固定高度 */
withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

const appStore = useAppStore()
const route = useRoute()
const { c } = useAuthCopy()
const showTabs = computed(() => route.path === '/login' || route.path === '/register')
const isLogin = computed(() => route.path === '/login')

/* 登录页与注册页各自挂载一个 AuthLayout，路由切换时本组件整体重建。
   用模块级变量记住「上一次停在哪个 tab」：
     · 首次进入（prevTab 为 null）→ 直接呈现，不播放任何动画
     · 之后在登录/注册之间切换 → 滑块从另一侧滑入，内容做方向性淡入
   这和控制台侧边栏的 ready 标志是同一思路：先定位，再动。 */
/* setup 每个实例只跑一次，首帧就带上正确的动画类。
   不能用 watch(route.path)：即将卸载的旧实例也会触发，会把状态提前改掉。 */
const enteredFrom = ref<'none' | 'left' | 'right'>(
  claimAuthEntry(route.path === '/login' ? 'login' : 'register'),
)

const tabsEl = useTemplateRef<HTMLElement>('tabsEl')
const {
  style: gliderStyle,
  moving: gliderMoving,
  place: placeGlider,
} = useSlidingIndicator({ axis: 'x' })

/* 滑片位置量自当前 tab（与原来的 50% - 6px 完全等价，但不写死两列宽度）。
   从另一个 tab 切过来时先落在对面再滑回来；首次进入直接落位。 */
function syncGlider(): void {
  const tabs = tabsEl.value
  if (!tabs) return
  const active = tabs.querySelector<HTMLElement>('.auth__tab--on')
  if (!active) return
  const other = enteredFrom.value === 'none'
    ? undefined
    : Array.from(tabs.querySelectorAll<HTMLElement>('.auth__tab')).find((el) => el !== active)
  placeGlider(active, { from: other ? readIndicatorBox(other) : undefined })
}

onMounted(() => {
  appStore.fetchPublicSettings?.()
  syncGlider()
})
</script>

<style scoped>
/* 页面结构固定为 header / content / footer；内容区撑满两者之间 */
.auth {
  position: relative;
  flex: 1 1 auto;
  /* 扣掉 header(61) 与 footer(85)：整页刚好一屏，不出现滚动条 */
  min-height: calc(100dvh - 146px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding-block: 24px;
  /* 允许背景层向上延伸盖住透明导航栏，避免顶部色带 */
  overflow: visible;
}
@supports not (height: 1dvh) {
  .auth { min-height: calc(100vh - 146px); }
}

/* 背景：柔光 + 网格（与首屏同一套语言） */
/* 背景向上延伸覆盖导航栏高度：导航是透明的，光晕/网格要能透上去，否则顶部出现色带 */
.auth__bg { position: absolute; inset: -60px 0 0 0; pointer-events: none; z-index: 0; }
.auth__glow {
  position: absolute;
  width: 900px; height: 620px;
  right: -180px; top: -260px;
  border-radius: 50%;
  background: var(--st-brand-soft);
  filter: blur(90px);
  opacity: 0.8;
}
.auth__grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(to right, var(--st-line) 1px, transparent 1px),
    linear-gradient(to bottom, var(--st-line) 1px, transparent 1px);
  background-size: 88px 88px;
  mask-image: radial-gradient(ellipse 70% 60% at 50% 0%, #000 10%, transparent 70%);
  -webkit-mask-image: radial-gradient(ellipse 70% 60% at 50% 0%, #000 10%, transparent 70%);
  opacity: 0.75;
}

.auth__wrap {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
}

.auth__card {
  width: 100%;
  max-width: 420px;
  /* 桌面端保持固定高度：登录/注册来回切不跳动；手机端由媒体查询放开 */
  min-height: 452px;
  padding: clamp(22px, 3vw, 32px);
  box-shadow: var(--st-shadow-3), inset 0 1px 0 rgba(255, 255, 255, 0.04);
  display: flex;
  flex-direction: column;
  transition: min-height 220ms var(--st-ease);
}

.auth__card--compact { min-height: 0; }

@media (max-width: 480px) {
  .auth__card { min-height: 0; }
}

.auth__body {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.auth__body-in { display: flex; flex-direction: column; }
/* 内容进场：挂载即播放，从侧向淡入并归位（不依赖 Transition 钩子） */
@keyframes auth-body-from-left {
  from { opacity: 0; transform: translateX(-14px); }
  to { opacity: 1; transform: none; }
}
@keyframes auth-body-from-right {
  from { opacity: 0; transform: translateX(14px); }
  to { opacity: 1; transform: none; }
}
.auth__body-in--from-left { animation: auth-body-from-left 300ms var(--st-ease) both; }
.auth__body-in--from-right { animation: auth-body-from-right 300ms var(--st-ease) both; }
@media (prefers-reduced-motion: reduce) {
  .auth__body-in--from-left,
  .auth__body-in--from-right { animation: none; }
  .auth__tabs-glider.is-moving { transition: none; }
}
/* 登录/注册切换直接显示，不做上移动画 */
.auth__card :deep(.st-reveal) {
  animation: none !important;
  opacity: 1;
  transform: none;
}

.auth__tabs {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  margin-bottom: 24px;
  border-radius: 999px;
  border: 1px solid var(--st-line);
  background: var(--st-bg-soft);
}
.auth__tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 34px;
  border-radius: 999px;
  font-size: 0.86rem;
  font-weight: 500;
  color: var(--st-ink-2);
  text-decoration: none;
  transition: color var(--st-t) var(--st-ease), background-color var(--st-t) var(--st-ease);
}
.auth__tab:hover { color: var(--st-ink); }
/* 文字层压在滑块之上；滑块自己负责底色，tab 不再各自带背景 */
.auth__tab { position: relative; z-index: 1; background: transparent; }
.auth__tab--on { color: var(--st-ink); box-shadow: none; }
/* 滑块：位置与尺寸量自当前 tab；只有从另一个 tab 切过来时才播放滑入动画。
   首次进入不带动画，直接落在当前 tab 上。曲线与时长与侧栏胶囊共用 --st-slide-* */
.auth__tabs-glider {
  position: absolute;
  z-index: 0;
  top: 0;
  left: 0;
  border-radius: 999px;
  background: var(--st-bg);
  box-shadow: var(--st-shadow-1);
  will-change: transform;
}
.auth__tabs-glider.is-moving {
  transition: transform var(--st-slide-duration) var(--st-slide-ease), opacity 160ms var(--st-ease);
}

.auth__footer { margin-top: 14px; text-align: center; }

@media (max-width: 480px) {
  .auth { padding-block: 16px; }
  .auth__wrap { padding-inline: 16px; }
  /* 手机上不再垫固定最小高度：内容多高卡片就多高，宁窄勿撑出滚动条 */
  .auth__card { padding: 20px; border-radius: var(--st-r-md); min-height: 0; }
}

/* 认证子页面通用排版 */
.auth__card :deep(.auth-form__head) { margin-bottom: 20px; }
.auth__card :deep(.auth-form__title) { margin: 0; }
.auth__card :deep(.auth-form__body) { display: flex; flex-direction: column; gap: 16px; }
.auth__card :deep(.auth-form__submit) { width: 100%; margin-top: 4px; }
.auth__card :deep(.auth-form__row) { display: flex; align-items: center; justify-content: space-between; gap: 12px; }

.auth__card :deep(.auth-field) { display: flex; flex-direction: column; gap: 6px; }
.auth__card :deep(.auth-field__row) { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.auth__card :deep(.auth-field__control) { position: relative; }
.auth__card :deep(.auth-field__control-input) { width: 100%; padding-right: 46px; }
.auth__card :deep(.auth-field__eye) {
  position: absolute; right: 8px; top: 50%; transform: translateY(-50%);
  display: inline-grid; place-items: center; width: 32px; height: 32px;
  border: 0; border-radius: 8px; background: none; color: var(--st-ink-3); cursor: pointer;
}
.auth__card :deep(.auth-field__eye:hover) { color: var(--st-ink); background: var(--st-bg-soft); }
.auth__card :deep(.auth-link) { font-size: 0.8rem; color: var(--st-ink-2); text-decoration: none; }
.auth__card :deep(.auth-link:hover) { color: var(--st-brand-text); }
</style>
