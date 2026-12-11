# 内核补丁登记

内核区：`src/{api,types,stores,i18n,utils,composables,constants}/` 与 `src/style.css`。来自上游 sub2api 的 `frontend/src`（默认快照在 `.devstack/upstream`），只允许登记过的本地改动；`src/api/**`、`src/types/**` 仍视为冻结契约。

改内核文件后：修改代码 → 在下表补登记 → 运行 `bun run check:kernel`。未登记或登记过期都会失败。

## 补丁

| 文件 | 改动摘要 | 原因 |
| --- | --- | --- |
| `api/admin/riskControl.ts` | 新增 `ContentModerationExcludedAccount`、`excluded_accounts`/`excluded_account_ids` 字段与 `searchAccounts` 接口 | 上游 v0.2.28 管理端需要内容审核排除账号能力 |
| `constants/channelMonitor.ts` | 新增 `PROVIDER_OLLAMA_CLOUD` 与 `DEFAULT_OLLAMA_CLOUD_ENDPOINT` | 上游 v0.2.28 渠道监控新增 Ollama Cloud 平台 |
| `constants/platformCatalog.ts` | `ProviderProfileInfo` 新增 `default_api_protocol` | 上游 v0.2.28 账号表单需要按供应商默认协议预填 |
| `utils/floatingPanel.ts` | 新增 `getTooltipPosition` 与 `TooltipPosition` | 上游 v0.2.28 帮助气泡需要视口内自动翻边定位 |
| `composables/useBatchImageAccess.ts` | 批量生图权限缓存按用户隔离并合并并发读取 | 控制台导航与仪表盘共用权限检查 |
| `composables/useClipboard.ts` | `copyToClipboard` 新增 `options.silent` | 调用方已有行内「已复制」反馈时不再弹全局 toast，避免同一动作两次确认 |
| `composables/useOnboardingTour.ts` | 引导步骤改为从 `@/constants/onboardingSteps` 引入 | 避免内核反向依赖 upstream |
| `composables/useRoutePrefetch.ts` | 自动预加载延后 3s，`saveData` / 2G 网络下跳过 | 邻接页 chunk 抢占首屏带宽，悬停预加载仍保留 |
| `i18n/index.ts` | 页签标题同步拆到 `i18n/syncDocumentTitle.ts`；`loadAdminMessages()` 按需加载管理端文案；切语言先合并管理端文案再切 locale | 避免分包警告；管理端文案占语言包七成体积，不进首屏；避免切语言时闪 key |
| `i18n/locales/zh/index.ts` | `admin` 改为引入 `admin/base` 子集 | 首屏只带用户端用到的管理端文案 |
| `i18n/locales/en/index.ts` | `admin` 改为引入 `admin/base` 子集 | 同上 |
| `i18n/locales/zh/admin/index.ts` | 合并 `base` 子集，保持命名空间完整 | 懒加载全量后仍覆盖首屏那部分 |
| `i18n/locales/en/admin/index.ts` | 合并 `base` 子集，保持命名空间完整 | 同上 |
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
| `stores/adminSettings.ts` | `adminAPI` 改为在 `fetch()` 内动态 import | 整棵管理端 API 不再进入首屏入口 |
| `stores/app.ts` | `siteName` 默认值由 `'Sub2API'` 改为空串，`applySettings` 不再回退到 `'Sub2API'`；新增 `AppToast` 的 `variant` 与 `showNotify()` | 空串表示「品牌未知」：公开配置到达前界面渲染中性占位，避免后端慢时先闪出内置品牌标识；用户端操作回执改由底部 toast 呈现，只有支付失败这类长文案留在右上通知 |
| `stores/announcements.ts` | 移除弹窗队列，只取最新一条未读公告 | 避免旧公告重复弹出 |
| `types/index.ts` | `PublicSettings` 增加 `purchase_subscription_enabled` | 控制购买订阅入口；字段由后端提供，需求登记见 `docs/UI-REQUESTS.md` |
| `utils/format.ts` | `formatCurrency` 使用 `narrowSymbol` | 中文环境统一显示 `$` |
| `utils/keyGroupProviders.ts` | 增加 `groupMatchesKeyProvider`，`composite` 匹配所有厂商 | 创建密钥时可选混合平台分组 |
| `utils/proxyExpiry.ts` | 注释措辞调整 | 项目不写单元测试 |
| `utils/siteBillingMode.ts` | 计费能力支持 `purchase_subscription_enabled`，关闭时返回 `recharge_only` | 与后台开关保持一致 |
| `style.css` | `html` / `body` 首屏底色改为主题画布色（亮 `#f4f4f6`、暗 `#101010`） | 消除 `.st-root` 挂载前露出的 Tailwind 深蓝 `dark-950` 闪屏 |

## 本地新增文件

以下文件上游没有，不计入补丁：

- `composables/copy/{auth,billing,misc,userCore}.ts`
- `i18n/locales/{zh,en}/admin/base.ts`（用户端引用的管理端文案子集）
- `i18n/localeKey.ts`（语言偏好存储键，i18n 与构建期预载脚本共用）
- `composables/{useBoundaryFloating,useNavLinks,useSimpleCopy,useTabBarNav,useUserShell}.ts`
- `constants/onboardingSteps.ts`、`i18n/syncDocumentTitle.ts`
- `utils/{agentImport,attribution,attribution.generated,theme-transition}.ts`

## 校验

```bash
bun run check:kernel
bun run check:kernel -- --json
```

脚本比较本地内核与 `.devstack/upstream/frontend/src`；可用 `--source <dir>` 指定已有上游快照。
