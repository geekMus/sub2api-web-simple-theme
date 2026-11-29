# 内核补丁登记（KERNEL-PATCHES）

> 内核区：`src/{api,types,stores,i18n,utils,composables,constants}/`。
> 内核来自上游 `../sub2api/frontend/src`，但允许少量**登记过的**本地补丁。
> 修改内核前先跑 `node scripts/check-kernel-drift.mjs`；有「改过但未登记」的文件时脚本 exit 1。

## 登记格式

每条补丁在下面的表格里占一行，必须写清楚：**文件**、**改动摘要**、**原因**。
新增补丁时同时更新本文件与对应代码；删除补丁时记得删掉对应行，避免脚本报「已登记但当前无差异」。
本批差异来自四区重构（提交 `79b0e0f`，2026-11-30）。后续新增补丁时，请在表格里补上对应提交 sha。

## 补丁清单

| # | 文件 | 改动摘要 | 原因 |
|---|------|----------|------|
| 1 | `types/index.ts` | `PublicSettings` 增加可选字段 `purchase_subscription_enabled?: boolean`。 | 后端新增「是否展示购买订阅入口」开关；缺省视为开启，`false` 时用户端隐藏套餐入口与订阅购买 tab。 |
| 2 | `stores/announcements.ts` | 重写公告弹窗策略：删除 `popupQueue` 与 `showNextPopup`，只按 id 取最新一条未读 popup 公告；`markPopupAsRead` 改为 `await markAsRead(id)`。 | 产品约定只弹最新一条公告。后端按「未读优先 + ID 倒序」返回，直接用 `announcements[0]` 会在最新公告已读时误弹更早的旧公告；同时保证已读状态写回后端。 |
| 3 | `utils/format.ts` | `formatCurrency` 的 `Intl.NumberFormat` 增加 `currencyDisplay: 'narrowSymbol'`。 | 中文环境下 USD 默认渲染为 `US$15.76`，用户端统一显示 `$15.76`。 |
| 4 | `utils/keyGroupProviders.ts` | 新增 `groupMatchesKeyProvider(platform, provider)`，`composite` 平台对所有厂商返回 `true`。 | 混合平台（composite）分组可同时路由多个上游；否则用户能在「可用渠道」看到国产模型，创建密钥时却因分组归到「其他」而无法选择「国产模型」。 |
| 5 | `utils/proxyExpiry.ts` | 仅修改注释措辞：把「便于单测」改为「便于复用」，行为不变。 | 项目不写单元测试，去掉与单测相关的表述，避免误导。 |
| 6 | `utils/siteBillingMode.ts` | `BillingModeSettings` 增加 `purchase_subscription_enabled`；`resolveSiteBillingMode` 在该字段为 `false` 时返回 `recharge_only`；`billingModeToSettings` 三档都带上该字段。 | 后台需要单独关闭「购买订阅入口」；关闭后用户端只剩余额充值，套餐入口、订阅 tab 与标题都按「仅充值」处理。 |
| 7 | `composables/useOnboardingTour.ts` | 引导步骤改从 `@/constants/onboardingSteps` 引入，并引入 `@/styles/onboarding.css`。 | 引导步骤常量从上游 UI 区移入内核 `constants`，样式归引导自身；避免内核反向依赖 `@/upstream/**`。 |
| 8 | `i18n/locales/zh/dashboard.ts` | 新增文案 key：`providerNoGroups`、`providerNoGroupsHint`、`rateLimitOn`、`rateLimitOff`、`rateLimitOffHint`、订阅状态 `disabled`、`affiliate.copied`。 | 用户端分组为空提示、密钥限速状态、订阅状态和复制反馈需要新增文案；只增 key，不改已有 key 语义。 |
| 9 | `i18n/locales/en/dashboard.ts` | 同步新增与 zh 对应的英文文案 key（同上）。 | 中英文 key 必须一一对应。 |
| 10 | `i18n/locales/zh/misc.ts` | 新增 `announcements.detail` 文案 key。 | 公告列表需要「查看详情」按钮文案。 |
| 11 | `i18n/locales/en/misc.ts` | 新增 `announcements.detail` 英文文案 key。 | 与 zh 文案保持一一对应。 |

## 本地新增（上游没有，不属于补丁）

以下文件是主题区/用户端自用的内核辅助模块，上游仓库没有对应文件，因此不会出现在「我们改过的文件」里，也不需要登记为补丁：

- `composables/copy/`：用户端文案组合式函数（auth / billing / misc / userCore）。
- `composables/useBoundaryFloating.ts`、`useNavLinks.ts`、`useSimpleCopy.ts`、`useTabBarNav.ts`、`useUserShell.ts`：用户端外壳与导航辅助。
- `constants/onboardingSteps.ts`：引导步骤常量，供 `composables/useOnboardingTour.ts` 引用。
- `utils/osTheme.ts`、`utils/theme-transition.ts`：主题切换与过渡辅助。

## 校验

```bash
node scripts/check-kernel-drift.mjs          # 人类可读；有未登记补丁 exit 1
node scripts/check-kernel-drift.mjs --json   # CI / 机器可读
```
