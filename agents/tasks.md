# 任务落点

改界面之前先在这里找落点。落点不在表里，或落在 `src/upstream/**`、`src/api/**`、`src/types/**`，
先说明原因再动手，不要绕。

## 用户端页面

| 想做的事 | 落点 |
| --- | --- |
| 新增用户端页面 | `src/theme/views/user/XxxView.vue` + `src/router/index.ts` 加路由 + `src/composables/copy/` 加文案 |
| 改用户端外壳（顶栏 / 底部 Tab / 侧栏） | `src/theme/components/shell/**`（`UserShell`、`ConsoleShell`、`UserTopNav`、`UserTabBar`） |
| 改登录 / 注册 / 找回密码 | `src/theme/views/auth/**` + `src/theme/components/auth/**` |
| 改公开页（首页 / 法务 / 404 / Key 用量查询） | `src/theme/views/{HomeView,KeyUsageView,NotFoundView}.vue`、`src/theme/views/public/**` |
| 改控制台页面 | `src/theme/views/user/**` |
| 改用户端表格 / 弹窗 / 表单控件 | `src/theme/components/common/**`、`src/theme/components/{keys,user,payment,monitor,modelPlaza}/**` |
| 改图表 | `src/theme/components/charts/**` |
| 改颜色 / 间距 / 圆角 / 阴影 / 动效 | `src/theme/styles/simple-theme.css`（令牌）+ `tailwind.config.js` |
| 改用户端文案 | `src/composables/copy/{auth,billing,misc,userCore}.ts`；通用 key 走 `src/i18n/locales/{zh,en}/`（只增不改） |
| 改路由与标题 | `src/router/index.ts`（只限路由与 meta）、`src/router/title.ts`、`src/router/meta.d.ts` |

## 管理端

| 想做的事 | 落点 |
| --- | --- |
| 管理端页面 / 组件 | **不改**。上游原版，由 `scripts/sync-upstream.mjs` 生成 |
| 确需给管理端加页面或扩展 | `src/upstream-ext/**` + `src/router/index.ts`（参考 `AdminModelPlazaView.vue`） |
| 上游同步 | `node scripts/sync-upstream.mjs --ref <sha>`（见 [structure.md](./structure.md) 第 5 节） |

## 内核区（谨慎，改动必须登记）

| 想做的事 | 落点 | 附加动作 |
| --- | --- | --- |
| 改请求参数 / 接口路径 / 字段名 | **不许** | 登记 `docs/UI-REQUESTS.md` |
| 新增后端字段的类型 | **不许** | 登记 `docs/UI-REQUESTS.md` |
| 新增 i18n key | `src/i18n/locales/{zh,en}/**`（zh/en 必须同步） | 登记 `docs/KERNEL-PATCHES.md` |
| 改 Pinia 视图状态 | `src/stores/**`（不得改请求参数） | 登记 `docs/KERNEL-PATCHES.md` |
| 新增纯函数工具 | `src/utils/**` | 登记 `docs/KERNEL-PATCHES.md` |
| 新增组合式函数 | `src/composables/**` | 登记 `docs/KERNEL-PATCHES.md` |
| 新增常量 | `src/constants/**` | 登记 `docs/KERNEL-PATCHES.md` |
| 改全局样式变量 | `src/style.css`（谨慎）、`src/theme/styles/**` | — |

## 脚本与文档

| 想做的事 | 落点 |
| --- | --- |
| 改四区守卫规则 | `scripts/check-boundaries.mjs` + [structure.md](./structure.md) + `AGENTS.md` 第 2 节 |
| 改内核补丁校验 | `scripts/check-kernel-drift.mjs` + `docs/KERNEL-PATCHES.md` |
| 改上游同步逻辑 | `scripts/sync-upstream.mjs` |
| 截图 / 全量巡检 | `scripts/dev/shot.mjs`、`scripts/dev/verify.mjs`（见 [verify.md](./verify.md)） |
| 改文档 | `README.md`、`AGENTS.md`、`agents/**`、`docs/**`（只写当前结论） |

## 当前基线（改动前心里有数）

- 路由：38 条用户端（`@/theme`）、25 条管理端/setup（`@/upstream`）、1 条扩展（`@/upstream-ext`）。
- 用户端视图：`views/*.vue` 4 个、`views/user` 22 个、`views/auth` 13 个、`views/public` 1 个。
- 设计令牌与组件类集中在 `src/theme/styles/simple-theme.css`（`--st-*` 与 `.st-*`）。
- 内核补丁当前 11 条，登记在 `docs/KERNEL-PATCHES.md`。
