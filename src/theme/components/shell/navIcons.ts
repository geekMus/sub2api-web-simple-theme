/**
 * 用户端导航图标（24×24 线性图标路径）
 * ------------------------------------------------------------------
 * 侧栏、移动抽屉、页面标题与顶栏账户菜单共用同一份映射，避免各自维护后
 * 出现「某个入口掉回默认方块」的情况。
 */
export const NAV_ICONS: Record<string, string[]> = {
  '/activities': ['M5 5h14v15H5z', 'M8 3v4m8-4v4M5 10h14', 'M9 14h2m2 0h2'],
  '/faq': ['M12 6.5c-2.5-2-5.5-2.6-9-1v13c3.5-1.6 6.5-1 9 1 2.5-2 5.5-2.6 9-1v-13c-3.5-1.6-6.5-1-9 1z', 'M12 6.5v13'],
  '/dashboard': ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
  '/keys': ['M14.5 4.5l5 5-3 3-1.5-1.5', 'M7.5 9.5l-3 3 2 2 3-3', 'M9.5 3.5l3 3', 'M3.5 12.5l3 3'],
  '/topup': ['M3 8.5h18V18H3z', 'M3 11.5h18', 'M6.5 15h3.5', 'M17 3.5v4', 'M15 5.5h4'],
  '/topup/balance': ['M4 6.5h16v11H4z', 'M4 10h16', 'M7 14h4', 'M15.5 14h1.5'],
  '/usage': ['M4 19V5', 'M4 19h16', 'M8 15l3.5-4 3 2.5L20 8'],
  '/purchase': ['M3 7.5h18v9H3z', 'M3 10.5h18', 'M8.5 14.5h3'],
  '/subscriptions': ['M12 3l2.6 5.6 6.1.8-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.4l6.1-.8z'],
  '/model-plaza': ['M12 3l7 4v10l-7 4-7-4V7z', 'M12 12v9', 'M5 7l7 5 7-5'],
  '/available-channels': ['M4 6h16', 'M4 12h16', 'M4 18h16'],
  '/batch-image': ['M4 5h16v14H4z', 'M8 13l2.2-2.6L12 12.8l2.3-3.3L18 14', 'M8 9h.01'],
  '/orders': ['M5 4h14v16H5z', 'M8 4v2h8V4', 'M8 10h8', 'M8 14h5'],
  '/redeem': ['M4 9h16v10H4z', 'M3 6h18v3H3z', 'M12 6v13', 'M12 6c-1.8 0-3.5-.9-3.5-2.4S10.2 2 12 4.5c1.8-2.5 3.5-1.4 3.5.1S13.8 6 12 6z'],
  '/affiliate': ['M8 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7z', 'M2.5 19c0-3.3 2.5-5 5.5-5s5.5 1.7 5.5 5', 'M16 11a3 3 0 100-6 3 3 0 000 6z', 'M15.5 14c2.8 0 5 1.6 5 4.5'],
  '/monitor': ['M3 12h3.5L9.5 5l4.5 14L16.5 12H21'],
  '/settings/mcp': ['M4 7h16v10H4z', 'M8 7V5h8v2', 'M8 12h.01', 'M12 12h.01', 'M16 12h.01'],
  '/profile': ['M12 12a4 4 0 100-8 4 4 0 000 8z', 'M4.5 20c0-3.6 3.4-5.5 7.5-5.5s7.5 1.9 7.5 5.5'],
}

export const ACCOUNT_ICONS: Record<string, string[]> = {
  '/profile': ['M12 12a4 4 0 100-8 4 4 0 000 8z', 'M4.5 20c0-3.6 3.4-5.5 7.5-5.5s7.5 1.9 7.5 5.5'],
  '/orders': ['M5 4h14v16H5z', 'M8 4v2h8V4', 'M8 10h8', 'M8 14h5'],
  '/redeem': ['M4 9h16v10H4z', 'M3 6h18v3H3z', 'M12 6v13', 'M12 6c-1.8 0-3.5-.9-3.5-2.4S10.2 2 12 4.5c1.8-2.5 3.5-1.4 3.5.1S13.8 6 12 6z'],
  '/affiliate': ['M8 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7z', 'M2.5 19c0-3.3 2.5-5 5.5-5s5.5 1.7 5.5 5', 'M16 11a3 3 0 100-6 3 3 0 000 6z', 'M15.5 14c2.8 0 5 1.6 5 4.5'],
  '/settings/mcp': ['M4 7h16v10H4z', 'M8 7V5h8v2', 'M8 12h.01', 'M12 12h.01', 'M16 12h.01'],
  '/admin/dashboard': ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
}

const CUSTOM_PAGE_ICON = ['M6 3h9l4 4v14H6z', 'M15 3v4h4', 'M9 12h7', 'M9 16h5']

export function iconForNav(to: string): string[] {
  if (to.startsWith('/custom/')) return CUSTOM_PAGE_ICON
  return NAV_ICONS[to] ?? ['M4 4h16v16H4z']
}

export function iconForAccount(to: string): string[] {
  return ACCOUNT_ICONS[to] ?? ['M4 4h16v16H4z']
}
