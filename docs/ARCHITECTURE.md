# 架构

## 技术栈

Vue 3.5（`<script setup>` + TypeScript）、Vite 7、Pinia、vue-router 4（`createWebHistory`）、
vue-i18n 11（runtime-only，无 `unsafe-eval`）、Tailwind 3 + CSS 变量。

## 启动链路

```
index.html                      Vite 注入 window.__APP_CONFIG__（公开配置）与开发登录态
└─ src/main.ts                  initThemeClass → createApp → pinia → 注入配置 → i18n → router → mount
   └─ src/App.vue               全局壳：ConsoleShell、Toast、公告弹窗、合规弹窗
      └─ src/router/index.ts    路由 → theme 视图 / upstream 视图
         └─ src/theme/views/**  用户端页面（多数套 UserShell）
```

路由是 **HTML5 history 模式**，独立部署必须配 SPA 回退，否则刷新子路由 404。

## 四区

| 区 | 目录 | 可否改 |
| --- | --- | --- |
| upstream | `src/upstream/**` | 禁止手改（脚本生成） |
| theme | `src/theme/**` | 可改，我们的用户端 |
| ext | `src/upstream-ext/**` | 可改 |
| compose | `src/router/**`、`App.vue`、`main.ts` | 可改，只做装配 |
| kernel | `src/{api,types,stores,i18n,utils,composables,constants}/**`、`src/style.css` | 谨慎，改动必须登记 |

规则见 [../agents/structure.md](../agents/structure.md)。

## 数据流

```
后端 REST /api/v1/**  ←→  src/api/*.ts（请求 + 类型，冻结）
                          ↑
                    src/stores/*（缓存与跨组件状态）  ←→  src/theme/views/*（页面）
                                                          ↓
                                                    src/theme/components/*（展示）
```

新增调用优先放进 store 或 composables，不要为了重构而重构。

## 外壳装配

- 用户端的 `App.vue` 在路由之外渲染 `ConsoleShell`。页面内 `UserShell` 检测到外层已提供外壳时只输出内容，避免导航重挂载。
- 控制台导航按工作台、模型与渠道、账户与余额分组。桌面侧栏默认展开，底部按钮可切换到图标模式，浏览器保存选择。窄屏使用顶栏抽屉，沿用相同的分组。
- 控制台顶栏采用单行布局。桌面分为页面标题、余额、语言与公告、账户四块，点击余额可查看可用、冻结和总额。窄屏显示菜单按钮和标题，右侧显示语言、公告和头像。窄屏的余额在账户卡片里查看。
- 管理端：页面自带 `AppLayout`，**绝不**套 `ConsoleShell` / `UserShell`，
  否则 `.st-root` 的令牌与 compat 样式会污染管理端。判断在 `App.vue` 的 `consoleChrome`。
- 共享组件通过 `useUserShell()` 判断是否在用户端外壳内，不用 DOM 选择器猜。

## 用户仪表盘

- 页面依次显示最新公告、账户与用量概览、快捷入口、用量趋势和模型用量、最近调用。启用渠道监控时，最近调用旁会显示状态摘要。
- 概览与快捷入口、两张图表、最近调用与状态摘要在空间充足时并排，窄内容区按同一顺序纵向展示。图表日期与粒度共用一组筛选，默认显示最近 7 天的每日用量。

## i18n

- `src/i18n/index.ts` 按需加载 `locales/{zh,en}`，每个领域一个文件。
- 用户端文案优先放 `src/composables/copy/{auth,billing,misc,userCore}.ts`；通用 key 才动 `locales/**`，只增不改。
- zh / en 必须一一对应（不写单测，人工核对）。

## 样式

- `src/theme/styles/simple-theme.css` 提供 `--st-*` 令牌与 `.st-*` 组件类；
  `simple-theme-compat.css` 把旧 Tailwind 类在 `.st-root` 作用域内映射到新设计；暗色靠根节点 `class="dark"`。
- `tailwind.config.js` 定义色板与扫描范围。禁止组件里写死十六进制颜色。
- 规范见 [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md)。

## 构建

| 形态 | 命令 | 说明 |
| --- | --- | --- |
| 静态站点 | `pnpm build` → `dist/` | Nginx 需 `/api`、`/v1`、`/setup` 反代 + SPA 回退 |
| 本地预览 | `pnpm preview` | 用 `dist/` 起服务并代理 API |
| 自定义产物目录 | `VITE_OUT_DIR=... pnpm build` | 默认 `dist` |

`vite.config.ts` 负责：`@` → `src` 别名、dev/preview 代理、开发态注入公开配置与本地登录态、
按库分包（vue / ui / chart / i18n / stripe / misc）、首屏预热。
