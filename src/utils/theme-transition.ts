import { nextTick, readonly, shallowRef } from 'vue'

export type ThemeName = 'dark' | 'light'
export type ThemePreference = 'system' | ThemeName

type ThemeOrigin = { x: number; y: number; control: HTMLElement | null }
type ThemeRequest = { preference: ThemePreference; origin?: ThemeOrigin }

const storageKey = 'theme'
const preference = shallowRef<ThemePreference>('system')
const updating = shallowRef(false)
export const themePreference = readonly(preference)
export const themeUpdating = readonly(updating)

let systemDark: MediaQueryList | undefined
let pending: ThemeRequest | undefined
let switching = false
let requestedPreference: ThemePreference = 'system'
let pendingPaints = 0
let activeReveal: { from: ThemeName; animation: Animation; reversed: boolean } | undefined

function readPreference(fallback: ThemePreference): ThemePreference {
  try {
    const value = localStorage.getItem(storageKey)
    return value === 'light' || value === 'dark' ? value : 'system'
  } catch {
    return fallback
  }
}

function resolveTheme(value: ThemePreference): ThemeName {
  if (value !== 'system') return value
  return systemDark?.matches ? 'dark' : 'light'
}

function commitTheme(value: ThemePreference, theme = resolveTheme(value)) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  preference.value = value
}

function suppressColorTransitions() {
  const root = document.documentElement
  pendingPaints += 1
  root.setAttribute('data-theme-updating', '')
  updating.value = true
  return () => {
    pendingPaints -= 1
    if (!pendingPaints) {
      root.removeAttribute('data-theme-updating')
      updating.value = false
    }
  }
}

function afterPaint() {
  return new Promise<void>(resolve => {
    const fallback = window.setTimeout(resolve, 100)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      window.clearTimeout(fallback)
      resolve()
    }))
  })
}

/** Apply palette tokens and Vue updates in a single paint. */
export function applyPaletteChange(update: () => void): void {
  const release = suppressColorTransitions()
  try {
    update()
  } finally {
    void nextTick().then(afterPaint).finally(release)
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
  const run = () => findGlassSurfaces()
  const idle = (window as Window & {
    requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => void
  }).requestIdleCallback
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

function preserveThemeControlClicks(control: HTMLElement | null, signal: AbortSignal) {
  if (!control) return
  const group = control.closest('[data-theme-group]')
  const controls = group?.querySelectorAll<HTMLElement>('[data-theme-control]') ?? [control]
  // Chromium can retarget clicks to HTML while snapshots cover the page.
  // Capture before the document's outside-click handlers can close the menu.
  window.addEventListener('click', event => {
    if (!event.isTrusted || event.button !== 0 ||
        (event.target !== document.documentElement && event.target !== document.body)) return
    const { clientX, clientY } = event
    for (const item of controls) {
      if (!item.isConnected || !item.getClientRects().length) continue
      const rect = item.getBoundingClientRect()
      if (clientX < rect.left || clientX >= rect.right || clientY < rect.top || clientY >= rect.bottom) continue
      event.stopImmediatePropagation()
      item.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX, clientY, detail: 1 }))
      return
    }
  }, { capture: true, signal })
}

function steerReveal() {
  if (!activeReveal || !pending) return
  const { from, animation } = activeReveal
  if (animation.playState === 'finished') return
  const reverse = resolveTheme(pending.preference) === from
  if (reverse === activeReveal.reversed) return
  activeReveal.reversed = reverse
  if (reverse && animation.currentTime === 0) {
    // Avoid rewinding a not-yet-started animation to its far edge.
    animation.playbackRate = -1
    animation.finish()
    return
  }
  // Keep the current timeline position even when another click arrives before
  // Chromium applies the requested playback rate on the next frame.
  animation.updatePlaybackRate(reverse ? -1 : 1)
  if (animation.playState === 'paused') animation.play()
}

async function animateTheme(origin: ThemeOrigin, from: ThemeName, theme: ThemeName, update: () => Promise<void>) {
  const root = document.documentElement
  const x = Math.min(window.innerWidth, Math.max(0, origin.x))
  const y = Math.min(window.innerHeight, Math.max(0, origin.y))
  const radius = Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)))
  root.style.setProperty('--theme-clip-small', 'circle(0px at ' + x + 'px ' + y + 'px)')
  root.style.setProperty('--theme-clip-large', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)')
  // 必须先把毛玻璃换成实底，再给 html 加 data-theme-transition：
  // 后者会通过 CSS 暂时关掉 backdrop-filter，先加就读不到哪些元素需要换实底。
  const glassStyle = document.createElement('style')
  document.head.appendChild(glassStyle)
  let releaseGlass: (() => void) | null = null
  const clickRelay = new AbortController()
  const previousPreference = preference.value
  try {
    releaseGlass = freezeGlass(glassStyle)
    root.dataset.themeTransition = theme === 'dark' ? 'expand' : 'contract'
    preserveThemeControlClicks(origin.control, clickRelay.signal)
    const transition = document.startViewTransition(async () => {
      if (pending && resolveTheme(pending.preference) === from) {
        // The opposite choice arrived before the old snapshot was painted.
        const { preference: next } = pending
        pending = undefined
        commitTheme(next, from)
        transition.skipTransition()
        await nextTick()
        return
      }
      await update()
    })
    void transition.updateCallbackDone.catch(() => undefined)
    void transition.finished.catch(() => undefined)
    try {
      await transition.ready
      const animation = document.getAnimations().find(
        item => 'animationName' in item && item.animationName === 'st-theme-radius',
      )
      if (animation) {
        const reveal = { from, animation, reversed: false }
        activeReveal = reveal
        steerReveal()
        await animation.finished
        activeReveal = undefined
        const visibleTheme = reveal.reversed ? from : theme
        let settledPreference = reveal.reversed ? previousPreference : preference.value
        if (pending && resolveTheme(pending.preference) === visibleTheme) {
          settledPreference = pending.preference
          pending = undefined
        }
        if (reveal.reversed || settledPreference !== preference.value) {
          commitTheme(settledPreference, visibleTheme)
          await nextTick()
          await afterPaint()
        }
      }
    } catch {
      // The browser may skip capture when the document becomes hidden.
    }
    // Let the reveal animation finish naturally; removing the snapshots early is
    // what produced the final flash when switching to the light theme.
    await transition.finished
  } finally {
    activeReveal = undefined
    clickRelay.abort()
    releaseGlass?.()
    glassStyle.remove()
    delete root.dataset.themeTransition
    root.style.removeProperty('--theme-clip-small')
    root.style.removeProperty('--theme-clip-large')
  }
}

async function applyRequest({ preference: value, origin }: ThemeRequest) {
  const theme = resolveTheme(value)
  const from = document.documentElement.classList.contains('dark') ? 'dark' : 'light'
  if (from === theme) {
    commitTheme(value, theme)
    return
  }
  const release = suppressColorTransitions()
  let committed = false
  const update = async () => {
    commitTheme(value, theme)
    committed = true
    await nextTick()
    // Chart wrappers schedule their canvas updates after the Vue flush.
    await nextTick()
  }
  try {
    if (origin && document.visibilityState === 'visible' && typeof document.startViewTransition === 'function' &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      try {
        await animateTheme(origin, from, theme, update)
        return
      } catch {
        // A failed capture falls back to applying the same theme directly.
      }
    }
    if (!committed) await update()
    await afterPaint()
  } finally {
    release()
  }
}

async function flushRequests() {
  switching = true
  try {
    while (pending) {
      const request = pending
      pending = undefined
      await applyRequest(request)
    }
  } finally {
    switching = false
  }
}

function requestTheme(value: ThemePreference, origin?: ThemeOrigin) {
  requestedPreference = value
  pending = { preference: value, origin }
  if (switching) steerReveal()
  else void flushRequests()
}

export function getRequestedThemePreference(): ThemePreference {
  return requestedPreference
}

export function setThemePreference(value: ThemePreference, event: MouseEvent): void {
  if (value === requestedPreference) return
  try {
    localStorage.setItem(storageKey, value)
  } catch {
    // The in-memory preference still works when storage is unavailable.
  }
  const control = event.currentTarget as HTMLElement | null
  if (event.detail > 0) {
    requestTheme(value, { x: event.clientX, y: event.clientY, control })
    return
  }
  const rect = control?.getBoundingClientRect()
  requestTheme(value, {
    x: rect ? rect.left + rect.width / 2 : window.innerWidth / 2,
    y: rect ? rect.top + rect.height / 2 : window.innerHeight / 2,
    control,
  })
}

/** The upstream admin sidebar writes the same preference directly. */
export function syncStoredThemePreference(): void {
  requestTheme(readPreference(requestedPreference))
}

// 空闲时预热毛玻璃扫描，第一次切换就不用等整页读计算样式。
warmGlassVerdicts()

/** Apply the stored preference before mounting any page and subscribe once. */
export function initializeTheme(): void {
  systemDark = window.matchMedia('(prefers-color-scheme: dark)')
  requestedPreference = readPreference('system')
  commitTheme(requestedPreference)

  const onSystemChange = () => {
    const value = readPreference(requestedPreference)
    if (value === 'system') requestTheme(value)
  }
  const onStorageChange = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) syncStoredThemePreference()
  }
  const query = systemDark
  if (typeof query.addEventListener === 'function') query.addEventListener('change', onSystemChange)
  else query.addListener(onSystemChange)
  window.addEventListener('storage', onStorageChange)
  import.meta.hot?.dispose(() => {
    if (typeof query.removeEventListener === 'function') query.removeEventListener('change', onSystemChange)
    else query.removeListener(onSystemChange)
    window.removeEventListener('storage', onStorageChange)
  })
}
