# 用户端 / 管理端彻底隔离重构方案

> 状态：**待执行**（已完成的越界修复见文末「附录 A」）
> 目标：在代码层面把「普通用户界面」与「超级管理员界面」彻底割裂，互不引用、互不影响样式。
> 前置约定：管理端界面冻结（AGENTS.md 第 1 节），本次重构**不改管理端视觉**，只解除耦合。

---

## 0. 一句话结论

当前项目**没有真正的两端隔离**。隔离只靠「CSS 类作用域 + DOM 运行时探测」，而管理端页面实际上被套进了用户端外壳 `.st-root` 内部，导致所有用户端样式在管理端同样生效。要彻底割裂，必须先修正外壳归属，再按目录/样式/组件三层拆分，最后加机器可执行的边界守卫。

---

## 1. 现状量化（基于当前 HEAD）

| 维度 | 数据 |
|---|---|
| 公共组件 `src/components/common/*.vue` | **42 个** |
| 其中双方共用 | **19 个** |
| 仅管理端 | 14 个 |
| 仅用户端 | 4 个 |
| 管理端 Vue 文件 | 109 个 |
| 用户端 Vue 文件 | 110 个 |
| 路由 `requiresAdmin: true` | 24 处 |
| 路由 `requiresAuth: true` | 41 处 |
| 旧设计系统类在管理端命中 | **1411 处** |
| 旧设计系统类在用户端命中 | 407 处 |
| 管理端直接使用 `.st-*` 类 | 1 个文件（`layout/AuthLayout.vue`，实为 auth 页面外壳） |
| 管理端直接使用 `--st-*` 令牌 | 2 个文件 |
| 样式总行数 | 2235 行 / 7 个文件 |

### 最重的共用组件

| 组件 | 管理端引用 | 用户端引用 |
|---|---:|---:|
| `BaseDialog` | 55 | 9 |
| `Select` | 38 | 8 |
| `Pagination` | 23 | 3 |
| `ConfirmDialog` | 20 | 2 |
| `DataTable` | 17 | 2 |
| `EmptyState` | 15 | 2 |
| `GroupBadge` | 8 | 1 |
| `PlatformIcon` | 5 | 2 |

---

## 2. 根因：管理端被套进用户端外壳（P0）

`src/App.vue:23-27`：

```ts
const consoleChrome = computed(() =>
  !!authStore?.isAuthenticated &&
  (route.meta?.requiresAuth === true || CONSOLE_ROUTE_NAMES.has(String(route.name ?? '')))
)
```

全部 `/admin/**` 路由都是 `requiresAdmin: true`，其中 24 处显式 `requiresAuth: true`。

结果：访问 `/admin/dashboard` 时同时渲染

1. `ConsoleShell`（`.st-root st-grain cc`，用户端九项侧栏）
2. 页面自己的 `AppLayout`（管理端侧栏 + 顶栏）

即**双壳**。由此产生连锁问题：

- `simple-theme-compat.css` 的 `.st-root .card/.btn/.table/.badge/.select-trigger` 在管理端页面同样命中；
- `body:has(.st-root)` 的全部弹窗 / Toast / 下拉规则在管理端同样命中；
- `BaseDialog.vue:145` 的 `document.querySelector('.st-root')` 探测会把**管理端弹窗误判为用户端弹窗**，套上 `modal-content--simple`；
- `simple-theme.css` 的 `.st-root::before/::after` 光晕噪点会出现在管理端页面。

> `simple-theme-compat.css` 文件头注释写「管理后台走 AppLayout，不在 `.st-root` 内」——该假设与运行时**不符**。

---

## 3. 其他已确认的耦合点

| 类别 | 问题 | 位置 |
|---|---|---|
| 样式泄漏 | `onboarding.css`（driver.js 引导，写死 `#14b8a6` 等 hex）由**管理端**外壳引入 | `layout/AppLayout.vue:26` |
| 样式泄漏 | `announcement-markdown.css`（写死 Tailwind 色）无作用域，管理端顶栏公告铃铛也在用 | 组件内 import |
| 令牌泄漏 | `--st-*` 声明在 `:root` / `.dark`，管理端同样继承 | `simple-theme.css:8-124` |
| 全局样式 | `style.css` 组件层（`.btn/.card/.table/.input/.badge/.modal/.dialog` 等）完全无隔离 | `style.css:39-723` |
| 越界改动 | 管理端侧栏改用用户端 `toggleThemeFromEvent`（View Transition 圆形扩散） | `layout/AppSidebar.vue:202,875` |
| 重复实现 | 品牌标 / 主题切换 / 公告（Bell vs Popover）/ 日期范围选择 | 各 2 套 |
| 死代码 | `ThemeTabs.vue`、`LoadingState.vue`、`Skeleton.vue`、`StatCard.vue`、`channels/AvailableChannelsTable.vue`、`payment/PaymentQRDialog.vue` | 0 引用 |

---

## 4. 目标结构

```
src/
├── components/
│   ├── user/                  # 仅用户端（现有 user/ + 从 common 下沉 4 个）
│   ├── admin/                 # 仅管理端（现有 admin/ + 从 common 下沉 14 个）
│   ├── shell/                 # 用户端外壳：UserShell / ConsoleShell / UserTopNav / UserTabBar
│   ├── layout/                # 管理端外壳：AppLayout / AppSidebar / AppHeader / TablePageLayout
│   ├── common/                # 【仅剩中立原子】Toast / NavigationProgress / PlatformIcon / ModelIcon
│   └── ui/
│       ├── user/              # 用户端设计系统：StDialog / StSelect / StPagination / StButton / StCard
│       └── admin/             # 管理端设计系统：沿用旧 .btn/.card 体系的封装
├── styles/
│   ├── base.css               # Tailwind base 层（两端共用，仅重置与排版）
│   ├── admin.css              # 管理端设计系统（从 style.css 拆出 .btn/.card/.table/.input…）
│   ├── user/
│   │   ├── tokens.css         # --st-* 令牌（改为 .st-root 作用域）
│   │   ├── components.css     # .st-* 组件类
│   │   ├── compat.css         # 旧类名兼容层（.st-root 内）
│   │   ├── dialog.css         # 用户端弹窗
│   │   ├── scrollbar.css
│   │   ├── onboarding.css     # 加 .st-root 作用域
│   │   └── markdown.css       # 加 .st-root 作用域
└── composables/
    └── ui/                    # 两端共用的**纯逻辑**（无样式语义）
```

### 边界规则（写入 AGENTS.md）

1. `components/user/**` 禁止 import `components/admin/**`，反之亦然；
2. `components/ui/user/**` 与 `components/ui/admin/**` 互不引用；
3. `components/common/**` 只允许无样式语义的组件；
4. `styles/user/**` 只能通过 `.st-root` / `body:has(.st-root)` 作用域生效；
5. 禁止在共享组件内用 `document.querySelector('.st-root')` 之类运行时探测。

---

## 5. 执行阶段

### 阶段 0：止血（P0，必须先做）

**目标**：让「管理端不在 `.st-root` 内」真正成立。

- [ ] 0.1 `App.vue` 的 `consoleChrome` 增加排除：
  ```ts
  route.meta?.requiresAdmin !== true && !route.path.startsWith('/admin')
  ```
- [ ] 0.2 回退 `layout/AppLayout.vue`、`layout/AppSidebar.vue` 的 5 行越界改动（`data-theme-control`、`toggleThemeFromEvent`），恢复管理端原生主题切换
- [ ] 0.3 把 `onboarding.css` 从 `AppLayout.vue` 移出，只在用户端引导入口引入
- [ ] 0.4 删除 `BaseDialog.vue:144-145` 的 `.st-root` 运行时探测（阶段 0.1 后该探测会失效）

**验收**：
- 管理端任意页面 DOM 中不存在 `.st-root`；
- 管理端弹窗不带 `modal-content--simple` 类；
- 管理端侧栏主题切换不播放圆形扩散动画。

**风险**：管理端首次脱离 `.st-root`，外观会有变化（这是预期效果），需逐页截图验收。

---

### 阶段 1：目录与边界

- [ ] 1.1 14 个「仅管理端」组件迁入 `components/admin/common/`：
  `Toggle`、`HelpTooltip`、`ProxySelector`、`Input`、`TextArea`、`PlatformTypeBadge`、`AnnouncementBell`、`ExportProgressDialog`、`GroupCapacityBadge`、`GroupSelector`、`ImageUpload`、`ProxyAdBanner`、`SubscriptionProgressMini`、`VersionBadge`
- [ ] 1.2 4 个「仅用户端」组件下沉到 `components/user/common/`：
  `AnnouncementDetailDialog`、`SearchInput`、`AutoRefreshButton`、`ContextMenu`
- [ ] 1.3 更新所有 import 路径（约 60 处）
- [ ] 1.4 同步更新 `components/common/index.ts` 导出

**注意依赖链**：`ConfirmDialog/ExportProgressDialog → BaseDialog`、`Pagination → Select`、`GroupOptionItem/GroupSelector → GroupBadge → PlatformIcon`、`PlatformTypeBadge → PlatformIcon + GrokFreeIcon`，迁移时需整链移动。

---

### 阶段 2：样式隔离

- [ ] 2.1 `--st-*` 令牌从 `:root` / `.dark` 迁到 `.st-root` / `.st-root.dark`（或 `:root:has(.st-root)`）
- [ ] 2.2 `style.css` 拆分为：
  - `styles/base.css`：`@layer base`（`*`、`body`、滚动条按钮、selection）——两端共用
  - `styles/admin.css`：`@layer components` 全部旧类名（`.btn/.card/.table/.input/.badge/.modal/.dialog/.sidebar/.tabs`…）——管理端专用
- [ ] 2.3 `styles/user/` 重组：tokens / components / compat / dialog / scrollbar / onboarding / markdown
- [ ] 2.4 `onboarding.css`、`announcement-markdown.css` 加 `.st-root` 作用域
- [ ] 2.5 `main.ts` 引入顺序调整：`base.css → admin.css → user/*`
- [ ] 2.6 `tailwind.config.js` 的 `ink/jade/paper`（当前零引用）标记为 user-only 或移除

**验收**：管理端只加载 `base.css + admin.css`；用户端额外加载 `user/*`。

---

### 阶段 3：公共组件拆分（成本最大）

按三类处理 19 个共用组件：

#### A. 拆成两个版本（15 个）

| 组件 | 用户端版本 | 管理端版本 | 共享逻辑下沉 |
|---|---|---|---|
| `BaseDialog` | `ui/user/StDialog.vue` | `ui/admin/AdminDialog.vue`（沿用旧 `modal-*`） | 焦点管理、Esc、滚动锁 → `composables/ui/useDialogBehavior.ts` |
| `Select` | `ui/user/StSelect.vue` | `ui/admin/AdminSelect.vue` | 键盘导航、搜索、远程搜索 → `composables/ui/useSelectBehavior.ts` |
| `Pagination` | `ui/user/StPagination.vue` | `ui/admin/AdminPagination.vue` | 分页计算 → `composables/ui/usePagination.ts` |
| `ConfirmDialog` | `ui/user/StConfirm.vue` | `ui/admin/AdminConfirm.vue` | — |
| `DataTable` | `ui/user/StTable.vue` | `ui/admin/AdminTable.vue` | 排序/列宽/选择 → `composables/ui/useTableState.ts` |
| `EmptyState` | `ui/user/StEmpty.vue` | `ui/admin/AdminEmpty.vue` | — |
| `GroupBadge` | `ui/user/StGroupBadge.vue` | `ui/admin/AdminGroupBadge.vue` | 倍率格式化 |
| `GroupOptionItem` | `ui/user/StGroupOption.vue` | `ui/admin/AdminGroupOption.vue` | — |
| `LocaleSwitcher` | `ui/user/StLocaleSwitcher.vue` | `ui/admin/AdminLocaleSwitcher.vue` | i18n 切换逻辑 → `composables/ui/useLocaleSwitch.ts` |
| `DateRangePicker` | `ui/user/StDateRange.vue` | `ui/admin/AdminDateRange.vue` | 日期计算 → `composables/ui/useDateRange.ts` |
| `IpGeoCell` | `ui/user/StIpGeo.vue` | `ui/admin/AdminIpGeo.vue` | IP 查询 → `composables/ui/useIpGeo.ts` |
| `IpGeoBatchToolbar` | `ui/user/StIpGeoBatch.vue` | `ui/admin/AdminIpGeoBatch.vue` | 同上 |
| `MonitorQuotaView` | `ui/user/StQuotaView.vue` | `ui/admin/AdminQuotaView.vue` | 配额计算 |
| `LoadingSpinner` | `ui/user/StSpinner.vue` | `ui/admin/AdminSpinner.vue` | — |
| `PlatformIcon` | `ui/user/StPlatformIcon.vue` | `ui/admin/AdminPlatformIcon.vue` | 图标资源映射 → `utils/platformIcons.ts` |

#### B. 保留中立（3 个）

`Toast`、`NavigationProgress`、`ModelIcon` —— 留在 `components/common/`，样式改用两端都能接受的基础变量。

#### C. 角色分支 → 拆开（1 个）

`AnnouncementPopup` 的 `isAdmin` 分支拆成：

- `components/user/AnnouncementPopup.vue`（用户端弹窗）
- `components/admin/AnnouncementPreview.vue`（管理端预览）
- 删除 `isAdmin` 判断

---

### 阶段 4：清理死代码

- [ ] 4.1 删除：`ThemeTabs.vue`、`LoadingState.vue`、`Skeleton.vue`、`StatCard.vue`、`channels/AvailableChannelsTable.vue`、`payment/PaymentQRDialog.vue`
- [ ] 4.2 清理 `components/common/index.ts` 的死导出

---

### 阶段 5：边界守卫（防止回退）

- [ ] 5.1 ESLint 加 `no-restricted-imports` 规则：

```js
// .eslintrc.cjs
overrides: [
  {
    files: ['src/components/user/**', 'src/components/shell/**', 'src/views/user/**', 'src/views/auth/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['@/components/admin/**', '@/components/layout/**', '@/components/ui/admin/**'], message: '用户端不得引用管理端代码' }],
      }],
    },
  },
  {
    files: ['src/views/admin/**', 'src/components/admin/**', 'src/components/layout/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['@/components/user/**', '@/components/shell/**', '@/components/ui/user/**'], message: '管理端不得引用用户端代码' }],
      }],
    },
  },
]
```

- [ ] 5.2 加一个 CI 检查脚本 `scripts/check-boundaries.mjs`，扫描 import 图
- [ ] 5.3 更新 `AGENTS.md`，写入第 4 节的边界规则

---

## 6. 风险与注意事项

| 风险 | 说明 | 缓解 |
|---|---|---|
| **管理端外观变化** | 阶段 0 后管理端首次脱离 `.st-root` | 逐页截图对比，先只做阶段 0 验证 |
| **回归面大** | 19 个组件 × 平均 30 处引用 = 约 570 处 import 变更 | 分阶段提交，每阶段独立可回滚 |
| **样式重复** | 拆成两版后两端各自维护 | 共享逻辑下沉 `composables/ui/`，样式才分开 |
| **不建议** | 用 `variant` prop 做单组件双形态 | 当前 `BaseDialog` 已证明会让归属难以判断 |
| **依赖链** | 迁移时需整链移动（GroupBadge → PlatformIcon 等） | 按依赖拓扑排序迁移 |

---

## 7. 建议执行顺序

```
阶段 0（止血）→ 阶段 5（守卫，防止继续越界）→ 阶段 1（目录）→ 阶段 2（样式）→ 阶段 3（组件拆分）→ 阶段 4（清理）
```

先做 5 再做 1，可以避免拆分过程中继续产生新的越界引用。

---

## 8. 每个阶段的提交约定

- 一个阶段一个 PR / 一次提交；
- 提交信息格式：`refactor(isolation): 阶段 N —— 描述`；
- 每次提交前跑 `pnpm lint:check` + `pnpm typecheck`；
- 阶段 0 必须附管理端逐页截图（亮/暗）。

---

## 附录 A：已完成的越界修复

| 项 | 状态 | 提交 |
|---|---|---|
| `src/views/setup/SetupWizardView.vue` 被整页重做（越界） | ✅ 已回退到初始版本 `c543b02` | `df3342a` |

## 9. 验收清单

- [ ] 管理端任意页面 DOM 中无 `.st-root`
- [ ] 管理端只加载 `base.css + admin.css`
- [ ] 管理端弹窗不带 `modal-content--simple`
- [ ] `components/user/**` 与 `components/admin/**` 零交叉引用
- [ ] ESLint 边界规则生效且 CI 通过
- [ ] 删除死代码后构建正常
- [ ] 用户端视觉与当前一致（截图对比）
- [ ] 管理端视觉与重构前一致（截图对比）
