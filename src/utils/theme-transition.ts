import { nextTick } from 'vue'

/**
 * 主题切换
 * ------------------------------------------------------------------
 * 支持三档偏好：system（跟随系统）/ light（亮色）/ dark（暗色）。
 *
 * 使用 View Transitions 从点击位置揭示目标主题。切换串行执行，
 * 连点时只保留最后一次选择。快照接管点击时，将主题按钮的点击转发给控件。
 */

export type ThemeName = 'dark' | 'light'
export type ThemePreference = 'system' | 'light' | 'dark'

export const THEME_STORAGE_KEY = 'theme'
export const THEME_CHANGE_EVENT = 'sub2api:theme-change'

const DURATION = 300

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
  requestThemeSwitch({ theme })
  notifyThemeChange(preference)
  return theme
}

type ThemeSwitch = { theme: ThemeName; origin?: { x: number; y: number } }

let switching = false
let capturing = false
let pendingSwitch: ThemeSwitch | null = null
let relayBound = false

function createTransitionStyle(): HTMLStyleElement {
  const style = document.createElement('style')
  style.dataset.themeTransition = ''
  // Keep both snapshots and the live page on the same color scheme as they render.
  style.textContent = '*, *::before, *::after { transition: none !important; }'
  document.head.appendChild(style)
  return style
}

/** Paint palette tokens and Vue updates together without per-control CSS interpolation. */
export function applyPaletteChange(update: () => void): void {
  const style = createTransitionStyle()
  try {
    update()
  } finally {
    void nextTick().then(afterThemePaint).finally(() => style.remove())
  }
}

/** 毛玻璃判定结果：命中的属性名，未命中为 null。 */
type GlassVerdict = { key: string; own: string | null; before: string | null; after: string | null }

/** 每个元素记住上一次的判定，避免每次切换都整页读计算样式。 */
const glassVerdicts = new WeakMap<Element, GlassVerdict>()

/** 判定条件：class 或视口宽度变了才需要重新读计算样式（毛玻璃规则与主题无关）。 */
function glassVerdictKey(element: Element): string {
  return (element.getAttribute('class') ?? '') + '\u0000' + window.innerWidth
}

function readGlassVerdict(element: Element, key: string): GlassVerdict {
  const verdict: GlassVerdict = { key, own: null, before: null, after: null }
  for (const pseudo of ['', '::before', '::after'] as const) {
    const computed = getComputedStyle(element, pseudo || null)
    if (pseudo && (computed.content === 'none' || computed.content === 'normal')) continue
    if (computed.display === 'none' || !computed.backdropFilter || computed.backdropFilter === 'none') continue
    const slot = pseudo === '' ? 'own' : pseudo === '::before' ? 'before' : 'after'
    verdict[slot] = 'data-st-vt-glass' + (pseudo ? '-' + pseudo.slice(2) : '')
  }
  glassVerdicts.set(element, verdict)
  return verdict
}

/** 找出页面上所有毛玻璃表面，包含伪元素。 */
function findGlassSurfaces(): Array<[Element, string]> {
  const surfaces: Array<[Element, string]> = []
  for (const element of document.querySelectorAll('body, body *')) {
    const key = glassVerdictKey(element)
    const cached = glassVerdicts.get(element)
    const verdict = cached && cached.key === key ? cached : readGlassVerdict(element, key)
    for (const slot of ['own', 'before', 'after'] as const) {
      const attribute = verdict[slot]
      if (attribute) surfaces.push([element, attribute])
    }
  }
  return surfaces
}

/** 空闲时预热扫描，第一次切换就不用等整页读计算样式。 */
function warmGlassVerdicts(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const run = () => {
    findGlassSurfaces()
  }
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => void }).requestIdleCallback
  if (typeof idle === 'function') idle(run, { timeout: 3000 })
  else window.setTimeout(run, 1500)
}

/** Snapshot capture must not resample live translucent surfaces. Include pseudo-elements. */
function freezeGlass(style: HTMLStyleElement): () => void {
  const surfaces = findGlassSurfaces()
  for (const [element, attribute] of surfaces) element.setAttribute(attribute, '')
  style.textContent += '\n' + [
    '[data-st-vt-glass], [data-st-vt-glass-before]::before, [data-st-vt-glass-after]::after {',
    '  backdrop-filter: none !important; -webkit-backdrop-filter: none !important;',
    '  background: var(--st-bg) !important;',
    '}',
  ].join('\n')
  return () => {
    for (const [element, attribute] of surfaces) element.removeAttribute(attribute)
  }
}

/**
 * 圆形揭示：明暗都从点击位置长出目标主题的圆点。
 * 旧快照是静态底图铺满整屏，新快照实时渲染并裁成圆点盖在上面。
 * 早期实现在切到亮色时反向收缩旧快照，会先整屏变暗再收拢，看着像闪烁。
 */
function revealStyle(x: number, y: number): string {
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  const inner = 'circle(0px at ' + x + 'px ' + y + 'px)'
  const outer = 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'
  return [
    '::view-transition { background: transparent !important; }',
    '::view-transition-group(root), ::view-transition-image-pair(root) { animation: none; backdrop-filter: none !important; }',
    '::view-transition-old(root), ::view-transition-new(root) { animation: none; mix-blend-mode: normal; backdrop-filter: none !important; }',
    '@keyframes st-theme-reveal { from { clip-path: ' + inner + '; } to { clip-path: ' + outer + '; } }',
    '::view-transition-new(root) { z-index: 1; animation: st-theme-reveal ' + DURATION + 'ms ease-in-out both; }',
  ].join('\n')
}

function relayThemeClick(event: MouseEvent): void {
  if (!capturing || (event.target !== document.documentElement && event.target !== document.body)) return
  for (const control of document.querySelectorAll<HTMLElement>('[data-theme-control]')) {
    const { left, right, top, bottom } = control.getBoundingClientRect()
    if (right <= left || bottom <= top) continue
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) continue
    event.preventDefault()
    event.stopImmediatePropagation()
    control.dispatchEvent(new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      clientX: event.clientX,
      clientY: event.clientY,
      button: 0,
      view: window,
    }))
    return
  }
}

/** Keep color transitions disabled through the paint of the new colors. */
function afterThemePaint(): Promise<void> {
  return new Promise((resolve) => {
    const fallback = window.setTimeout(resolve, 100)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      window.clearTimeout(fallback)
      resolve()
    }))
  })
}

async function runThemeSwitch(request: ThemeSwitch): Promise<void> {
  const { theme, origin } = request
  const style = createTransitionStyle()
  let releaseGlass: (() => void) | undefined
  try {
    if (origin && typeof document.startViewTransition === 'function' &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (!relayBound) {
        document.addEventListener('click', relayThemeClick, true)
        relayBound = true
      }
      releaseGlass = freezeGlass(style)
      style.textContent += '\n' + revealStyle(origin.x, origin.y)
      try {
        const transition = document.startViewTransition(async () => {
          // A second choice can arrive before the first screenshot is ready.
          if (pendingSwitch && pendingSwitch.theme !== theme) {
            transition.skipTransition()
            return
          }
          applyResolvedTheme(theme)
          await nextTick()
        })
        capturing = true
        const timeout = window.setTimeout(() => transition.skipTransition(), 1000)
        void transition.ready.catch(() => undefined)
        void transition.updateCallbackDone.catch(() => undefined)
        try {
          await transition.finished
          return
        } finally {
          capturing = false
          window.clearTimeout(timeout)
        }
      } catch {
        // A browser that rejects capture still applies the current request without animation.
      }
    }
    if (!pendingSwitch || pendingSwitch.theme === theme) {
      applyResolvedTheme(theme)
      await nextTick()
      await afterThemePaint()
    }
  } finally {
    releaseGlass?.()
    style.remove()
  }
}

function requestThemeSwitch(request: ThemeSwitch): void {
  pendingSwitch = request
  if (!switching) void flushThemeSwitches()
}

async function flushThemeSwitches(): Promise<void> {
  switching = true
  try {
    while (pendingSwitch) {
      const request = pendingSwitch
      pendingSwitch = null
      if (request.theme !== currentTheme()) await runThemeSwitch(request)
    }
  } finally {
    switching = false
  }
}

/** 保存偏好，支持动画时从点击位置揭示目标主题。 */
export function setThemePreference(
  preference: ThemePreference,
  origin?: { x: number; y: number } | null,
): ThemeName {
  const theme = resolveTheme(preference)
  writePreference(preference)
  requestThemeSwitch({
    theme,
    origin: origin ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 },
  })
  notifyThemeChange(preference)
  return theme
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
    requestThemeSwitch({ theme })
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

// 空闲时预热毛玻璃扫描，第一次切换就不用等整页读计算样式。
warmGlassVerdicts()
