# 内核补丁登记

内核区：`src/{api,types,stores,i18n,utils,composables,constants}/`。内核来自上游
`../sub2api/frontend/src`（原版仓库），只允许**登记过的**本地补丁。

规则：每改一次内核文件，就在下面的表格补一行（文件 / 改动摘要 / 原因），然后跑
`node scripts/check-kernel-drift.mjs` —— 有「改过但未登记」的文件时脚本 exit 1；
登记了但当前已无差异的陈旧行也请删掉。`src/api/**`、`src/types/**` 仍然冻结，
除第 1 条这类已确认的契约字段追加外不得修改。

## 补丁清单

| # | 文件 | 改动摘要 | 原因 |
|---|------|----------|------|
| 1 | `types/index.ts` | `PublicSettings` 增加可选字段 `purchase_subscription_enabled?: boolean`。 | 后端新增「是否展示购买订阅入口」开关；缺省视为开启，`false` 时用户端隐藏套餐入口与订阅购买 tab。 |
| 2 | `stores/announcements.ts` | 删除 `popupQueue` 与 `showNextPopup`，只按 id 取最新一条未读 popup 公告；`markPopupAsRead` 改为 `await markAsRead(id)`。 | 产品约定只弹最新一条公告。后端按「未读优先 + ID 倒序」返回，直接用 `announcements[0]` 会在最新公告已读时误弹更早的旧公告；同时保证已读状态写回后端。 |
| 3 | `utils/format.ts` | `formatCurrency` 的 `Intl.NumberFormat` 增加 `currencyDisplay: 'narrowSymbol'`。 | 中文环境下 USD 默认渲染为 `US$15.76`，用户端统一显示 `$15.76`。 |
| 4 | `utils/keyGroupProviders.ts` | 新增 `groupMatchesKeyProvider(platform, provider)`，`composite` 平台对所有厂商返回 `true`。 | 混合平台（composite）分组可同时路由多个上游；否则用户能在「可用渠道」看到国产模型，创建密钥时却因分组归到「其他」而无法选择「国产模型」。 |
| 5 | `utils/proxyExpiry.ts` | 仅修改注释措辞：把「便于单测」改为「便于复用」，行为不变。 | 项目不写单元测试，去掉与单测相关的表述，避免误导。 |
| 6 | `utils/siteBillingMode.ts` | `BillingModeSettings` 增加 `purchase_subscription_enabled`；`resolveSiteBillingMode` 在该字段为 `false` 时返回 `recharge_only`；`billingModeToSettings` 三档都带上该字段。 | 后台需要单独关闭「购买订阅入口」；关闭后用户端只剩余额充值，套餐入口、订阅 tab 与标题都按「仅充值」处理。 |
| 7 | `composables/useOnboardingTour.ts` | 引导步骤改从 `@/constants/onboardingSteps` 引入，并引入 `@/styles/onboarding.css`。 | 引导步骤常量从上游 UI 区移入内核 `constants`，样式归引导自身；避免内核反向依赖 `@/upstream/**`。 |
| 8 | `i18n/locales/zh/dashboard.ts` | 新增文案 key：`providerNoGroups`、`providerNoGroupsHint`、`rateLimitOn`、`rateLimitOff`、`rateLimitOffHint`、订阅状态 `disabled`、`affiliate.copied`。 | 用户端分组为空提示、密钥限速状态、订阅状态和复制反馈需要新增文案；只增 key，不改已有 key 语义。 |
| 9 | `i18n/locales/en/dashboard.ts` | 同步新增与 zh 对应的英文文案 key（同上）。 | 中英文 key 必须一一对应。 |
| 10 | `i18n/locales/zh/misc.ts` | 新增 `announcements.detail` 文案 key。 | 公告列表需要「查看详情」按钮文案。 |
| 11 | `i18n/locales/en/misc.ts` | 新增 `announcements.detail` 英文文案 key。 | 与 zh 文案保持一一对应。 |
| 12 | `i18n/locales/en/common.ts` | `auth.errors` 从 2 个 key 扩充到 37 个（登录/注册/重置密码/2FA/会话/token/验证码等后端错误码）。 | 用户端所有错误提示统一走 `extractI18nErrorMessage` 按 `reason` 查表；此前只有 `USER_NOT_ACTIVE` / `EMAIL_BLOCKED` 两条，其余错误码查不到就回退成后端英文原文，导致「invalid email or password」直接透出给用户。 |
| 13 | `i18n/locales/zh/common.ts` | 同步补齐 `auth.errors` 的 37 个中文文案 key。 | 与 en 一一对应，保证中文界面不再出现英文报错。 |
| 14 | `i18n/locales/en/dashboard.ts` | 新增 `redeem.errors`（兑换码错误码）与 `keys.errors`（API 密钥错误码）两个命名空间。 | 兑换页、密钥页原先直接展示后端英文原文（如 "redeem code not found"），按错误码查表后显示本地化文案。 |
| 15 | `i18n/locales/zh/dashboard.ts` | 同步新增 `redeem.errors` / `keys.errors` 中文文案。 | 与 en 一一对应。 |
| 16 | `i18n/locales/en/landing.ts` | 新增 `keyUsage.errors` 命名空间。 | 密钥用量查询失败时展示本地化文案，而非后端英文原文。 |
| 17 | `i18n/locales/zh/landing.ts` | 同步新增 `keyUsage.errors` 中文文案。 | 与 en 一一对应。 |

## 本地新增（上游没有，不算补丁）

以下内核文件是本项目自用模块，上游没有对应文件，因此不会出现在「我们改过的文件」里，也不需要登记：

- `composables/copy/`：用户端文案组合式函数（auth / billing / misc / userCore）。
- `composables/useBoundaryFloating.ts`、`useNavLinks.ts`、`useSimpleCopy.ts`、`useTabBarNav.ts`、`useUserShell.ts`：用户端外壳与导航辅助。
- `constants/onboardingSteps.ts`：引导步骤常量，供 `composables/useOnboardingTour.ts` 引用。
- `utils/osTheme.ts`、`utils/theme-transition.ts`：主题切换与过渡辅助。

## 校验

```bash
node scripts/check-kernel-drift.mjs          # 有未登记补丁 exit 1
node scripts/check-kernel-drift.mjs --json   # 机器可读
```
