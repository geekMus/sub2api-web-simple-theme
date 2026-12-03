/**
 * 北辰官方 QQ 群信息，KeysView 的 QQGroupCard 与仪表盘加群卡片共用。
 */

export const QQ_GROUP_ID = '1130040804'

// 官方加群链接：QQ 客户端「群资料 → 分享 → 复制链接」生成，k/authKey 为群专属凭据，有时效（约 7 天）。
// 失效后在 QQ 里重新生成并替换此链接；不要退回 mqqapi:// 之类的 scheme——最新版 NTQQ 桌面端不响应，
// 由 qm.qq.com 官方中间页负责唤起客户端是唯一随版本更新持续维护的路径。
export const QQ_GROUP_JOIN_URL =
  'https://qm.qq.com/cgi-bin/qm/qr?_wv=1027&k=-cMD2EengT9hedFlP3DwGa9OUy35olor&authKey=DGDaSvfocxXWwg1Ulube8BAgBTCUKa0MttyrM7DbzaJUnC03diWtkHxQAejy0%2Bev&noverify=0&group_code=1130040804'
