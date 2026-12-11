import { createI18n } from 'vue-i18n'

type LocaleCode = 'en' | 'zh'

type LocaleMessages = Record<string, any>

const LOCALE_KEY = 'sub2api_locale'
const DEFAULT_LOCALE: LocaleCode = 'en'

const localeLoaders: Record<LocaleCode, () => Promise<{ default: LocaleMessages }>> = {
  en: () => import('./locales/en'),
  zh: () => import('./locales/zh')
}

/**
 * 管理端文案单独成包，不进首屏。
 *
 * 管理端命名空间占整份语言包约七成（zh 约 121 kB gzip、en 约 110 kB）。
 * 首屏只带用户端会用到的一小部分（locales/<lang>/admin/base.ts），
 * 进入管理端路由时再深合并全量，普通用户完全不下这个包。
 */
const adminLocaleLoaders: Record<LocaleCode, () => Promise<{ default: LocaleMessages }>> = {
  en: () => import('./locales/en/admin'),
  zh: () => import('./locales/zh/admin')
}

function isLocaleCode(value: string): value is LocaleCode {
  return value === 'en' || value === 'zh'
}

function getDefaultLocale(): LocaleCode {
  const saved = localStorage.getItem(LOCALE_KEY)
  if (saved && isLocaleCode(saved)) {
    return saved
  }

  const browserLang = navigator.language.toLowerCase()
  if (browserLang.startsWith('zh')) {
    return 'zh'
  }

  return DEFAULT_LOCALE
}

export const i18n = createI18n({
  legacy: false,
  locale: getDefaultLocale(),
  fallbackLocale: DEFAULT_LOCALE,
  messages: {},
  // 禁用 HTML 消息警告 - 引导步骤使用富文本内容（driver.js 支持 HTML）
  // 这些内容是内部定义的，不存在 XSS 风险
  warnHtmlMessage: false
})

const loadedLocales = new Set<LocaleCode>()
let i18nReady = false
const loadedAdminLocales = new Set<LocaleCode>()
const adminRequests = new Map<LocaleCode, Promise<void>>()
/** 是否请求过管理端文案（用于切语言时同步补载，避免管理端页面回退成 key） */
let adminMessagesRequested = false

export async function loadLocaleMessages(locale: LocaleCode): Promise<void> {
  if (loadedLocales.has(locale)) {
    return
  }

  const loader = localeLoaders[locale]
  const module = await loader()
  i18n.global.setLocaleMessage(locale, module.default)
  loadedLocales.add(locale)
}

/**
 * 按需加载当前语言的管理端全量文案并深合并。
 *
 * 幂等、并发安全；失败不抛出——管理端页面会显示 key，但不会因此白屏。
 */
export async function loadAdminMessages(locale: LocaleCode = getLocale()): Promise<void> {
  adminMessagesRequested = true
  if (loadedAdminLocales.has(locale)) return

  const pending = adminRequests.get(locale)
  if (pending) return pending

  const task = adminLocaleLoaders[locale]()
    .then((module) => {
      i18n.global.mergeLocaleMessage(locale, { admin: module.default })
      loadedAdminLocales.add(locale)
    })
    .catch((error) => {
      console.error('[i18n] 管理端语言包加载失败', error)
    })
    .finally(() => {
      adminRequests.delete(locale)
    })

  adminRequests.set(locale, task)
  return task
}

/**
 * 首屏基础文案是否已就绪。
 *
 * 首次导航与语言包并行下载，路由守卫里的页签标题在文案到位前不解析，
 * 避免先闪一串 key。标题随后由 App.vue 的 watcher 统一写入。
 */
export function isI18nReady(): boolean {
  return i18nReady
}

export async function initI18n(): Promise<void> {
  const current = getLocale()
  await loadLocaleMessages(current)
  document.documentElement.setAttribute('lang', current)
  i18nReady = true
}

export async function setLocale(locale: string): Promise<void> {
  if (!isLocaleCode(locale)) {
    return
  }

  await loadLocaleMessages(locale)
  i18n.global.locale.value = locale
  localStorage.setItem(LOCALE_KEY, locale)
  document.documentElement.setAttribute('lang', locale)

  // 之前进过管理端就补载新语言的全量文案；普通用户切语言不触发。
  if (adminMessagesRequested) await loadAdminMessages(locale)

  // 同步更新浏览器页签标题，使其跟随语言切换。
  // 这些依赖在仓库其它地方都是静态导入，这里再逐个动态 import 会让 Rollup 为每个模块
  // 报一条分包警告；统一收进一个只被本文件动态加载的模块。
  const { syncDocumentTitle } = await import('./syncDocumentTitle')
  syncDocumentTitle()
}

export function getLocale(): LocaleCode {
  const current = i18n.global.locale.value
  return isLocaleCode(current) ? current : DEFAULT_LOCALE
}

export const availableLocales = [
  { code: 'en', name: 'English', flag: '🇺🇸' },
  { code: 'zh', name: '中文', flag: '🇨🇳' }
] as const

export default i18n
