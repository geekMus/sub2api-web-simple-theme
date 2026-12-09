# 任务落点

改界面先在这里找落点。不在表里、或落在 `src/upstream/**`、`src/api/**`、`src/types/**`，
先说明原因再动手。

## 用户端

| 想做的事 | 落点 |
| --- | --- |
| 新增页面 | `src/theme/views/user/XxxView.vue` + `src/router/index.ts` + `src/composables/copy/` |
| 改外壳（顶栏 / Tab / 侧栏） | `src/theme/components/shell/**` |
| 改登录 / 注册 / 找回密码 | `src/theme/views/auth/**` + `src/theme/components/auth/**` |
| 改公开页 | `src/theme/views/{HomeView,KeyUsageView,NotFoundView}.vue`、`views/public/**` |
| 改控制台页面 | `src/theme/views/user/**` |
| 改隐形归属信息 | 改数据源（`package.json` 的 name/version/license/repository、`NOTICE` 的版权、`upstream.lock.json` 的上游版本）后跑 `bun run attribution:sync`；生成物：`src/utils/attribution.generated.ts`、`public/humans.txt`、`index.html` 的 `@attribution` 块；banner 逻辑在 `src/utils/attribution.ts`；部署版本（上游版本+日期/commit/buildTime/version.json）→ `scripts/lib/version.ts` + `scripts/build-version.ts`，随 `bun run build` 自动生成；合入 `main` 由 `.github/workflows/release.yml` 自动发版（tag 形如 `v0.2.28-2026.12.08`），提交标题带 `[no-release]` 可跳过发版 |
| 改右键菜单 | 通用状态/渲染 → `src/theme/composables/useUserContextMenu.ts`、`src/theme/components/shell/UserContextMenu.vue`；空白菜单 → `ConsoleShell.openBlankContextMenu`；行级 → 对应视图 `@contextmenu` + `openMenu` |
| 改控制台入口显隐 | 功能开关 → `src/theme/composables/useConsoleCapabilities.ts`；计费能力 → `src/utils/siteBillingMode.ts`（充值中心/我的订单同进同退）；直达兜底 → `src/router/meta.d.ts` 的 `featureFlag` / `requiresBilling` |
| 改联系方式 / QQ 群 | 公开配置 `contact_info`，结构见 [docs/CONTACT-INFO.md](../docs/CONTACT-INFO.md)，渲染组件 `src/theme/components/common/ContactChannels.vue` |
| 改充值中心 / 支付页 | `src/upstream-ext/payment/**`（页面排版我们维护，支付流程引用 `@/upstream/components/payment/**`） |
| 改表格 / 弹窗 / 表单 | `src/theme/components/common/**`、`components/{keys,user,payment,monitor,modelPlaza}/**` |
| 改图表 | `src/theme/components/charts/**` |
| 改颜色 / 间距 / 圆角 / 阴影 / 动效 | `src/theme/styles/simple-theme.css` + `tailwind.config.js` |
| 改文案 | `src/composables/copy/{auth,billing,misc,userCore}.ts`；通用 key 走 `src/i18n/locales/{zh,en}/`（只增不改） |
| 改路由与标题 | `src/router/{index,title,meta.d}.ts` |

## 管理端

| 想做的事 | 落点 |
| --- | --- |
| 管理端页面 / 组件 | **不改**，上游原版 |
| 给管理端加扩展 | `src/upstream-ext/**` + `src/router/index.ts`（参考 `AdminModelPlazaView.vue`） |
| 上游同步 | `bun scripts/sync-upstream.ts --ref <sha>`（见 [structure.md](./structure.md) 第 5 节） |

## 内核区（改动必须登记）

| 想做的事 | 落点 | 附加动作 |
| --- | --- | --- |
| 改请求参数 / 接口路径 / 字段名 | **不许** | 登记 `docs/UI-REQUESTS.md` |
| 新增后端字段类型 | **不许** | 登记 `docs/UI-REQUESTS.md` |
| 新增 i18n key | `src/i18n/locales/{zh,en}/**`（zh/en 同步） | 登记 `docs/KERNEL-PATCHES.md` |
| 改 Pinia 视图状态 | `src/stores/**`（不得改请求参数） | 登记 |
| 新增纯函数 / 组合式函数 / 常量 | `src/utils/**`、`src/composables/**`、`src/constants/**` | 登记 |
| 改全局样式变量 | `src/style.css`、`src/theme/styles/**` | — |

## 脚本与文档

| 想做的事 | 落点 |
| --- | --- |
| 改四区守卫 | `scripts/check-boundaries.ts` + [structure.md](./structure.md) + `AGENTS.md` |
| 改内核补丁校验 | `scripts/check-kernel-drift.ts` + `docs/KERNEL-PATCHES.md` |
| 改上游同步 | `scripts/sync-upstream.ts` |
| 截图 / 巡检 | `scripts/dev/shot.ts`、`scripts/dev/verify.ts`（见 [verify.md](./verify.md)） |
| 改开发栈 | `scripts/devstack/**` + `docs/DEVSTACK.md`（命令、端口、环境、日志） |
| 改在线演示站 | `src/upstream-ext/demo/**` + `docs/DEMO.md` + `.github/workflows/release.yml` 的 `demo` job |
| 改文档 | `README.md`、`AGENTS.md`、`agents/**`、`docs/**` |

## 基线

- 路由集中定义在 `src/router/index.ts`。
- 设计令牌与组件类集中在 `src/theme/styles/simple-theme.css`（`--st-*` / `.st-*`）。
- 内核补丁登记见 `docs/KERNEL-PATCHES.md`，由 `bun run check:kernel` 校验。
