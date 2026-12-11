/**
 * 语言偏好的 localStorage 键。
 *
 * i18n 运行时与构建期预载脚本共用同一个值：预载脚本要在入口执行前
 * 读出用户偏好，写错键会读不到、白下另一种语言。改这里只需改一处。
 */
export const LOCALE_STORAGE_KEY = 'sub2api_locale'
