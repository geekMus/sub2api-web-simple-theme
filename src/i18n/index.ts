import { createI18n } from 'vue-i18n'
import { LOCALE_STORAGE_KEY } from './localeKey'

type LocaleCode = 'en' | 'zh'

type LocaleMessages = Record<string, any>

const LOCALE_KEY = LOCALE_STORAGE_KEY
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
const localeRequests = new Map<LocaleCode, Promise<void>>()
let i18nReady = false
const loadedAdminLocales = new Set<LocaleCode>()
const adminRequests = new Map<LocaleCode, Promise<boolean>>()
/** 是否请求过管理端文案（用于切语言时同步补载，避免管理端页面回退成 key） */
let adminMessagesRequested = false

/**
 * 加载某语言的基础文案。
 *
 * 并发安全：同一个语言只下载一次。这一点很关键——`loadAdminMessages()` 会先
 * 等基础包落地再合并管理端文案；如果两边各自加载，后完成的 `setLocaleMessage`
 * 会把已合并的管理端文案整包覆盖掉（首屏直开管理端时可能发生）。
 */
export async function loadLocaleMessages(locale: LocaleCode): Promise<void> {
  if (loadedLocales.has(locale)) {
    return
  }

  const pending = localeRequests.get(locale)
  if (pending) return pending

  const task = localeLoaders[locale]()
    .then((module) => {
      i18n.global.setLocaleMessage(locale, module.default)
      loadedLocales.add(locale)
    })
    .finally(() => {
      localeRequests.delete(locale)
    })

  localeRequests.set(locale, task)
  return task
}

/**
 * 按需加载当前语言的管理端全量文案并深合并。
 *
 * 幂等、并发安全；失败不抛出（返回 false）——管理端页面会显示 key，
 * 但不会因此白屏；切语言时据此保持原语言，避免切到一半缺文案。
 */
export async function loadAdminMessages(locale: LocaleCode = getLocale()): Promise<boolean> {
  adminMessagesRequested = true
  if (loadedAdminLocales.has(locale)) return true

  const pending = adminRequests.get(locale)
  if (pending) return pending

  const task: Promise<boolean> = (async () => {
    // 必须先把基础包落地：mergeLocaleMessage 之后若再执行 setLocaleMessage，
    // 已合并的管理端文案会被整包替换掉（直开 /admin 的启动竞态）。
    try {
      await loadLocaleMessages(locale)
    } catch (error) {
      console.error('[i18n] 基础语言包加载失败', error)
      return false
    }

    return adminLocaleLoaders[locale]()
      .then((module) => {
        i18n.global.mergeLocaleMessage(locale, { admin: module.default })
        loadedAdminLocales.add(locale)
        return true
      })
      .catch((error) => {
        console.error('[i18n] 管理端语言包加载失败', error)
        return false
      })
      .finally(() => {
        adminRequests.delete(locale)
      })
  })()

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

  // 管理端页面正在显示时，必须先把新语言的全量管理端文案合进来再切 locale：
  // 先切会按新语言重渲染一轮，而 admin.* 全量包还在下载，期间露出原始 key。
  // 加载失败就保持当前语言（半套文案比不切更糟），普通用户不受影响。
  if (adminMessagesRequested) {
    const adminReady = await loadAdminMessages(locale)
    if (!adminReady) return
  }

  i18n.global.locale.value = locale
  localStorage.setItem(LOCALE_KEY, locale)
  document.documentElement.setAttribute('lang', locale)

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
