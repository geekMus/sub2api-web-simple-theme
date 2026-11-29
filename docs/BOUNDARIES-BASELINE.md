# 用户端 / 管理端越界基线

> 生成方式：`node scripts/check-boundaries.mjs --strict --json`（**以脚本实际输出为准**，本文件不手工维护条目）
> 采集时间：2026-11-29　·　Node >= 20　·　扫描范围 `src/**/*.vue` + `src/**/*.ts`
> 注：采集时阶段 0/1/2/4 正在并行推进，**文件数与 import 数会随之变动**；需要盯住的指标是**越界条数（27）**。
> 关联方案：[USER-ADMIN-ISOLATION-PLAN.md](./USER-ADMIN-ISOLATION-PLAN.md) 第 4 节（目标结构与边界规则）、第 5 节阶段 5（边界守卫）

## 0. 一句话结论

当前 `src/` 共有 **27 条**跨侧 import：**用户端 → 管理端 19 条**、**管理端 → 用户端 8 条**，
去重后落到 **9 个「引用方 → 目标」关系**上。其中 **11 条同源**（11 个 auth 视图引用同一个 `AuthLayout`），
真正需要改代码的点只有 8 处。全部已登记进脚本白名单，**默认模式通过（0 条新增）**，`--strict` 下 27 条全部报错。

## 1. 分区规则（与脚本内 `classify()` 一致）

| 侧 | 目录 |
| --- | --- |
| **用户端 user** | `src/views/user/**`、`src/views/auth/**`、`src/views/public/**`、`src/views/{HomeView,ModelPlazaView,KeyUsageView,NotFoundView,LegalDocumentView,CustomPageView}.vue`、`src/components/user/**`、`src/components/shell/**`、`src/components/ui/user/**` |
| **管理端 admin** | `src/views/admin/**`、`src/components/admin/**`、`src/components/layout/**`、`src/features/prompt-audit/**`、`src/features/channel-monitor-v2/**`、`src/components/ui/admin/**` |
| **中立** | 其余（`api/ stores/ utils/ composables/ router/ i18n/`、`components/common/`、`components/account/`、`components/payment/` …）——不参与两侧判定 |

判定口径：只有 **user → admin** 与 **admin → user** 两类算越界；中立文件引用任一侧都不算（见第 4 节「未计入的近似耦合」）。
import 解析覆盖 `import … from`、`export … from`、`import '…'`、`import('…')`，支持 `@/…` 别名与相对路径，会解析到真实文件（含 `index.ts` barrel）。

## 2. 基线总览

| 指标 | 数值 |
| --- | ---: |
| 扫描文件（.vue + .ts） | 592 |
| 解析到的 src 内 import | 1564 |
| 越界合计 | **27** |
| 用户端 → 管理端 | **19** |
| 管理端 → 用户端 | **8** |
| 其中已登记白名单 | 27 |
| 默认模式判失败 | **0** |
| `--strict` 判失败 | 27 |

## 3. 越界明细

### 3.1 用户端 → 管理端（19 条 / 4 个关系）

| # | 引用方 | 被引用 | 条数 | 原因 | 修复阶段 |
| ---: | --- | --- | ---: | --- | --- |
| A | `src/views/auth/*.vue`（11 个视图） | `src/components/layout/index.ts`（barrel → `AuthLayout.vue`） | 11 | **`AuthLayout` 是用户端外壳**（内部就是 `UserShell`），却放在管理端外壳目录 `components/layout/`。11 个 auth 视图经 barrel 引用它 | 阶段 1（目录） |
| B | `src/views/ModelPlazaView.vue:20` | `src/components/layout/AppLayout.vue` | 1 | 模型广场 `?embedded=1` 的「后台内嵌形态」直接套管理端 `AppLayout`（模板 `v-if="isEmbedded"`），用户端页面因此持有管理端外壳 | 阶段 3（组件拆分） |
| C | `src/views/user/BatchImageGuideView.vue:785` | `src/components/layout/TablePageLayout.vue` | 1 | 单组件双形态：用户端用 `variant="user"`（全仓唯一一处该用法），管理端 13 个视图用默认形态。方案第 6 节明确不推荐 variant 双形态 | 阶段 3（组件拆分） |
| D | `src/views/user/ChannelStatusV2View.vue`（480-484、514） | `src/features/channel-monitor-v2/{FilterMultiSelect,MetricCell,MonitorRankBadge,MonitorTrendChart,RelayPulseMatrix}.vue` + `monitorFormat.ts` | 6 | 该 feature 目录实际被**两端共用**（用户端 6 处、管理端 `ChannelMonitorView` 1 处），目录归属划错；共享可视化组件与 `monitorFormat` 应下沉到中立目录 | 阶段 1（目录） |

<details>
<summary>A 的 11 个视图（点开）</summary>

`DingTalkCallbackView`、`DingTalkEmailCompletionView`、`EmailVerifyView`、`ForgotPasswordView`、`LinuxDoCallbackView`、`LoginView`、`OidcCallbackView`、`RegisterView`、`ResetPasswordView`、`WechatCallbackView`、`WechatPaymentCallbackView`（均在 `src/views/auth/`，经 `import { AuthLayout } from '@/components/layout'` 引用）
</details>

### 3.2 管理端 → 用户端（8 条 / 5 个关系）

| # | 引用方 | 被引用 | 条数 | 原因 | 修复阶段 |
| ---: | --- | --- | ---: | --- | --- |
| E | `src/components/layout/AuthLayout.vue:38` | `src/components/shell/UserShell.vue` | 1 | 与 A 同源：`AuthLayout` 本体就是用户端外壳，放在 `layout/` 导致它反过来引用 `shell/` | 阶段 1（目录，整文件迁到 `components/shell/`） |
| F | `src/components/admin/monitor/MonitorFormDialog.vue:261` | `src/components/user/monitor/ProviderIcon.vue` | 1 | `ProviderIcon` 是无样式语义的图标映射，本应放 `components/icons`（或 `common`），误放在 `user/monitor/` | 阶段 1（目录） |
| G | `src/components/admin/user/UserEditModal.vue:94` | `src/components/user/UserAttributeForm.vue` | 1 | 「用户属性表单」被管理端编辑用户弹窗复用，实际是两端共用表单，需拆分或下沉 | 阶段 3（组件拆分） |
| H | `src/views/admin/UsersView.vue`（819-823） | `src/components/user/{UserAttributesConfigModal,UserConcurrencyCell,PlatformUsageBreakdown,PlatformCostCell,UserPlatformQuotaCell}.vue` | 5 | 管理端用户列表直接复用用户端单元格与配置弹窗，需按两端各自的表格体系各拆一份 | 阶段 3（组件拆分） |

> 汇总：**阶段 1（目录）修掉 19 条**（A 11 + D 6 + E 1 + F 1），**阶段 3（组件拆分）修掉 8 条**（B 1 + C 1 + G 1 + H 5）。

## 4. 未计入的近似耦合（脚本口径外，但值得记录）

这些不是 user↔admin 交叉 import，脚本不会报，但它们同样削弱隔离，重构时要一起处理：

| 项 | 说明 |
| --- | --- |
| `src/App.vue` | 唯一同时引用两侧的**中立**文件：`shell/ConsoleShell.vue`（用户端外壳）+ `admin/AdminComplianceDialog.vue`（管理端弹窗）。它本就是两端共用的根组件，属于预期；阶段 0 已加 `requiresAdmin` 排除 |
| `src/components/account/**`、`src/components/payment/**` | 目录上算「中立」，实际是管理端账户管理 UI，被 `views/admin/` 大量引用。它们不引用两侧目录，所以脚本不报；阶段 1 定目录时应归到 `components/admin/` |
| `src/components/auth/AuthAside.vue` | 中立文件引用 `@/components/shell/art/MockApp.vue`（用户端）。不影响判定（中立→用户端），但说明 `components/auth/` 的归属也偏用户端 |
| `src/components/common/**` 的 19 个共用组件 | 脚本只查 import 方向，查不出「一个组件里同时有两套样式」。这类耦合要靠阶段 3 拆分解决，用 `BaseDialog` 的 `.st-root` 运行时探测做反例 |
| `src/features/prompt-audit/**` | 规则上划给管理端，但当前无任何用户端引用，属「名义越界风险」而非现存越界 |

## 5. ESLint 规则的分阶段启用建议

现状：`.eslintrc.cjs` **没有 `overrides` 段**，只有全局 `rules`。直接按方案第 5.1 节写 `error`，`pnpm lint:check` 会**立即失败 27 条**，且会挡住正在进行的阶段 1/3 重构。建议按下面四步走：

### 第 1 步（当前，已完成）：先靠脚本守

- 只保留 `scripts/check-boundaries.mjs`，**不改** `.eslintrc.cjs`、**不改** `package.json`。
- 默认模式只拦「新增越界」，历史遗留走白名单；`--strict` 作为进度看板。
- 触发时机：见 AGENTS.md「用户端 / 管理端边界规则」——改完 import、每个阶段收尾、提 PR 前各跑一次。

### 第 2 步：ESLint 先 `warn`，只覆盖「已经干净」的目录

等阶段 1 完成后，先给**当前零越界**的目录加规则，`warn` 级别，不阻断 CI：

```js
// .eslintrc.cjs —— 只新增 overrides，不动原有 rules
overrides: [
  {
    files: ['src/components/user/**', 'src/components/shell/**'],
    rules: {
      'no-restricted-imports': ['warn', {
        patterns: [{ group: ['@/components/admin/**', '@/components/layout/**', '@/components/ui/admin/**'],
                    message: '用户端不得引用管理端代码（见 docs/BOUNDARIES-BASELINE.md）' }],
      }],
    },
  },
  {
    files: ['src/components/admin/**', 'src/components/layout/**'],
    rules: {
      'no-restricted-imports': ['warn', {
        patterns: [{ group: ['@/components/user/**', '@/components/shell/**', '@/components/ui/user/**'],
                    message: '管理端不得引用用户端代码（见 docs/BOUNDARIES-BASELINE.md）' }],
      }],
    },
  },
]
```

> 注意：`src/views/auth/**`、`src/views/user/**`、`src/views/admin/**` **这一阶段先别加**——A/C/D/H 四条基线还在，加了必然报警。`views` 留到第 3 步。

### 第 3 步：`views` 也纳入，仍为 `warn`

阶段 3 拆完 B/C/G/H 后，把 `src/views/user/**`、`src/views/auth/**`、`src/views/admin/**` 加进同样的 `files` 列表，保持 `warn`。此时 `pnpm lint:check` 应输出 **0 条边界 warn**。

### 第 4 步：升 `error`，并把脚本降级为补充

- 白名单清空、`--strict` 也 0 条之后，把两处 `'warn'` 改成 `'error'`，`pnpm lint:check` 成为硬闸门。
- 脚本保留，职责变成「ESLint 覆盖不到的部分」：`export … from` 再导出、动态 `import()`、barrel `index.ts` 间接引用、`--json` 出的基线统计。
- 之后再往 `.eslintrc.cjs` 加 `no-restricted-imports` 的 `styles/user/**`、`styles/admin/**` 同理，也是先 warn。

### 判断标准

| 阶段 | 判定「可以进入下一步」的条件 |
| --- | --- |
| 脚本 → ESLint warn | 阶段 1 完成，且脚本默认模式连续为 0 |
| warn 扩到 views | 阶段 3 完成，`--strict` 为 0 |
| warn → error | 白名单为空数组，且 CI 上 ESLint 输出 0 条边界 warn |

## 6. 脚本用法速查

```bash
node scripts/check-boundaries.mjs            # 默认：只把「新增越界」算失败，退出码 0/1
node scripts/check-boundaries.mjs --strict   # 严格：白名单历史遗留也算失败（看进度用）
node scripts/check-boundaries.mjs --json     # 机器可读（CI 解析 / 重新生成本文件）
node scripts/check-boundaries.mjs --help     # 用法
```

- 退出码：`0` 无（计入模式的）越界；`1` 有越界；`2` 脚本自身错误。
- 不依赖任何 npm 包，只用 `node:fs` / `node:path` / `node:url`，Node >= 20，ESM。
- `.eslintignore` 第 13 行已忽略 `scripts/`，所以本脚本**不会被 `pnpm lint:check` 扫描**，加它不会拖慢或改变 lint 闸门；
  也因此它自身不参与 lint，改脚本时请手工保证风格一致。
- 白名单在脚本内 `WHITELIST` 数组，每条必须写 `from` / `to` / `stage` / `reason`，支持 `*`、`**` glob。
- **白名单只减不增**：修掉一条就删一条；脚本会打印「白名单过期」提示，指向已经不再命中的条目。
- 本文件的数字请用 `--json` 重新生成，不要手改。

## 7. 刷新本文件的方法

```bash
node scripts/check-boundaries.mjs --strict --json > /tmp/boundaries.json
# 按 JSON 的 summary 与 violations 更新第 2、3 节
```

> 说明：本次采集时工作区里阶段 0/1/2/4 的改动尚未提交（`App.vue`、`common/` 死代码删除、`shell/` 等），
> 因此「扫描文件数」会随其他阶段推进而变化；**越界条数（27）**才是需要盯住的指标。
