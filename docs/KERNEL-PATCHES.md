# 内核补丁登记

内核区：`src/{api,types,stores,i18n,utils,composables,constants}/`。来自上游 `../sub2api/frontend/src`，
只允许**登记过的**本地改动。

每改一次内核文件：改代码 → 在下面补一行 → 跑 `bun scripts/check-kernel-drift.ts` 必须 exit 0。
未登记 exit 1；登记了但无差异的陈旧行要删。`src/api/**`、`src/types/**` 仍冻结。

| # | 文件 | 改动摘要 | 原因 |
|---|------|----------|------|
| 1 | `types/index.ts` | `PublicSettings` 增加 `purchase_subscription_enabled?: boolean`。 | 后端新增「是否展示购买订阅入口」开关；`false` 时隐藏套餐入口与订阅 tab。 |
| 2 | `stores/announcements.ts` | 删 `popupQueue` / `showNextPopup`，只按 id 取最新一条未读 popup。 | 只弹最新一条公告；`announcements[0]` 会在最新已读时误弹旧公告。 |
| 3 | `utils/format.ts` | `formatCurrency` 增加 `currencyDisplay: 'narrowSymbol'`。 | 中文环境 USD 默认渲染 `US$15.76`，统一显示 `$15.76`。 |
| 4 | `utils/keyGroupProviders.ts` | 新增 `groupMatchesKeyProvider`，`composite` 平台对所有厂商返回 `true`。 | 混合平台分组可路由多上游，否则创建密钥时选不到「国产模型」。 |
| 5 | `utils/proxyExpiry.ts` | 仅改注释措辞（「便于单测」→「便于复用」）。 | 项目不写单测，避免误导。 |
| 6 | `utils/siteBillingMode.ts` | `BillingModeSettings` 增加 `purchase_subscription_enabled`；`false` 时返回 `recharge_only`。 | 后台可单独关闭购买订阅入口。 |
| 7 | `composables/useOnboardingTour.ts` | 引导步骤改从 `@/constants/onboardingSteps` 引入。 | 避免内核反向依赖 `@/upstream/**`。 |
| 8 | `i18n/locales/zh/dashboard.ts` | 新增 `providerNoGroups`、`rateLimit*`、订阅 `disabled`、`affiliate.copied` 等 key。 | 用户端新增文案，只增不改。 |
| 9 | `i18n/locales/en/dashboard.ts` | 同步第 8 条英文 key。 | zh/en 一一对应。 |
| 10 | `i18n/locales/zh/misc.ts` | 新增 `announcements.detail`。 | 公告详情按钮文案。 |
| 11 | `i18n/locales/en/misc.ts` | 同步第 10 条。 | 一一对应。 |
| 12 | `i18n/locales/en/common.ts` | `auth.errors` 从 2 个 key 扩到 37 个（登录/注册/重置密码/会话/token/验证码）。 | 错误提示统一按 `reason` 查表；原来查不到就回退成后端英文原文，`invalid email or password` 直接透出。 |
| 13 | `i18n/locales/zh/common.ts` | 同步第 12 条中文。 | 一一对应。 |
| 14 | `i18n/locales/en/dashboard.ts` | 新增 `redeem.errors` / `keys.errors` 命名空间。 | 兑换页、密钥页原来直接展示后端英文。 |
| 15 | `i18n/locales/zh/dashboard.ts` | 同步第 14 条。 | 一一对应。 |
| 16 | `i18n/locales/en/landing.ts` | 新增 `keyUsage.errors`。 | 密钥用量查询失败的本地化文案。 |
| 17 | `i18n/locales/zh/landing.ts` | 同步第 16 条。 | 一一对应。 |
| 18 | `i18n/locales/zh/dashboard.ts` | 新增活动中心（含空态）、教程、侧栏分组和 Agent 导入文案。 | 控制台入口和页面支持中英文。 |
| 19 | `i18n/locales/en/dashboard.ts` | 同步第 18 条英文 key。 | 中英文 key 一一对应。 |

| 20 | `i18n/locales/zh/channelMonitorV2.ts` | 增加渠道卡片、列表与详情标题、状态文案及图表缩放快捷键提示。 | 用户端渠道状态。 |
| 21 | `i18n/locales/en/channelMonitorV2.ts` | 同步第 20 条英文 key。 | 中英文 key 一一对应。 |

| 22 | `composables/useBatchImageAccess.ts` | 按当前用户隔离批量生图权限缓存并合并并发读取。 | 控制台导航和仪表盘共用权限检查。 |
| 23 | `i18n/index.ts` | `setLocale` 的页签标题同步改为调用新增的 `i18n/syncDocumentTitle.ts`。 | 原先逐个动态 import 的 router/stores 在别处都是静态导入，每次构建刷 5 条分包警告。 |
| 24 | `i18n/locales/zh/dashboard.ts` | `keys.agentImport` 文案改为「选择现有配置文件并写回」，含不支持浏览器的提示。 | 导入入口只保留线上通道，本地写入通过浏览器 File System Access 完成。 |
| 25 | `i18n/locales/en/dashboard.ts` | 同步第 24 条英文 key。 | 中英文 key 一一对应。 |
| 24 | `i18n/locales/zh/dashboard.ts` | `monitorCommon.past/now` 由 `PAST/NOW` 改为中文「过去/现在」。 | 中文界面时间线轴不应出现英文。 |

## 本地新增（上游没有，不算补丁）

- `composables/copy/`：用户端文案（auth / billing / misc / userCore）。
- `composables/{useBoundaryFloating,useNavLinks,useSimpleCopy,useTabBarNav,useUserShell}.ts`：外壳与导航辅助。MCP 入口由控制台工作台负责。
- `constants/onboardingSteps.ts`：引导步骤常量。
- `i18n/syncDocumentTitle.ts`：语言切换后重算页签标题，只被 `i18n/index.ts` 动态加载。
- `utils/osTheme.ts`：OverlayScrollbars 滚动行为选项（历史遗留；用户端滚动条已统一为原生实现，当前无使用方）。
- `utils/theme-transition.ts`：统一管理明暗偏好、系统跟随和可反播的圆形动画。切换时等待实时页面与末帧一致后释放快照，调色时同步应用颜色。
- `utils/agentImport.ts`：读取当前密钥的可用模型（`/v1/models`）。

## 校验

```bash
bun scripts/check-kernel-drift.ts          # 未登记 exit 1
bun scripts/check-kernel-drift.ts --json
```
