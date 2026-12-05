# 架构

## 技术栈

Vue 3（`<script setup>` + TypeScript）、Vite 7、Pinia、vue-router 4、vue-i18n 11、Tailwind 3 + CSS 变量、Reka UI。

## 启动与路由

```text
index.html → src/main.ts → src/App.vue → src/router/index.ts → theme / upstream 视图
```

- HTML5 history 模式；独立部署必须配置 SPA 回退。
- 业务请求默认同源 `/api/v1`；可用 `VITE_API_BASE_URL` 覆盖，开发代理由 `VITE_DEV_PROXY_TARGET` 指定。
- 路由按公开页、用户控制台、支付、扩展页和管理端分组；管理端路由使用上游 `AppLayout`。
- `App.vue` 统一挂载控制台外壳、Toast、公告、合规弹窗和主题配置。

## 四区

| 区 | 目录 | 规则 |
| --- | --- | --- |
| upstream | `src/upstream/**` | 脚本生成，禁止手改 |
| theme | `src/theme/**` | 用户端界面 |
| ext | `src/upstream-ext/**` | 上游页面扩展，可引用 upstream/theme/kernel |
| compose | `src/router/**`、`App.vue`、`main.ts` | 只做装配 |
| kernel | `src/{api,types,stores,i18n,utils,composables,constants}/**`、`src/style.css` | 后端契约与共享基础设施；改动需登记 |

禁止方向：theme → upstream、upstream → theme、kernel → upstream/theme。详见 [agents/structure.md](../agents/structure.md)。

## 数据流

```text
/api/v1/** ↔ src/api/** ↔ src/stores/** ↔ 页面 / 组件
```

- `src/api/**` 与 `src/types/**` 是后端契约，不修改。
- 跨页面共享状态放 Pinia；页面局部状态留在视图。
- 请求优先复用 store/composable，不在组件内拼接口。

## 外壳与导航

- 登录用户路由由 `ConsoleShell` 提供侧栏/顶栏；页面内 `UserShell` 检测到外层已存在时只渲染内容。
- 管理端页面自带 `AppLayout`，不能套 `ConsoleShell`/`UserShell`。
- 控制台入口按功能开关收敛：计费能力控制充值中心与我的订单，其他入口读取站点 `*_enabled` 配置。
- 桌面侧栏常驻，窄屏使用抽屉；顶栏提供页面标题、余额、语言、公告和账户入口。
- 公开页与认证页使用独立布局，不显示控制台导航。

## 用户端模块

| 模块 | 路由 / 说明 |
| --- | --- |
| 首页与认证 | `/home`、登录注册、找回密码、OAuth 回调、首次安装 |
| 仪表盘 | `/dashboard`：余额、用量、模型分布、Token 趋势、最近调用、渠道状态 |
| API 密钥 | `/keys`：卡片/列表、筛选、分组、批量操作、快捷导入（Magpie / CC Switch） |
| 使用记录 | `/usage`：趋势、模型/分组分布、明细、CSV、错误请求 |
| 兑换与返利 | `/redeem`、`/affiliate` |
| 批量生图 | `/batch-image`：按可用渠道生成图片 |
| 渠道 | `/available-channels`、`/monitor`：可用渠道与 V1/V2 渠道状态 |
| 账户与支付 | `/profile`、`/topup`、`/orders`、订阅与支付回跳 |
| MCP | `/settings/mcp`、`/oauth/mcp/authorize` |
| 自定义页 | `/custom/:id`，按站点菜单配置渲染 Markdown 或嵌入页 |

公开的模型广场、密钥用量查询、法律文本和 404 页由主题层提供；管理端页面来自上游，扩展页放在 `src/upstream-ext/**`。

## 明暗主题

- 应用挂载前统一读取已保存的偏好。用户端控件共享同一份主题状态，跟随系统与跨标签页更新直接应用主题。离开管理端时重新读取其保存的偏好。
- 点击切换的圆形动画交给 `theme-switch-animation` 的 View Transition 实现（CIRCLE + `reverse: 'auto'`）：亮转暗从触发点向外展开，暗转亮向触发点收拢。主题偏好、系统跟随、跨标签页同步仍由本地 `theme-transition` 模块管理；系统/跨标签页更新没有点击来源时直接切换。库在浏览器不支持动画或启用减少动态效果时自动降级为直切；动画期间的连续点击按顺序排队执行。

## 状态与文案

- Pinia stores：认证、公开配置、公告、订阅、支付、引导、管理设置与合规。
- 用户端文案优先放 `src/composables/copy/*`；通用 key 放 `src/i18n/locales/{zh,en}`，中英文保持同步。
- 路由守卫负责登录、管理员、安装状态和后端模式下的公开路由白名单。

## 样式与组件

- `src/theme/styles/simple-theme.css` 提供 `--st-*` 令牌与 `.st-*` 组件类；Tailwind 只做布局与扫描。
- Reka UI 负责弹窗、下拉、分段选择、分页、菜单等交互语义。
- 用户端统一使用不透明表面，不使用毛玻璃/背景模糊；主题细节见 [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md)。

## 构建与验收

| 形态 | 命令 | 说明 |
| --- | --- | --- |
| 静态部署 | `bun run build` → `dist/` | 需要 SPA 回退和 `/api`、`/v1`、`/setup` 反代 |
| 本地预览 | `bun run preview` | 预览构建并代理 API |

`vite.config.ts` 负责别名、代理、开发态配置注入和分包。提交前运行 `lint:check`、`typecheck` 及对应守卫脚本；视觉改动附真实截图。
