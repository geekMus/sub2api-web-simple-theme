import { nextTick } from 'vue'

/**
 * 主题切换
 * ------------------------------------------------------------------
 * 支持三档偏好：system（跟随系统）/ light（亮色）/ dark（暗色）。
 *
 * 使用 View Transitions 做「从点击位置扩散」的圆形遮罩，并在切换期间冻结
 * 全站 CSS transition，避免部分元素先变色、部分元素晚变色造成的闪烁。
 *
 * 额外做了一层点击转发：View Transition 播放期间浏览器会把整页点击命中到
 * <html> 上，导致主题按钮短暂点不到；这里记录主题控件位置，把落在控件上的
 * 点击转发给真实按钮，连点切换依然即时。
 */

export type ThemeName = 'dark' | 'light'
export type ThemePreference = 'system' | 'light' | 'dark'

export const THEME_STORAGE_KEY = 'theme'
export const THEME_CHANGE_EVENT = 'sub2api:theme-change'

const DURATION = 300

/** 切换期间给毛玻璃面打的临时标记（cleanup 时移除） */
const GLASS_ATTR = 'data-st-vt-glass'
const EASING = 'ease-in-out'
const SAFETY_TIMEOUT = 1000

const systemQuery = (): MediaQueryList | null =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null

/** 当前实际生效的主题（看 DOM） */
export function currentTheme(): ThemeName {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

/** 用户偏好：没存过就是 system */
export function getThemePreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved
  } catch {
    /* 隐私模式忽略 */
  }
  return 'system'
}

/** 偏好 → 实际主题 */
export function resolveTheme(preference: ThemePreference): ThemeName {
  if (preference === 'light' || preference === 'dark') return preference
  return systemQuery()?.matches ? 'dark' : 'light'
}

/** 只落 DOM，不写偏好 */
export function applyResolvedTheme(theme: ThemeName): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

function writePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    /* 隐私模式忽略 */
  }
}

function notifyThemeChange(preference: ThemePreference): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: { preference } }))
}

/** 直接应用某个偏好（含持久化），不做过渡 */
export function applyThemePreference(preference: ThemePreference): ThemeName {
  writePreference(preference)
  const theme = resolveTheme(preference)
  applyResolvedTheme(theme)
  notifyThemeChange(preference)
  return theme
}

type ViewTransitionLike = {
  ready: Promise<void>
  finished: Promise<void>
  skipTransition?: () => void
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => ViewTransitionLike
}

let activeTransition: { transition: ViewTransitionLike; token: number } | null = null
let transitionToken = 0
let relayBound = false

/**
 * 切换期间：
 * 1. 冻结所有 CSS transition，避免「一部分元素先变色、一部分后变色」；
 * 2. 钉住 st-reveal 终态，避免入场动画被切断后隐形；
 * 3. 临时关掉 backdrop-filter —— 快照捕获时它会把背后的品牌色光晕反复
 *    采样 + saturate(160%) 放大，最终整页被染成一片橄榄绿（用户实测）。
 *    只关 300ms，切换结束立即恢复；
 * 4. 关掉 blur 后，毛玻璃面的半透明底会直接透出背后内容，所以给所有带
 *    backdrop-filter 的元素临时换实底。必须动态发现，不能手写选择器清单。
 */
function freezeTransitions(): HTMLStyleElement {
  // 动态发现所有毛玻璃面：不能手写选择器清单，漏一个就会「闪」
  const glassElements: HTMLElement[] = []
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
    const cs = getComputedStyle(el)
    const bf = cs.backdropFilter || (cs as CSSStyleDeclaration & { webkitBackdropFilter?: string }).webkitBackdropFilter || ''
    if (!bf || bf === 'none') continue
    el.setAttribute(GLASS_ATTR, '')
    glassElements.push(el)
  }

  const style = document.createElement('style')
  style.textContent = [
    '*, *::before, *::after { transition: none !important; }',
    '.st-reveal, .st-fade-in { opacity: 1 !important; transform: none !important; }',
    '*, *::before, *::after { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }',
    // 毛玻璃被冻结后，半透明底会直接透出背后内容（抽屉展开时切主题，
    // 下方头像/用户名会「闪」进抽屉里）。给上面动态发现的所有毛玻璃面换实底。
    // 用 background 简写（不是 background-color），才能盖掉渐变底。
    '[' + GLASS_ATTR + '] { background: var(--st-bg) !important; }',
  ].join('\n')
  document.head.appendChild(style)
  ;(style as HTMLStyleElement & { __glass?: HTMLElement[] }).__glass = glassElements
  return style
}

/** 撤销 freezeTransitions 打的毛玻璃标记 */
function releaseGlassMarks(style: HTMLStyleElement): void {
  const marked = (style as HTMLStyleElement & { __glass?: HTMLElement[] }).__glass
  if (!marked) return
  for (const el of marked) el.removeAttribute(GLASS_ATTR)
}

function baseViewTransitionStyle(): HTMLStyleElement {
  const style = document.createElement('style')
  style.textContent = [
    // 关掉 UA 默认的 group / image-pair 动画：不关的话浏览器会对整页快照做一次
    // 250ms 的 width/height/backdropFilter 插值，期间快照被模糊/缩放，
    // 品牌色光晕被放大成一片「绿雾」再切到目标主题。
    '::view-transition-group(root),',
    '::view-transition-image-pair(root) {',
    '  animation: none !important;',
    '  backdrop-filter: none !important;',
    '}',
    // old/new 的 animation 与 z-index 交给 directionalViewTransitionStyle 按方向接管，
    // 这里只压混色与背景采样，避免快照互相透色。
    '::view-transition-old(root),',
    '::view-transition-new(root) {',
    '  mix-blend-mode: normal;',
    '  backdrop-filter: none !important;',
    '}',
    '::view-transition { background: transparent !important; }',
  ].join('\n')
  document.head.appendChild(style)
  return style
}

/**
 * 方向性圆形裁剪样式 —— 必须在 startViewTransition() **之前**同步注入。
 *
 * 旧实现把 z-index 与 clip 动画放在 ready.then() 回调里注入：主线程繁忙时回调
 * 会被推迟几十毫秒，期间深色快照按 UA 默认叠放直接盖满整页（暗色 body 是
 * #020617 深蓝），表现为「先闪一片蓝色蒙版、再从点击点扩散」；暗→亮方向则
 * 表现为旧快照晚一拍才开始收缩。改为纯 CSS（keyframes 按坐标动态生成）后，
 * 伪元素树一创建就带着动画参与首帧渲染，首帧即 circle(0)，不再有 JS 调度间隙。
 *
 * toDark：本次切换是否为亮 → 暗。
 * - 亮 → 暗：new（深色快照）在上，从点击点向外扩散；
 * - 暗 → 亮：old（深色快照）在上，从全圆向内收缩，露出下面的亮色。
 */
function directionalViewTransitionStyle(toDark: boolean, x: number, y: number, radius: number): HTMLStyleElement {
  const name = 'st-vt-' + (toDark ? 'expand' : 'shrink')
  const keyframes = toDark
    ? '@keyframes ' + name + ' { from { clip-path: circle(0px at ' + x + 'px ' + y + 'px); } to { clip-path: circle(' + radius + 'px at ' + x + 'px ' + y + 'px); } }'
    : '@keyframes ' + name + ' { from { clip-path: circle(' + radius + 'px at ' + x + 'px ' + y + 'px); } to { clip-path: circle(0px at ' + x + 'px ' + y + 'px); } }'
  // forwards 必须保留：暗 → 亮时 old(root) 收缩到 0，动画结束后若不复位到最终帧，
  // 深色快照会有一帧回到未裁剪状态，表现为「切到亮色后又闪一下暗色」。
  const animation = name + ' ' + DURATION + 'ms ' + EASING + ' forwards'
  const rules = toDark
    ? [
        '::view-transition-old(root) { z-index: 1; animation: none; }',
        '::view-transition-new(root) { z-index: 9999; animation: ' + animation + '; }',
      ]
    : [
        '::view-transition-old(root) { z-index: 9999; animation: ' + animation + '; }',
        '::view-transition-new(root) { z-index: 1; animation: none; }',
      ]
  const style = document.createElement('style')
  style.textContent = [keyframes, ...rules].join('\n')
  document.head.appendChild(style)
  return style
}

function findThemeControlAt(x: number, y: number): HTMLElement | null {
  const controls = document.querySelectorAll<HTMLElement>('[data-theme-control]')
  for (const control of controls) {
    const rect = control.getBoundingClientRect()
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return control
  }
  return null
}

/**
 * View Transition 播放时点击会被顶层快照接管。把落在主题控件上的点击
 * 按原坐标转发给真实按钮，避免连点切换出现「冷却」。
 */
let pendingThemeClick: { control: HTMLElement; x: number; y: number } | null = null

function flushPendingThemeClick(): void {
  const pending = pendingThemeClick
  pendingThemeClick = null
  if (!pending) return
  const control = pending.control.isConnected
    ? pending.control
    : findThemeControlAt(pending.x, pending.y)
  if (!control) return
  control.dispatchEvent(
    new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      clientX: pending.x,
      clientY: pending.y,
      button: 0,
      view: window,
    }),
  )
}

function onThemeControlClickDuringTransition(event: MouseEvent): void {
  if (!activeTransition) return
  const target = event.target as Element | null
  // 只有点击被快照接管（落到 html/body）时才需要转发；真实控件上的点击走正常流程
  if (target && target !== document.documentElement && target !== document.body) return

  const control = findThemeControlAt(event.clientX, event.clientY)
  if (!control) return

  event.preventDefault()
  event.stopImmediatePropagation()

  // 不在动画进行中直接嵌套 startViewTransition（Chromium 下会崩溃）；
  // 记录最后一次点击，等当前切换自然收尾后立即补发。
  pendingThemeClick = { control, x: event.clientX, y: event.clientY }
  const active = activeTransition
  active.transition.finished
    .catch(() => undefined)
    .finally(() => {
      if (activeTransition?.transition === active.transition) activeTransition = null
      window.setTimeout(flushPendingThemeClick, 0)
    })
}

function ensureTransitionRelay(): void {
  if (relayBound || typeof document === 'undefined') return
  relayBound = true
  document.addEventListener('click', onThemeControlClickDuringTransition, true)
}

/** 带点击原点圆形遮罩地切到某个实际主题（不持久化） */
function transitionToTheme(next: ThemeName, x: number, y: number): void {
  const doc = document as ViewTransitionDocument
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  if (typeof doc.startViewTransition !== 'function' || reduceMotion) {
    applyResolvedTheme(next)
    return
  }

  ensureTransitionRelay()

  const freezeStyle = freezeTransitions()
  const vtStyle = baseViewTransitionStyle()
  // 方向性圆形裁剪样式：在 startViewTransition() 之前同步注入，cleanup 时移除。
  let dirStyle: HTMLStyleElement | null = null
  let cleaned = false
  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    dirStyle?.remove()
    dirStyle = null
    releaseGlassMarks(freezeStyle)
    freezeStyle.remove()
    vtStyle.remove()
    // 裁剪动画已改为 CSS 注入（随伪元素树与样式表一起消失），不再持有 JS Animation。
    // 这里保留兜底清扫：异常路径下清掉任何滞留在 <html> 上的 view-transition 伪元素
    // 动画（如历史 fill:'forwards' 残留），避免下一轮快照捕获被残留动画卡死。
    // 兜底清扫：异常路径下任何仍挂在 <html> 上的 view-transition 伪元素动画。
    // 只动非 running 的：泄漏的 forwards 动画必然处于 finished 状态，
    // 正在播放的那条（可能是新一轮过渡的）绝不能碰，否则圆形扩散会被掐断跳变。
    for (const anim of document.getAnimations()) {
      if (anim.playState === 'running') continue
      const effect = anim.effect as KeyframeEffect | null
      if (!effect || !effect.pseudoElement?.startsWith('::view-transition')) continue
      if (effect.target !== document.documentElement) continue
      try {
        anim.cancel()
      } catch {
        /* 伪元素已随过渡移除时忽略 */
      }
    }
  }

  const endRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  const token = ++transitionToken

  // 先定方向、同步注入圆形裁剪动画，再 startViewTransition()：
  // 伪元素树一创建就带着动画参与首帧渲染，首帧即 circle(0)/全圆，
  // 根治「深色快照先盖满整屏（蓝色蒙版）、裁剪才从 0 开始」的调度竞态。
  // 方向语义：亮→暗时新（深色）快照在上从点击点扩散；暗→亮时旧（深色）快照在上向内收缩。
  dirStyle = directionalViewTransitionStyle(next === 'dark', x, y, endRadius)

  let transition: ViewTransitionLike
  try {
    transition = doc.startViewTransition(async () => {
      applyResolvedTheme(next)
      // 等 Vue 把主题图标/依赖主题的组件一起刷到新状态，避免快照里出现旧图标
      await nextTick()
    })
  } catch {
    cleanup()
    applyResolvedTheme(next)
    return
  }

  activeTransition = { transition, token }
  const safetyTimer = window.setTimeout(cleanup, SAFETY_TIMEOUT)

  // z-index 与 clip-path 已由 startViewTransition() 之前注入的 CSS 接管，
  // ready 阶段无需再注入任何东西；收尾与兜底统一由 finished/cleanup 负责。
  // ready 仍需吞掉 skipTransition 等路径的拒绝，避免控制台未处理拒绝告警。
  transition.ready.catch(() => undefined)

  transition.finished
    .catch(() => undefined)
    .finally(() => {
      if (activeTransition?.token === token) activeTransition = null
      window.clearTimeout(safetyTimer)
      cleanup()
      if (currentTheme() !== next) applyResolvedTheme(next)
    })
}

/**
 * 选中某个偏好：持久化并从点击位置做圆形切换。
 * origin 缺省时从视口中心扩散。
 */
export function setThemePreference(
  preference: ThemePreference,
  origin?: { x: number; y: number } | null,
): ThemeName {
  const next = resolveTheme(preference)
  const previous = currentTheme()
  writePreference(preference)

  const x = origin?.x ?? window.innerWidth / 2
  const y = origin?.y ?? window.innerHeight / 2

  if (previous === next) {
    notifyThemeChange(preference)
    return next
  }

  // 若上一次扩散还没结束，先立即收尾，再以新点击点为原点开始下一段
  if (activeTransition) {
    activeTransition.transition.skipTransition?.()
    activeTransition = null
  }

  transitionToTheme(next, x, y)
  notifyThemeChange(preference)
  return next
}

/** 兼容旧调用：以坐标点切换明暗 */
export function toggleThemeFrom(x: number, y: number): ThemeName {
  return setThemePreference(currentTheme() === 'dark' ? 'light' : 'dark', { x, y })
}

/** 兼容旧调用：以元素中心为原点 */
export function toggleThemeFromElement(el: Element | null | undefined): ThemeName {
  const rect = el?.getBoundingClientRect()
  if (!rect) return toggleThemeFrom(window.innerWidth / 2, window.innerHeight / 2)
  return toggleThemeFrom(rect.left + rect.width / 2, rect.top + rect.height / 2)
}

/** 以点击事件坐标为原点切换明暗；键盘触发时回退到元素中心 */
export function toggleThemeFromEvent(event?: MouseEvent): ThemeName {
  const el = event?.currentTarget as HTMLElement | null
  const rect = el?.getBoundingClientRect()
  const hasPoint = !!event && (event.clientX !== 0 || event.clientY !== 0)
  const x = hasPoint ? event.clientX : (rect ? rect.left + rect.width / 2 : window.innerWidth / 2)
  const y = hasPoint ? event.clientY : (rect ? rect.top + rect.height / 2 : window.innerHeight / 2)
  return toggleThemeFrom(x, y)
}

/** 系统主题变化时同步（仅在偏好为 system 时生效） */
export function watchSystemTheme(onChange: (theme: ThemeName) => void): () => void {
  const query = systemQuery()
  if (!query) return () => undefined
  const handler = () => {
    if (getThemePreference() !== 'system') return
    const theme = resolveTheme('system')
    applyResolvedTheme(theme)
    notifyThemeChange('system')
    onChange(theme)
  }
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', handler)
    return () => query.removeEventListener('change', handler)
  }
  // 兼容旧 Safari / 测试环境的轻量 MediaQueryList mock
  query.addListener?.(handler)
  return () => query.removeListener?.(handler)
}
