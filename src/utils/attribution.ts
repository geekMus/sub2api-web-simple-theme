/*!
 * sub2api-web-simple-theme · Copyright (c) 2026 geekMus · LGPL-3.0-or-later
 * Source: https://github.com/geekMus/sub2api-web-simple-theme
 * Upstream UI: sub2api (https://github.com/Wei-Shaw/sub2api) · Copyright (c) 2026 Wesley Liddick
 */

/**
 * 项目归属信息（隐形版权）。
 *
 * 常量由 `scripts/sync-attribution.ts` 从 package.json / NOTICE / upstream.lock.json
 * 生成到 `attribution.generated.ts`，这里只负责运行时展示，避免多处硬编码。
 * 使用位置：
 * - `index.html` 的注释 / meta / body data 属性（构建产物同样保留）；
 * - 浏览器控制台启动 banner；
 * - 演示站首页页脚的仓库入口与演示站公告里的源码链接（只取 repository 字段，
 *   用户自己部署时也指向本项目，不会暴露成私有地址）。
 */
import { ATTRIBUTION } from './attribution.generated'

export { ATTRIBUTION }

interface BuildVersionInfo {
  frontendVersion?: string
  commit?: string | null
  branch?: string | null
  buildTime?: string | null
  release?: boolean
  upstreamVersion?: string
  upstreamRef?: string
}

/** 构建信息（CalVer + commit）由 scripts/build-version.ts 写进 dist/index.html。 */
export type AttributionInfo = typeof ATTRIBUTION & {
  version: string
  commit: string | null
  branch: string | null
  buildTime: string | null
  release: boolean | null
}

/**
 * 读取构建注入的版本信息。
 * 开发环境没有 #app-version-info，版本号按 MarkPic 的约定显示为 dev。
 */
function readBuildVersionInfo(): BuildVersionInfo | null {
  if (typeof document === 'undefined') return null
  const node = document.getElementById('app-version-info')
  if (!node?.textContent) return null
  try {
    return JSON.parse(node.textContent) as BuildVersionInfo
  } catch {
    return null
  }
}

const buildVersionInfo = readBuildVersionInfo()
export const APP_VERSION = buildVersionInfo?.frontendVersion ?? 'dev'
export const APP_COMMIT = buildVersionInfo?.commit ?? null

function attributionInfo(): AttributionInfo {
  return {
    ...ATTRIBUTION,
    version: APP_VERSION,
    commit: APP_COMMIT,
    branch: buildVersionInfo?.branch ?? null,
    buildTime: buildVersionInfo?.buildTime ?? null,
    release: buildVersionInfo?.release ?? null,
  }
}

declare global {
  interface Window {
    /** 控制台可查的项目归属信息（只读）。 */
    __SIMPLE_THEME_ATTRIBUTION__?: AttributionInfo
  }
}

/** 把结构化归属信息挂到 window，控制台输入 `__SIMPLE_THEME_ATTRIBUTION__` 即可查看。 */
export function exposeAttribution(): void {
  if (typeof window === 'undefined') return
  try {
    Object.defineProperty(window, '__SIMPLE_THEME_ATTRIBUTION__', {
      value: attributionInfo(),
      writable: false,
      configurable: false,
      enumerable: false,
    })
  } catch {
    // 极端情况下（属性已存在）忽略，不影响页面。
  }
}

/** 控制台启动 banner：不影响页面渲染，仅开发者可见。 */
export function printAttributionBanner(): void {
  if (typeof console === 'undefined') return
  const badge = 'background:#2563eb;color:#fff;font-weight:600;padding:2px 6px;border-radius:4px'
  const plain = 'color:#6b7280'
  const label = 'color:#9ca3af'
  const value = 'color:#2563eb;text-decoration:underline'
  const info = attributionInfo()
  const versionLabel = info.version + (info.commit ? ' (' + info.commit + ')' : '')
  console.log(
    '%c' + ATTRIBUTION.name + '%c ' + versionLabel + ' · ' + ATTRIBUTION.copyright + ' · ' + ATTRIBUTION.license,
    badge,
    plain,
  )
  console.log('%c源码仓库%c ' + ATTRIBUTION.repository, label, value)
  console.log(
    '%c上游 UI: ' + ATTRIBUTION.upstreamName + ' (' + ATTRIBUTION.upstreamRepository + ') · ' +
      ATTRIBUTION.upstreamVersion + ' · ' + ATTRIBUTION.upstreamCopyright + ' · ' + ATTRIBUTION.license +
      '%c\n详见仓库根目录 NOTICE 与 LICENSE；控制台输入 __SIMPLE_THEME_ATTRIBUTION__ 查看结构化归属信息。',
    label,
    '',
  )
}

/** 一次性写入：控制台 banner + window 结构化归属。 */
export function installAttribution(): void {
  exposeAttribution()
  printAttributionBanner()
  // 生产构建会生成 /version.json 与构建 meta；开发环境没有这个文件，只在生产提示查阅方式。
  if (import.meta.env.PROD && typeof console !== 'undefined') {
    console.log(
      '%c版本信息%c /version.json · meta[name=version|upstream-version|build-commit|build-time] · #app-version-info',
      'color:#9ca3af',
      'color:#2563eb;text-decoration:underline',
    )
  }
}
