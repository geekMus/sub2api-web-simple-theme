/**
 * 用户端导航图标映射（Heroicons 24/outline 名称）
 * ------------------------------------------------------------------
 * 侧栏、移动抽屉、页面标题与顶栏账户菜单共用同一份映射，避免各自维护后
 * 出现「某个入口掉回默认方块」的情况。
 *
 * 这里只存**图标名**，真正的 SVG 由 components/icons/Icon.vue 统一渲染
 * （Heroicons 24/outline，24px 网格、1.5 描边、圆角端点）。
 * 以前这里存的是手写 path，和组件库的几何语言不一致，图标粗细、留白都对不齐。
 */

import type { IconName } from '@/theme/components/icons'

/** 侧栏 / 抽屉 / 页面标题用的图标名 */
export const NAV_ICONS: Record<string, IconName> = {
  // —— 工作台 ——
  '/dashboard': 'grid',
  '/keys': 'key',
  '/settings/mcp': 'mcp',
  '/batch-image': 'cards',
  '/usage': 'chart',

  // —— 模型与渠道 ——
  '/model-plaza': 'cube',
  '/available-channels': 'server',
  '/monitor': 'trendingUp',

  // —— 我的账户 ——
  '/profile': 'user',
  '/topup': 'creditCard',
  '/topup/balance': 'creditCard',
  '/purchase': 'creditCard',
  '/subscriptions': 'badge',
  '/orders': 'document',
  '/redeem': 'gift',
  '/affiliate': 'users',

  // —— 管理端入口 ——
  '/admin/dashboard': 'shield',
}

/** 顶栏账户菜单用的图标名 */
export const ACCOUNT_ICONS: Record<string, IconName> = {
  '/profile': 'user',
  '/orders': 'document',
  '/redeem': 'gift',
  '/affiliate': 'users',
  '/settings/mcp': 'mcp',
  '/admin/dashboard': 'grid',
}

/** 自定义页面（后台配置的卡片入口）统一用文档图标 */
const CUSTOM_PAGE_ICON: IconName = 'document'
/** 映射缺失时的兜底图标，保证入口永远有图标 */
const FALLBACK_ICON: IconName = 'grid'

export function iconForNav(to: string): IconName {
  if (to.startsWith('/custom/')) return CUSTOM_PAGE_ICON
  return NAV_ICONS[to] ?? FALLBACK_ICON
}

export function iconForAccount(to: string): IconName {
  return ACCOUNT_ICONS[to] ?? FALLBACK_ICON
}
