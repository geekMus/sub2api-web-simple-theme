# 架构

## 技术栈

Vue 3.5（`<script setup>` + TypeScript）、Vite 7、Pinia、vue-router 4（`createWebHistory`）、
vue-i18n 11（runtime-only，无 `unsafe-eval`）、Tailwind 3 + 少量全局 CSS 变量。

## 启动链路

```
index.html                      Vite 注入 window.__APP_CONFIG__（公开配置）与开发登录态
└─ src/main.ts                  initThemeClass → createApp → pinia → 注入配置 → i18n → router → mount
   └─ src/App.vue               全局壳：控制台外壳（ConsoleShell）、Toast、公告弹窗、合规弹窗
      └─ src/router/index.ts    createWebHistory；路由 → 主题区视图 / 上游区视图
         └─ src/theme/views/**  用户端页面（多数套 UserShell）
```

路由是 **HTML5 history 模式**，独立部署必须配 SPA 回退（`try_files ... /index.html`），否则刷新子路由 404。

## 目录职责（四区 + 组装区）

| 区 | 目录 | 职责 | 可否修改 |
| --- | --- | --- | --- |
| upstream | `src/upstream/**` | 上游原版 UI：管理端、setup 向导、上游通用组件与 feature | 禁止手改（脚本生成） |
| theme | `src/theme/**` | 我们的用户端：视图、公共组件、设计令牌与样式 | 可改 |
| ext | `src/upstream-ext/**` | 对上游页面的少量扩展 | 可改 |
| compose | `src/router/**`、`src/App.vue`、`src/main.ts` | 路由表、应用根、入口 | 可改（只做装配） |
| kernel | `src/{api,types,stores,i18n,utils,composables,constants}/**`、`src/style.css` | 数据层与基础设施 | 谨慎，改动必须登记 |

分区规则、禁止的 import 方向、上游同步流程见 [../agents/structure.md](../agents/structure.md)。

## 数据流

```
后端 REST /api/v1/**  ←→  src/api/*.ts（请求 + 类型，冻结）
                          ↑
                    src/stores/*（缓存与跨组件状态，可改视图状态）  ←→  src/theme/views/*（页面）
                                                                        ↓
                                                                  src/theme/components/*（展示）
```

请求调用点分布在 `stores`、`views` 与少量 `components`（如 account 弹窗）。UI 任务不承担架构整改，
新增调用优先放进 store 或 composables，**不要为了重构而重构**。

## 外壳装配

- 用户端控制台：`App.vue` 在路由之外渲染 `ConsoleShell`（桌面侧栏常驻，窄屏抽屉），
  页面内部的 `UserShell` 检测到外层已提供控制台外壳时只输出内容，避免导航重挂载。
- 管理端：页面自带 `AppLayout`，**绝不**套 `ConsoleShell` / `UserShell` —— 否则 `.st-root` 的令牌与
  compat 样式会污染管理端。判断逻辑在 `App.vue` 的 `consoleChrome`。
- 共享组件（`BaseDialog` 等）通过 `useUserShell()` 注入判断当前是否处于用户端外壳，不再用 DOM 选择器猜。

## i18n

- `src/i18n/index.ts` 按需加载 `locales/zh`、`locales/en`，每个领域一个文件。
- 用户端新增文案优先放 `src/composables/copy/{auth,billing,misc,userCore}.ts`；通用 key 才动 `locales/**`，且只增不改。
- zh / en 必须一一对应（本项目不写单测，人工核对）。

## 样式系统

- 用户端：`src/theme/styles/simple-theme.css` 提供 `--st-*` 令牌与 `.st-*` 组件类；
  `simple-theme-compat.css` 把旧 Tailwind 类在 `.st-root` 作用域内映射到新设计；暗色靠根节点 `class="dark"` 切换。
- `tailwind.config.js` 定义色板与扫描范围；禁止在组件里写死十六进制颜色。
- 设计规范见 [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md)。

## 构建与部署

| 形态 | 命令 | 说明 |
| --- | --- | --- |
| 静态站点 | `pnpm build` → `dist/` | 交给 Nginx，需 `/api`、`/v1`、`/setup` 反代 + SPA 回退 |
| 本地预览 | `pnpm preview` | 用 `dist/` 起服务，同样把 API 代理到后端 |
| 自定义产物目录 | `VITE_OUT_DIR=... pnpm build` | 默认 `dist` |

`vite.config.ts` 负责：`@` → `src` 别名、dev/preview 代理、开发态注入公开配置与本地登录态、
按库分包（vue / ui / chart / i18n / stripe / misc）。
