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

/**
 * 主题动画库（约 41 kB 源码）只在带点击坐标的切换里用；
 * 首次挂载只应用主题类，不需要它。动态 import 让首屏不下载这个包。
 *
 * CIRCLE + reverse:'auto' 即亮转暗展开、暗转亮收拢。
 */
async function loadThemeAnimation() {
  const { runThemeTransition, ThemeAnimationType } = await import('theme-switch-animation')
  return {
    runThemeTransition,
    animationOptions: {
      animationType: ThemeAnimationType.CIRCLE,
      darkClassName: 'dark',
      duration: 300,
      easing: 'cubic-bezier(0.35, 0, 0.35, 1)',
      reverse: 'auto' as const,
    },
  }
}

/** 键盘切换没有点击坐标时，用 0 尺寸矩形把圆心锚在按钮中心。 */
function pointTrigger(origin: ThemeOrigin) {
  return {
    getBoundingClientRect: () => ({ left: origin.x, top: origin.y, width: 0, height: 0 }),
  }
}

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

async function applyRequest({ preference: value, origin }: ThemeRequest) {
  const theme = resolveTheme(value)
  if ((document.documentElement.classList.contains('dark') ? 'dark' : 'light') === theme) {
    commitTheme(value, theme)
    return
  }

  const release = suppressColorTransitions()
  const clickRelay = new AbortController()
  let committed = false
  const update = async () => {
    commitTheme(value, theme)
    committed = true
    await nextTick()
    // Chart wrappers schedule their canvas updates after the Vue flush.
    await nextTick()
  }

  try {
    if (origin) {
      preserveThemeControlClicks(origin.control, clickRelay.signal)
      const { runThemeTransition, animationOptions } = await loadThemeAnimation()
      const { finished } = runThemeTransition({
        domUpdate: update,
        trigger: origin.control ?? pointTrigger(origin),
        nextIsDark: theme === 'dark',
        options: animationOptions,
      })
      await finished
      return
    }
    await update()
    await afterPaint()
  } catch {
    // A failed capture falls back to applying the same theme directly.
    if (!committed) await update()
    await afterPaint()
  } finally {
    clickRelay.abort()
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
  if (!switching) void flushRequests()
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
