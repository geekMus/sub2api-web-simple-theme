# 架构

这份文档说明代码怎么分层、请求怎么流动、页面怎么组装。
改代码前先看「五区边界」，改 import 前再看 [agents/structure.md](../agents/structure.md)。

## 技术栈

Vue 3（`<script setup>` + TypeScript）、Vite 7、Pinia、vue-router 4、vue-i18n 11、
Tailwind 3 + CSS 变量、Reka UI、ECharts（`vue-echarts`）。

## 分层

```mermaid
flowchart TD
  compose["组装层\nsrc/router · App.vue · main.ts"]
  theme["theme\nsrc/theme/**\n用户端界面"]
  ext["upstream-ext\nsrc/upstream-ext/**\n上游页面扩展"]
  upstream["upstream\nsrc/upstream/**\n上游原版 UI（生成）"]
  kernel["kernel\nsrc/{api,types,stores,i18n,utils,composables,constants}\nsrc/style.css"]

  compose --> theme
  compose --> ext
  compose --> upstream
  compose --> kernel
  ext --> theme
  ext --> upstream
  ext --> kernel
  theme --> kernel
  upstream --> kernel
```

**禁止方向**：`theme → upstream`、`upstream → theme`、`kernel → upstream/theme`。
`bun run check:boundaries` 会静态检查并拦下违规引用。

## 五区职责

| 区 | 目录 | 规则 |
| --- | --- | --- |
| upstream | `src/upstream/**` | 由 `bun run sync:upstream` 生成，**禁止手改**，下次同步会覆盖 |
| theme | `src/theme/**` | 用户端界面，本项目的主体 |
| ext | `src/upstream-ext/**` | 上游页面的本地扩展，可引用 upstream / theme / kernel |
| compose | `src/router/**`、`App.vue`、`main.ts` | 只做装配，不写业务 |
| kernel | `src/{api,types,stores,i18n,utils,composables,constants}/**`、`src/style.css` | 后端契约与共享基础设施，改动需登记 |

内核区改动必须登记到 [KERNEL-PATCHES.md](KERNEL-PATCHES.md)，否则 `bun run check:kernel` 失败；
`src/api/**`、`src/types/**` 视为冻结契约。

## 启动链路

```text
index.html → src/main.ts → src/App.vue → src/router/index.ts → theme / upstream 视图
```

- HTML5 history 模式，独立部署必须配置 SPA 回退。
- 业务请求默认同源 `/api/v1`；可用 `VITE_API_BASE_URL` 覆盖，开发代理由 `VITE_DEV_PROXY_TARGET` 指定。
- `App.vue` 统一挂载控制台外壳、Toast、公告、合规弹窗与主题配置。
- 首屏是并行启动：`initI18n()`（基础语言包）与 `router.isReady()`（页面 chunk）同时下载，
  演示构建的 mock chunk 也并行；挂载前一起等待。文案未就绪时路由守卫不写页签标题，
  由 `App.vue` 挂载后统一补，避免闪 key。
- 管理端文案（`admin.*`，约七成语言包体积）不在首屏：进入 `requiresAdmin` 路由时
  `loadAdminMessages()` 深合并；首次进管理端多一次 chunk 下载，普通用户完全不下。

## 数据流

```text
/api/v1/** ↔ src/api/** ↔ src/stores/** ↔ 页面 / 组件
```

- `src/api/**` 与 `src/types/**` 是后端契约，不修改。
- 跨页面共享状态放 Pinia；页面局部状态留在视图。
- 请求优先复用 store / composable，不在组件里临时拼接口。
- 后端没给的字段，先登记 [UI-REQUESTS.md](UI-REQUESTS.md)，不要自己猜类型。

## 路由分组

路由表在 `src/router/index.ts`，共 70+ 条，按用途分组：

| 分组 | 典型路径 | 说明 |
| --- | --- | --- |
| 公开页 | `/`、`/model-plaza`、`/key-usage`、`/legal/*` | 无需登录 |
| 认证 | `/login`、`/register`、`/forgot-password`、`/auth/*/callback` | 独立布局 |
| 用户控制台 | `/dashboard`、`/keys`、`/usage`、`/profile`、`/topup`、`/orders`、`/redeem`、`/affiliate` | 使用 `ConsoleShell` |
| 扩展页 | `/batch-image`、`/available-channels`、`/monitor`、`/settings/mcp`、`/custom/:id` | theme 或 upstream-ext 实现 |
| 管理端 | `/admin/**` | 上游页面，自带 `AppLayout` |

## 外壳与导航

- 登录用户路由由 `ConsoleShell` 提供侧栏 / 顶栏；页面内 `UserShell` 检测到外层已存在时只渲染内容。
- 管理端页面自带 `AppLayout`，**不能**套 `ConsoleShell` / `UserShell`。
- 控制台入口按功能开关收敛：计费能力控制充值中心与我的订单，其他入口读取站点 `*_enabled` 配置。
- 桌面侧栏常驻，窄屏使用抽屉；顶栏提供页面标题、余额、语言、公告与账户入口。
- 公开页与认证页使用独立布局，不显示控制台导航。

## 用户端模块

| 模块 | 路由 | 说明 |
| --- | --- | --- |
| 首页与认证 | `/`、`/login`、`/register`、找回密码、OAuth 回调 | 主题层实现 |
| 仪表盘 | `/dashboard` | 余额、用量、模型分布、Token 趋势、最近调用、渠道状态 |
| API 密钥 | `/keys` | 卡片 / 表格、筛选、分组、批量操作、快捷导入 |
| 使用记录 | `/usage` | 趋势、模型 / 分组 / 端点分布、明细、CSV、错误请求 |
| 兑换与返利 | `/redeem`、`/affiliate` | |
| 批量生图 | `/batch-image` | 按可用渠道生成图片 |
| 渠道 | `/available-channels`、`/monitor` | 可用渠道与 V1/V2 渠道状态 |
| 账户与支付 | `/profile`、`/topup`、`/orders` | 含支付回跳 |
| MCP | `/settings/mcp`、`/oauth/mcp/authorize` | |
| 自定义页 | `/custom/:id` | 按站点菜单配置渲染 Markdown 或嵌入页 |

## 主题系统

- 应用挂载前统一读取已保存的偏好；默认跟随系统，可手动切亮 / 暗。
- 圆形揭示动画交给 `theme-switch-animation` 的 View Transition（CIRCLE + `reverse: auto`）：
  亮转暗从触发点向外展开，暗转亮向触发点收拢。
- 主题偏好、系统跟随、跨标签页同步由本地 `theme-transition` 模块管理；
  系统 / 跨标签页更新没有点击来源时直接切换。
- 浏览器不支持动画或启用「减少动态效果」时自动降级为直切。
- 视觉规范见 [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md)。

## 状态与文案

- Pinia stores：认证、公开配置、公告、订阅、支付、引导、管理设置与合规。
- 用户端文案优先放 `src/composables/copy/*`；通用 key 放 `src/i18n/locales/{zh,en}`，中英文保持同步。
- 路由守卫负责登录、管理员、安装状态和后端模式下的公开路由白名单。
- 语言切换：管理端文案按需加载，切语言时先合并新语言的管理端文案再切换 locale；
  加载失败保持原语言（半套文案比不切更糟）；语言偏好键由 `i18n/localeKey.ts` 统一导出，
  构建期预载脚本复用同一个键。

## 样式与组件

- `src/theme/styles/simple-theme.css` 提供 `--st-*` 令牌与 `.st-*` 组件类。
- Tailwind 承担布局（flex/grid/间距/尺寸），并把设计令牌映射成工具类：`text-ui`、`bg-ui-soft`、`border-line`、`text-brand-text`、`text-ok/warn/danger`、`rounded-st-*`、`shadow-st-*`。这些工具类的值指向 CSS 变量，因此跟随亮色/暗色与三套强调色实时切换。
- 用户端不要用 Tailwind 默认色板（`gray-*`、`dark-*`、`blue-*` 等）：它们是编译期固化的十六进制值，不跟随主题。历史残留由 `simple-theme-compat.css` 在 `.st-root` 作用域内重定向到令牌，管理端不受影响。
- Reka UI 负责弹窗、下拉、分段选择、分页、菜单等交互语义。
- 用户端统一使用不透明表面，**不使用毛玻璃 / 背景模糊**。

## 构建与部署

| 形态 | 命令 | 说明 |
| --- | --- | --- |
| 静态部署 | `bun run build` → `dist/` | 需要 SPA 回退和 `/api`、`/v1`、`/setup` 反代 |
| 本地预览 | `bun run preview` | 预览构建并代理 API |

`vite.config.ts` 负责别名、代理、开发态配置注入和分包。

### 首屏依赖

- 全局安装的东西（`main.ts`）不要静态 import 重型库：`useChartFeedbackSync` 曾经静态 import
  `echarts/core`，把整个图表运行时拉进入口依赖图 —— 登录页因此多下 253KB（gzip）的 echarts，
  而它一个图表都没有。需要重型库时改成「真的用到才 `import()`」。
- **首屏优化不改变渲染结果**：图表、公告、主题切换动画、管理端合规弹窗都保持静态导入，
  不做骨架屏或延迟渲染；只做并行下载、拆包、预载这类网络与打包层面的调整。
- 用户端图表运行时（echarts / zrender / vue-echarts）单独成块 `vendor-echarts`，只有图表页拉取；
  上游管理端的 chart.js 走 `vendor-chart`。
- 管理端 API 树（`stores/adminSettings`）在 `fetch()` 内动态 import，普通用户不下载；
  管理端文案拆成「基础子集 + 全量」，进入 `requiresAdmin` 路由时再深合并。
- 语言包拆成「基础 + 管理端」两份；`admin/base.ts` 只保留用户端引用的 key，
  与全量 admin 的一致性由 `bun run check:i18n` 校验。
- 构建期插件 `preloadInitialChunks` 在 HTML 阶段预载当前语言的基础包（只预载一种）；
  演示构建预载 mock chunk；`/dashboard`、`/keys`、`/usage` 三个控制台入口按路径预载
  页面 chunk 及其静态依赖闭包（JS + 路由 CSS，含 ECharts）。都只是把下载提前，
  与入口并行，不改变页面内容与渲染。
- 判断首屏依赖用生产构建 + `preview` 的实测（`scripts/dev/chunk-report.ts` 看体积，无头浏览器看
  各页真正加载了哪些脚本），不要用 dev server 的模块请求数推断：dev 未打包，数字不可比。
- 验证「观感没变」用同尺寸截图逐像素对比，并先跑一次「同一构建两次」的噪声基线：
  差异面积低于噪声、且集中在 canvas 抗锯齿区域才算通过。

提交前运行 `lint:check`、`typecheck` 及对应守卫脚本；视觉改动附真实截图。
