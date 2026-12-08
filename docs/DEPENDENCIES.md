# 依赖清单与使用范围

> 表格由 `bun scripts/check-deps.ts --markdown` 生成，说明部分手工维护。

## 为什么要有这个检查

依赖只增不减会让安装、构建变慢，产物变大，也会埋下版本冲突与安全面扩大的隐患。
这个仓库把「依赖是否真的被用到」做成了一道可执行的闸门：**空置依赖直接报错**，CI 会拦下来。

## 检查命令

```bash
bun run check:deps                     # 检查；发现空置依赖则退出码 1
bun scripts/check-deps.ts --markdown   # 打印本文件的表格部分，用于更新文档
```

## 判定规则

| 项 | 说明 |
| --- | --- |
| 计为「有使用」 | 静态 `import` / `export ... from`、动态 `import()`、`require()`、CSS `@import`、配置文件里按名字引用、`package.json` scripts 里的 CLI 调用、`node_modules/<包名>/...` 路径式加载 |
| 白名单 | 确实必需、但不会出现在源码 import 里的依赖：类型声明包、CLI 工具、由配置加载的 ESLint / PostCSS 插件、与 `vue-i18n` 版本强绑定的编译期配套。每条在 `scripts/check-deps.ts` 的 `ALLOW` 中写明理由 |
| 空置依赖 | 既没有使用痕迹、又不在白名单里 → 报错。处理方式只有两种：删掉，或登记理由进白名单 |

## 分层说明（来源判定）

| 使用层 | 覆盖路径 | 含义 |
| --- | --- | --- |
| 上游 | `src/upstream/**` | 由 `scripts/sync-upstream.ts` 从 sub2api 同步，手改会在下次同步被覆盖 |
| 主题 | `src/theme/**`、`src/upstream-ext/**`、`src/style.css`、`tailwind.config.js` | 本主题自己的 UI 层 |
| 内核 | `src/api/**`、`src/stores/**`、`src/composables/**`、`src/router/**`、`src/utils/**`、`src/main.ts` 等 | 与上游契约绑定的共享代码 |
| 工具链 | `scripts/**`、`vite.config.ts`、`eslint.config.js`、`postcss.config.js` | 构建、检查、开发服务用的脚本与配置 |

> 当前清单全部来自项目基线：上游要求的运行时/构建依赖，加上主题层此前已引入的 UI 依赖。
> 本次首页迭代中临时试过的 3D 地球、流程图、惯性滚动依赖（`three`、`three-globe`、`@vue-flow/core`、`lenis`）均已移除，`package.json` 无残留。

## 依赖总表

依赖质量检查：共 48 个（运行时 28 / 开发 20）

| 依赖 | 版本 | 类型 | 使用层 | 使用示例 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `@airwallex/components-sdk` | ^1.37.1 | 运行时 | 主题 | `src/upstream-ext/payment/AirwallexPaymentView.vue` | 1 处引用 |
| `@floating-ui/vue` | ^2.0.1 | 运行时 | 内核 | `src/composables/useBoundaryFloating.ts` | 1 处引用 |
| `@fontsource-variable/inter` | ^5.3.0 | 运行时 | 内核 | `src/main.ts` | 1 处引用 |
| `@fontsource-variable/jetbrains-mono` | ^5.3.0 | 运行时 | 内核 | `src/main.ts` | 1 处引用 |
| `@fontsource-variable/space-grotesk` | ^5.3.0 | 运行时 | 内核 | `src/main.ts` | 1 处引用 |
| `@heroicons/vue` | ^2.2.0 | 运行时 | 主题 | `src/theme/components/icons/Icon.vue` | 1 处引用 |
| `@internationalized/date` | 3.12.4 | 运行时 | 主题 | `src/theme/components/user/usage/UserDateRangePicker.vue` | 1 处引用 |
| `@intlify/message-compiler` | 11.4.24 | 开发 | — | — | vue-i18n 的编译期配套，版本必须与 vue-i18n 对齐 |
| `@stripe/stripe-js` | ^9.0.1 | 运行时 | 上游 + 主题 | `src/upstream/components/payment/StripePaymentInline.vue`<br>`src/upstream-ext/payment/StripePaymentView.vue`<br>`src/upstream-ext/payment/StripePopupView.vue` | 5 处引用 |
| `@tanstack/vue-virtual` | ^3.13.54 | 运行时 | 内核 + 主题 + 上游 | `src/composables/useSwipeSelect.ts`<br>`src/theme/components/common/DataTable.vue`<br>`src/upstream/components/common/DataTable.vue` | 3 处引用 |
| `@types/file-saver` | ^2.0.7 | 开发 | — | — | @types/* 类型声明包，供 TypeScript 解析 |
| `@types/node` | ^20.10.5 | 开发 | — | — | @types/* 类型声明包，供 TypeScript 解析 |
| `@types/qrcode` | ^1.5.6 | 开发 | — | — | @types/* 类型声明包，供 TypeScript 解析 |
| `@typescript-eslint/eslint-plugin` | ^7.18.0 | 开发 | — | — | ESLint 的 TS 规则，由 eslint.config.js 加载 |
| `@typescript-eslint/parser` | ^7.18.0 | 开发 | — | — | ESLint 的 TS 解析器，由 eslint.config.js 加载 |
| `@vitejs/plugin-vue` | ^6.0.11 | 开发 | 工具链 | `vite.config.ts` | 1 处引用 |
| `@vueuse/core` | ^10.7.0 | 运行时 | 内核 + 主题 + 上游 | `src/composables/useTableLoader.ts`<br>`src/theme/components/common/SearchInput.vue`<br>`src/theme/components/common/Select.vue` | 18 处引用 |
| `autoprefixer` | ^10.7.1 | 开发 | — | — | PostCSS 自动补前缀插件，由 postcss 配置加载 |
| `axe-core` | ^4.14.1 | 开发 | 工具链 | `scripts/dev/a11y-scan.ts` | 1 处引用 |
| `axios` | ^1.21.1 | 运行时 | 内核 | `src/api/client.ts`<br>`src/api/setup.ts`<br>`src/api/tokenRefresh.ts` | 3 处引用 |
| `chart.js` | ^4.6.2 | 运行时 | 上游 | `src/upstream/components/account/AccountStatsModal.vue`<br>`src/upstream/components/admin/account/AccountStatsModal.vue`<br>`src/upstream/components/admin/payment/DailyRevenueChart.vue` | 15 处引用 |
| `dompurify` | ^3.5.0 | 运行时 | 主题 + 上游 + 内核 | `src/theme/components/modelPlaza/ModelPlazaContent.vue`<br>`src/theme/components/modelPlaza/PlazaCatalog.vue`<br>`src/theme/utils/announcementMarkdown.ts` | 12 处引用 |
| `driver.js` | ^1.14.0 | 运行时 | 内核 + 上游 | `src/composables/useOnboardingTour.ts`<br>`src/constants/onboardingSteps.ts`<br>`src/stores/onboarding.ts` | 5 处引用 |
| `echarts` | ^6.1.0 | 运行时 | 主题 | `src/theme/components/charts/EndpointDistributionChart.vue`<br>`src/theme/components/charts/GroupDistributionChart.vue`<br>`src/theme/components/charts/ModelDistributionChart.vue` | 21 处引用 |
| `eslint` | ^8.57.0 | 开发 | 工具链 | `package.json scripts` | 代码检查，走 CLI |
| `eslint-plugin-vue` | ^9.25.0 | 开发 | — | — | ESLint 的 Vue 规则，由 eslint.config.js 加载 |
| `file-saver` | ^2.0.5 | 运行时 | 上游 | `src/upstream/components/keys/UseKeyModal.vue`<br>`src/upstream/views/admin/UsageView.vue` | 2 处引用 |
| `marked` | ^17.0.1 | 运行时 | 主题 + 上游 | `src/theme/components/modelPlaza/ModelPlazaContent.vue`<br>`src/theme/components/modelPlaza/PlazaCatalog.vue`<br>`src/theme/utils/announcementMarkdown.ts` | 10 处引用 |
| `mri` | ^1.2.0 | 开发 | 工具链 | `scripts/dev/a11y-scan.ts`<br>`scripts/dev/chunk-report.ts`<br>`scripts/dev/smoke.ts` | 4 处引用 |
| `picocolors` | ^1.1.1 | 开发 | 工具链 | `scripts/devstack/ui.ts`<br>`scripts/devstack/util.ts` | 2 处引用 |
| `pinia` | ^2.1.7 | 运行时 | 内核 + 主题 + 上游 | `src/main.ts`<br>`src/stores/adminCompliance.ts`<br>`src/stores/adminSettings.ts` | 11 处引用 |
| `postcss` | ^8.5.34 | 开发 | — | — | CSS 处理管线，由构建链路调用 |
| `qrcode` | ^1.5.4 | 运行时 | 主题 + 上游 | `src/theme/components/user/profile/TotpSetupModal.vue`<br>`src/upstream/components/payment/PaymentQRDialog.vue`<br>`src/upstream/components/payment/PaymentStatusPanel.vue` | 6 处引用 |
| `reka-ui` | 2.12.0 | 运行时 | 内核 + 主题 | `src/App.vue`<br>`src/theme/components/auth/LoginAgreementPrompt.vue`<br>`src/theme/components/common/AnnouncementPopup.vue` | 23 处引用 |
| `tailwindcss` | ^3.4.0 | 开发 | 主题 | `tailwind.config.js` | 1 处引用 |
| `theme-switch-animation` | 0.5.1 | 运行时 | 内核 | `src/utils/theme-transition.ts` | 1 处引用 |
| `typescript` | 6.0.3 | 开发 | — | — | 类型检查与编译，走 CLI（tsc / vue-tsc） |
| `vite` | ^7.3.8 | 开发 | 工具链 | `scripts/devstack/vite-worker.ts`<br>`vite.config.ts` | 3 处引用 |
| `vite-plugin-checker` | ^1.1.0 | 开发 | 工具链 | `vite.config.ts` | 1 处引用 |
| `vue` | ^3.5.46 | 运行时 | 内核 + 主题 + 上游 + 工具链 | `src/App.vue`<br>`src/composables/copy/auth.ts`<br>`src/composables/copy/billing.ts` | 445 处引用 |
| `vue-chartjs` | ^5.3.7 | 运行时 | 上游 | `src/upstream/components/account/AccountStatsModal.vue`<br>`src/upstream/components/admin/account/AccountStatsModal.vue`<br>`src/upstream/components/admin/payment/DailyRevenueChart.vue` | 16 处引用 |
| `vue-draggable-plus` | ^0.6.1 | 运行时 | 上游 | `src/upstream/components/payment/PaymentProviderList.vue`<br>`src/upstream/views/admin/GroupsView.vue` | 2 处引用 |
| `vue-echarts` | ^8.3.2 | 运行时 | 主题 | `src/theme/components/charts/EndpointDistributionChart.vue`<br>`src/theme/components/charts/GroupDistributionChart.vue`<br>`src/theme/components/charts/ModelDistributionChart.vue` | 5 处引用 |
| `vue-eslint-parser` | ^9.4.3 | 开发 | — | — | .vue 解析器，由 eslint.config.js 加载 |
| `vue-i18n` | ^11.4.24 | 运行时 | 内核 + 主题 + 上游 + 工具链 | `src/composables/copy/auth.ts`<br>`src/composables/copy/billing.ts`<br>`src/composables/copy/misc.ts` | 377 处引用 |
| `vue-router` | ^4.2.5 | 运行时 | 内核 + 工具链 + 主题 + 上游 | `src/App.vue`<br>`src/composables/useRoutePrefetch.ts`<br>`src/router/index.ts` | 57 处引用 |
| `vue-tsc` | 2.2.12 | 开发 | 工具链 | `package.json scripts` | 单文件组件类型检查，走 CLI |
| `xlsx` | npm:@e965/xlsx@0.20.3 | 运行时 | 上游 | `src/upstream/views/admin/UsageView.vue` | 1 处引用 |

## 维护约定

1. **新增依赖**：提交说明里写清用途；若属于主题层引入，在表格中标注「主题」，并说明为什么不能复用现有依赖。
2. **删除依赖**：同步更新本表；若该依赖在白名单里，一并移除白名单条目。
3. **白名单只增不滥用**：能用真实 import 表达的使用，不要塞进白名单。
4. **每次改依赖都跑** `bun run check:deps`，并让 CI 变绿。