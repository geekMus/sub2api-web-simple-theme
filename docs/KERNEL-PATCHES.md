# 内核补丁登记

内核区：`src/{api,types,stores,i18n,utils,composables,constants}/` 与 `src/style.css`。来自上游 sub2api 的 `frontend/src`（默认快照在 `.devstack/upstream`），只允许登记过的本地改动；`src/api/**`、`src/types/**` 仍视为冻结契约。

改内核文件后：修改代码 → 在下表补登记 → 运行 `bun run check:kernel`。未登记或登记过期都会失败。

## 补丁

| 文件 | 改动摘要 | 原因 |
| --- | --- | --- |
| `composables/useBatchImageAccess.ts` | 批量生图权限缓存按用户隔离并合并并发读取 | 控制台导航与仪表盘共用权限检查 |
| `composables/useOnboardingTour.ts` | 引导步骤改为从 `@/constants/onboardingSteps` 引入 | 避免内核反向依赖 upstream |
| `i18n/index.ts` | 页签标题同步拆到 `i18n/syncDocumentTitle.ts` | 避免动态 import 产生分包警告 |
| `i18n/locales/en/admin/settings.ts` | 补全 CC Switch 导入开关文案 | 与用户端快捷导入名称一致 |
| `i18n/locales/en/channelMonitorV2.ts` | 新增 V2 渠道卡片、列表、详情和图表快捷键文案 | 用户端渠道状态需要英文 |
| `i18n/locales/en/common.ts` | `auth.errors` 覆盖登录、注册、重置密码、会话、token、验证码错误 | 避免后端英文错误直接透出 |
| `i18n/locales/en/dashboard.ts` | 新增密钥、兑换、订阅、活动、快捷导入等用户端 key | 用户端页面文案 |
| `i18n/locales/en/landing.ts` | 新增 `keyUsage.errors` | 密钥用量查询失败提示 |
| `i18n/locales/en/misc.ts` | 新增 `announcements.detail` | 公告详情按钮 |
| `i18n/locales/zh/admin/settings.ts` | 补全 CC Switch 导入开关文案 | 与用户端快捷导入名称一致 |
| `i18n/locales/zh/batchImage.ts` | 补 `list.selectJob` 复选框无障碍文案 | 批量任务行选择框需要可访问名称 |
| `i18n/locales/en/batchImage.ts` | 补 `list.selectJob` 复选框无障碍文案 | 批量任务行选择框需要可访问名称 |
| `i18n/locales/zh/channelMonitorV2.ts` | 新增 V2 渠道卡片、列表、详情和图表快捷键文案 | 用户端渠道状态需要中文 |
| `i18n/locales/zh/common.ts` | 同步 `auth.errors` 中文错误表 | 与英文 key 对应 |
| `i18n/locales/zh/dashboard.ts` | 同步密钥、兑换、订阅、活动、快捷导入等用户端 key | 与英文 key 对应 |
| `i18n/locales/zh/landing.ts` | 同步 `keyUsage.errors` | 与英文 key 对应 |
| `i18n/locales/zh/misc.ts` | 同步 `announcements.detail` | 与英文 key 对应 |
| `stores/announcements.ts` | 移除弹窗队列，只取最新一条未读公告 | 避免旧公告重复弹出 |
| `types/index.ts` | `PublicSettings` 增加 `purchase_subscription_enabled` | 控制购买订阅入口；字段由后端提供，需求登记见 `docs/UI-REQUESTS.md` |
| `utils/format.ts` | `formatCurrency` 使用 `narrowSymbol` | 中文环境统一显示 `$` |
| `utils/keyGroupProviders.ts` | 增加 `groupMatchesKeyProvider`，`composite` 匹配所有厂商 | 创建密钥时可选混合平台分组 |
| `utils/proxyExpiry.ts` | 注释措辞调整 | 项目不写单元测试 |
| `utils/siteBillingMode.ts` | 计费能力支持 `purchase_subscription_enabled`，关闭时返回 `recharge_only` | 与后台开关保持一致 |

## 本地新增文件

以下文件上游没有，不计入补丁：

- `composables/copy/{auth,billing,misc,userCore}.ts`
- `composables/{useBoundaryFloating,useNavLinks,useSimpleCopy,useTabBarNav,useUserShell}.ts`
- `constants/onboardingSteps.ts`、`i18n/syncDocumentTitle.ts`
- `utils/{agentImport,attribution,attribution.generated,theme-transition}.ts`

## 本地删除（上游遗留）

以下上游文件在本主题里从入口不可达（用户端页面由 theme 接管），已删除；
`check:kernel` 会把它们列为「上游有、我们没有」，属预期。

- `composables/useForm.ts`
- `utils/codexCatalogConfig.ts`

`api/codex.ts` 同样不可达，但 `src/api/**` 是冻结契约，等上游删除后随同步消失。

## 校验

```bash
bun run check:kernel
bun run check:kernel -- --json
```

脚本比较本地内核与 `.devstack/upstream/frontend/src`；可用 `--source <dir>` 指定已有上游快照。
