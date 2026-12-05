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

/** Wait for the next rendered frame (short fallback for hidden tabs). */
function nextFrame() {
  return new Promise<void>(resolve => {
    const fallback = window.setTimeout(resolve, 50)
    requestAnimationFrame(() => {
      window.clearTimeout(fallback)
      resolve()
    })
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
  // 暗转亮的反向圆形遮罩参数
  root.style.setProperty('--theme-hole-x', x + 'px')
  root.style.setProperty('--theme-hole-y', y + 'px')
  root.style.setProperty('--theme-hole-large', radius + 'px')
  // 快照接管前记录旧主题底色，作为过渡层兜底，避免首帧/末帧漏出新主题
  const bodyCanvas = getComputedStyle(document.body).backgroundColor
  root.style.setProperty('--theme-canvas-fallback', bodyCanvas === 'rgba(0, 0, 0, 0)' ? getComputedStyle(root).backgroundColor : bodyCanvas)
  root.dataset.themeTransition = theme === 'dark' ? 'expand' : 'contract'
  const clickRelay = new AbortController()
  const previousPreference = preference.value
  try {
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
        item => 'animationName' in item && String(item.animationName).startsWith('st-theme-radius'),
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
    delete root.dataset.themeTransition
    root.style.removeProperty('--theme-clip-small')
    root.style.removeProperty('--theme-clip-large')
    root.style.removeProperty('--theme-hole-x')
    root.style.removeProperty('--theme-hole-y')
    root.style.removeProperty('--theme-hole-large')
    root.style.removeProperty('--theme-canvas-fallback')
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
    // 暗转亮时先让旧暗色快照接管两帧再提交亮色：
    // 否则刚提交的亮色页面会抢在快照之前露出来，形成一次亮色闪屏。
    if (from === 'dark' && theme === 'light') await nextFrame()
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
