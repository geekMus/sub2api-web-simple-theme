# 用户端 / 管理端越界基线

> 生成方式：`node scripts/check-boundaries.mjs --strict --json`（**以脚本实际输出为准**，本文件不手工维护条目）
> 最近更新：2026-11-29（阶段 1 / 阶段 2 完成后复测）
> 关联方案：[USER-ADMIN-ISOLATION-PLAN.md](./USER-ADMIN-ISOLATION-PLAN.md) 第 4 节（目标结构与边界规则）、第 5 节阶段 5（边界守卫）

## 0. 一句话结论

**两端交叉 import 已归零。** `--strict` 与默认模式都是 **0 条**、白名单为空。

起点是 27 条（用户→管理 19、管理→用户 8）。阶段 1 的目录迁移与阶段 2 的样式拆分
把它们全部修掉，过程中没有新增任何越界（默认模式每次都是 exit 0）。

## 1. 分区规则（与脚本内 `classify()` 一致）

| 侧 | 目录 |
| --- | --- |
| **用户端 user** | `src/views/user/**`、`src/views/auth/**`、`src/views/public/**`、`src/views/{HomeView,ModelPlazaView,KeyUsageView,NotFoundView,LegalDocumentView,CustomPageView}.vue`、`src/components/user/**`、`src/components/shell/**`、`src/components/ui/user/**` |
| **管理端 admin** | `src/views/admin/**`、`src/components/admin/**`、`src/components/layout/**`、`src/features/prompt-audit/**`、`src/features/channel-monitor-v2/**`、`src/components/ui/admin/**` |
| **中立** | 其余（`api/ stores/ utils/ composables/ router/ i18n/`、`components/common/`、`components/monitor/`、`components/icons/` …）——不参与两侧判定 |

判定口径：只有 **user → admin** 与 **admin → user** 两类算越界；中立文件引用任一侧都不算。
import 解析覆盖 `import … from`、`export … from`、`import '…'`、`import('…')`，支持 `@/` 别名与相对路径，会解析到真实文件（含 `index.ts` barrel）。

## 2. 当前基线

| 指标 | 数值 |
| --- | ---: |
| 扫描文件（.vue + .ts） | 594 |
| 解析到的 src 内 import | 1850 |
| 越界合计 | **0** |
| 用户端 → 管理端 | **0** |
| 管理端 → 用户端 | **0** |
| 白名单条目 | **0** |
| 默认模式判失败 | **0** |
| `--strict` 判失败 | **0** |

## 3. 27 条历史越界是怎么修掉的

| 原关系 | 条数 | 修法 | 阶段 |
| --- | ---: | --- | --- |
| 11 个 `views/auth/*` → `components/layout/index.ts`（AuthLayout） | 11 | `AuthLayout.vue` 迁到 `components/shell/`（它内部就包着 UserShell，本质是用户端外壳） | 1 |
| `views/ModelPlazaView.vue` → `components/layout/AppLayout.vue` | 1 | `?embedded=1` 内嵌形态拆到 `views/admin/ModelPlazaView.vue` + 新增 `/admin/model-plaza` 路由 | 1 |
| `views/user/BatchImageGuideView.vue` → `components/layout/TablePageLayout.vue` | 1 | 新增用户端 `components/user/common/TablePage.vue`，删掉 `TablePageLayout` 的 `variant="user"` 双形态 | 1 |
| `views/user/ChannelStatusV2View.vue` → `features/channel-monitor-v2/*` | 6 | 6 个共用可视化组件与 `monitorFormat`/`monitorZoom` 下沉到中立的 `components/monitor/`；仅管理端用的 `MonitorSettingsPanel` 归 `components/admin/monitor/` | 1 |
| `components/layout/AuthLayout.vue` → `components/shell/UserShell.vue` | 1 | 同上（整文件迁走） | 1 |
| `components/admin/monitor/MonitorFormDialog.vue` → `components/user/monitor/ProviderIcon.vue` | 1 | `ProviderIcon` 下沉到 `components/icons/` | 1 |
| `components/admin/user/UserEditModal.vue` → `components/user/UserAttributeForm.vue` | 1 | `UserAttributeForm` 只有管理端在用，移到 `components/admin/user/` | 1 |
| `views/admin/UsersView.vue` → `components/user/{UserConcurrencyCell,PlatformUsageBreakdown,PlatformCostCell,UserPlatformQuotaCell,UserAttributesConfigModal}` | 5 | 同样只有管理端在用，全部移到 `components/admin/user/` | 1 |

## 4. 未计入的近似耦合（不算越界，但值得知道）

脚本只判「两侧目录之间」的 import，下面这些不触发告警，但改代码时仍要留意：

- `components/common/**` 里仍有若干被两端共用的组件（`BaseDialog`、`Select`、`Pagination`、
  `DataTable`、`ConfirmDialog`、`EmptyState`、`GroupBadge`、`PlatformIcon`、`LoadingSpinner`、
  `LocaleSwitcher`、`IpGeoCell`、`IpGeoBatchToolbar`、`MonitorQuotaView` 等）。
  它们是**中立**的：靠 `.st-root` 作用域与 `provide/inject` 区分外观，不靠 import 归属。
  要彻底拆成两份属于方案阶段 3，不在本次范围。
- `styles/user-dialog.css` 用 `body:has(.st-root)` 选用户端弹窗，这是 CSS 层的运行时判定，
  方案第 4 节禁止的是**组件里**做 DOM 探测（`BaseDialog` 已改为 `provide/inject`）。
- `components/modelPlaza/**` 是中立目录，被用户端页面与管理端页面各引一份。

## 5. ESLint 规则的分阶段启用建议

当前 `.eslintrc.cjs` 没有 `overrides`，而基线上已经 0 条越界 —— 现在可以安全地开始启用：

| 步骤 | 做法 | 何时可以进入下一步 |
| --- | --- | --- |
| 1（现在） | 只靠 `scripts/check-boundaries.mjs` 守（已在 AGENTS.md 写进流程） | 已满足 |
| 2 | 给 `src/components/{user,shell,admin,layout}/**` 与 `src/components/ui/**` 加 `no-restricted-imports`，级别 `warn` | 观察一周无新增 warn |
| 3 | 把 `src/views/{user,auth,admin}/**` 也纳入 `warn` | 同上 |
| 4 | 全部升 `error`，并接进 CI | — |

说明：`.eslintignore` 第 13 行已忽略 `scripts/`，所以边界脚本本身不参与 `pnpm lint:check`，
加它不会拖慢现有 lint 闸门。

## 6. 手动复跑

```bash
node scripts/check-boundaries.mjs            # 默认：只把「新增越界」算失败
node scripts/check-boundaries.mjs --strict   # 严格：白名单也计入（现在与默认一样）
node scripts/check-boundaries.mjs --json     # 机器可读
```
