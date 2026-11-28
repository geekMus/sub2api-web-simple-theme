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
 *    只关 300ms，切换结束立即恢复。
 */
function freezeTransitions(): HTMLStyleElement {
  const style = document.createElement('style')
  style.textContent = [
    '*, *::before, *::after { transition: none !important; }',
    '.st-reveal, .st-fade-in { opacity: 1 !important; transform: none !important; }',
    '*, *::before, *::after { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }',
  ].join('\n')
  document.head.appendChild(style)
  return style
}

function baseViewTransitionStyle(): HTMLStyleElement {
  const style = document.createElement('style')
  style.textContent = [
    // 关键：除了 old/new，还要关掉 UA 默认的 group / image-pair 动画。
    // 不关的话浏览器会对整页快照做一次 250ms 的 width/height/backdropFilter 插值，
    // 期间快照会被模糊/缩放，品牌色光晕被放大成一片「绿雾」再切到目标主题。
    '::view-transition-group(root),',
    '::view-transition-image-pair(root),',
    '::view-transition-old(root),',
    '::view-transition-new(root) {',
    '  animation: none !important;',
    '  mix-blend-mode: normal;',
    '  backdrop-filter: none !important;',
    '}',
    '::view-transition { background: transparent !important; }',
  ].join('\n')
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
  let zIndexStyle: HTMLStyleElement | null = null
  // 本轮创建的 clip-path 动画引用：切换结束后必须 cancel()（原因见 cleanup 内注释）
  let clipAnim: Animation | null = null
  let cleaned = false
  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    zIndexStyle?.remove()
    freezeStyle.remove()
    vtStyle.remove()
    // cancel() 必须做：此刻伪元素树已随 View Transition 移除，cancel 不可见，
    // 不存在旧注释担心的「闪一下暗色」（那是取消时机在动画播放中的问题）。
    // 若不取消，fill: 'forwards' 的动画会永久钉在 <html> 上：快速连点时
    // skipTransition() 让上一轮提前结束、动画却全部滞留，下一轮快照捕获阶段
    // 被这些残留动画彻底卡死（整页冻结数秒，Edge 158 实测复现）。
    clipAnim?.cancel()
    clipAnim = null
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

  transition.ready
    .then(() => {
      // 方向语义保持不变：
      // - 亮 → 暗：新（深色）快照在上，从点击点向外扩散
      // - 暗 → 亮：旧（深色）快照在上，从点击点向内收缩，露出下面的亮色
      const isDarkNow = document.documentElement.classList.contains('dark')
      const oldZ = isDarkNow ? 1 : 9999
      const newZ = isDarkNow ? 9999 : 1
      zIndexStyle = document.createElement('style')
      zIndexStyle.textContent = [
        '::view-transition-old(root) { z-index: ' + oldZ + '; }',
        '::view-transition-new(root) { z-index: ' + newZ + '; }',
      ].join('\n')
      document.head.appendChild(zIndexStyle)

      const clipPath = [
        'circle(0px at ' + x + 'px ' + y + 'px)',
        'circle(' + endRadius + 'px at ' + x + 'px ' + y + 'px)',
      ]
      // fill: 'forwards' 必须保留：暗 → 亮时 old(root) 收缩到 0，动画结束若不复位到
      // 最终帧，深色快照会有一帧回到未裁剪状态，表现为「切到亮色后又闪一下暗色」。
      clipAnim = document.documentElement.animate(
        { clipPath: isDarkNow ? clipPath : [...clipPath].reverse() },
        {
          duration: DURATION,
          easing: EASING,
          fill: 'forwards',
          pseudoElement: isDarkNow ? '::view-transition-new(root)' : '::view-transition-old(root)',
        },
      )
    })
    .catch(() => undefined)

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
