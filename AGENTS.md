# AGENTS.md

给 AI 助手（以及人类协作者）的仓库约定。**动手前先读完第 1 节。**

## 1. 硬性边界：只改用户界面，不动 API

本项目是 `sub2api` 的后端契约之上的一层**纯前端**。所有任务默认只做界面（UI/UX）改动。

### 管理端界面冻结：只做普通用户的页面

- 所有 UI 改动默认只针对**普通用户能看到的界面**（用户控制台、官网/公开页、登录注册、支付页等）。
- 超级管理员（admin）专属的页面与组件（`src/upstream/views/admin/**`、`AppLayout` / `AppSidebar` / `AppHeader` 管理外壳、管理端专属弹窗与卡片）**一律不改**——它们现在都在 `src/upstream/**`，是脚本从上游生成的，本来也改不了（见第 2 节）。
- 共享组件（如 `DataTable`、`BaseDialog`、公告组件）一旦被改动且会影响管理端，必须**逐条指出并恢复原状**。
- 本条规则由用户手动修订前永久生效；即使只是"顺手"改到管理端，也要先恢复再继续。

### 冻结（只读，不允许修改）

| 路径 | 说明 |
| --- | --- |
| `src/api/**` | 请求层：`client.ts`（axios 实例、拦截器、token 刷新、错误分类）+ 各资源接口 |
| `src/types/**` | 后端契约的 TypeScript 映射（`index.ts`、`payment.ts`、`openaiReferrals.ts`、`global.d.ts`） |

改这两个目录等于改接口契约，会连带影响后端与线上行为 —— **即使只是为了"让类型编译通过"也不行**。

### 允许修改

`src/views/**`、`src/components/**`、`src/features/**`、`src/styles/**`、`src/style.css`、
`src/i18n/**`（新增 key 可以，**不要改已有 key 的语义/结构**）、`src/router/**`（只限路由与 meta）、
`src/stores/**`（只限视图状态；不得改请求参数、接口路径、字段名）、`tailwind.config.js`。

### 需要新数据时

不要自己拼请求、不要猜字段。在 `docs/UI-REQUESTS.md` 追加一条需求，交给人去和后端对齐。
如果真的只是渲染需要，优先在视图里用已有数据做派生（`computed`），而不是碰 `src/api`。

### 其他不要动

- `package.json` 的依赖版本；新增 UI 依赖必须先说明理由并得到确认。
- `vite.config.ts` 的 `server.proxy` / `build.outDir` / `injectPublicSettings` 行为。
- `dist/` 与 `*.tsbuildinfo`、`vite.config.js`：构建产物，已忽略。
- 后端仓库 `../sub2api/`：只作为本地联调的后端，**不改任何后端代码**。

## 2. 四区边界规则

`src/` 按**目录**分成四个区（上游 UI 区、主题区、扩展区、内核区）和一个只做装配的**组装区（compose）**。
区与区之间只允许规定方向的 import，不靠运行时探测，也不要用 `variant` prop 让一个组件同时服务两个区。

### 分区与职责

| 区 | 目录范围 | 说明 |
| --- | --- | --- |
| **上游 UI 区（upstream）** | `src/upstream/**` | 从 `../sub2api/frontend/src` 生成：`views/admin/**`、`views/setup/**`、`components/**`、`features/**`、`assets/**`。**禁止手改**。 |
| **主题区（theme）** | `src/theme/**` | 我们自己的用户端主题：`views/user/**`、`views/auth/**`、`views/public/**`、`views/{HomeView,KeyUsageView,NotFoundView,ModelPlazaView}.vue`、`components/{shell,user,common,icons,keys,modelPlaza,auth,monitor,Guide,payment,charts}/**`、`styles/**`。 |
| **扩展区（upstream-ext）** | `src/upstream-ext/**` | 我们对上游区的少量扩展（目前只有 `AdminModelPlazaView.vue`），可以同时引用 upstream / theme / kernel。 |
| **组装区（compose）** | `src/router/**`、`src/App.vue`、`src/main.ts` | 只负责装配：路由表、应用根、入口。可以 import upstream / theme / kernel / upstream-ext，**不参与内核中立性判定**。 |
| **内核区（kernel）** | `src/{api,types,stores,i18n,utils,composables,constants}/**`，以及 `src/style.css` | 全站共用的数据与基础设施：axios、类型、Pinia、i18n、工具函数等。**必须保持中立**。 |

### 禁止的 import 方向

- **theme ↛ upstream**：主题区**不得** import `@/upstream/**`，也不得用相对路径进入 `src/upstream/`。
- **upstream ↛ theme**：上游区**不得** import `@/theme/**`，也不得用相对路径进入 `src/theme/`。
- **kernel ↛ upstream / theme**：内核区**不得** import `@/upstream/**` 或 `@/theme/**`，相对路径同理。
- **compose 是组装层**：`src/router/**`、`src/App.vue`、`src/main.ts` 可以引用 upstream / theme / kernel / upstream-ext，不受中立性限制。
- `src/upstream-ext/**` 可以引用 upstream / theme / kernel，不算违规；需要给上游页面做少量扩展时，放这里。

越界由 `scripts/check-boundaries.mjs` 静态检查：扫描 `.vue` / `.ts` 中的
`import … from`、`export … from`、`import '…'`、`import('…')`，支持 `@/` 别名与相对路径并解析到真实文件。
**有违规就是失败**，不存在"先登记白名单"的例外。

### `src/upstream/**` 是脚本生成，禁止手改

`src/upstream/**` 的每个文件都由 `scripts/sync-upstream.mjs` 从上游生成（文件头带 `@generated` 标记）。
**任何人不许手改这个目录**——下次同步会直接覆盖，改了也留不住。

要改上游行为（修 bug、加小功能、包一层布局），请放到 `src/upstream-ext/**`：
扩展区可以同时 import upstream 与 theme，是唯一允许"站在上游肩膀上改东西"的地方。

### 新增 / 修改上游代码

上游代码只通过同步脚本更新：

```bash
node scripts/sync-upstream.mjs --ref <sha>   # 指定上游 commit，重新生成 src/upstream/**
```

- 同步后先 review 文件级 diff，再跑 `pnpm typecheck` 与 `node scripts/check-boundaries.mjs`；
- 不要手工复制上游文件进 `src/upstream/**`，也不要在里面"临时改一行试试"。

### 内核补丁必须登记

内核区如确需改动（`src/api/**`、`src/types/**` 仍按第 1 节冻结），必须在 `docs/KERNEL-PATCHES.md` 登记：
文件路径、改了哪几行、为什么、对应提交。没有登记的补丁，同步内核时会被视为漂移。

### 什么时候跑边界检查

```bash
node scripts/check-boundaries.mjs            # 人类可读报告；有违规 exit 1
node scripts/check-boundaries.mjs --json     # 机器可读输出（CI / 生成报告用）
```

- **改动了任何 import 路径**之后（尤其是搬组件、改目录、加页面）必跑一次；
- 提 PR 前必须退出码 0；
- 需要把结果贴进 PR / 基线报告时用 `--json`；
- 脚本零依赖（Node 内置模块，Node >= 20），不需要装依赖，也不需要改 `package.json`。

## 3. 写完代码必须跑

```bash
pnpm lint:check     # eslint
pnpm typecheck      # vue-tsc --noEmit
```

本项目**不写单元测试**：不要新增、维护或运行单测；不要引入任何测试框架、测试文件或测试脚本；
每次写完代码后也不需要补单测或跑单测。视觉改动按第 4 节用真实截图验收。

## 4. 视觉改动的验收

- 必须给出**真实渲染的截图**，不接受口头描述。
- 截图方式：本地起后端（`sub2api/backend`）+ `pnpm dev`，或用 `pnpm preview` 连真实后端；
  无头浏览器截图（`msedge --headless=new --screenshot=...`）即可，**不要**抢窗口焦点、不要把窗口置顶。
- 亮/暗两套主题、中/英两种语言至少各看一眼（本项目 i18n 与暗色是默认形态）。

## 5. 任务坐标（常见改动落在哪）

| 想做的事 | 落点 |
| --- | --- |
| 新增**用户端**页面 | `src/theme/views/...` + `src/router/index.ts` + `src/i18n/locales/{zh,en}/` |
| 新增**管理端**页面 | `src/upstream-ext/...`（不要往 `src/upstream/` 里加）+ `src/router/index.ts` |
| 改用户端侧边栏/导航 | `src/theme/components/shell/**`、`src/router/meta.d.ts` |
| 改管理端侧边栏/导航 | 上游原样，**不要改**；确需扩展时放 `src/upstream-ext/**` |
| 改表格/表单 | 用户端复用 `src/theme/components/common/**`；管理端走 `src/upstream/components/**`（改上游=改同步源） |
| 改颜色/间距/圆角 | `tailwind.config.js` + `src/theme/styles/simple-theme.css`（暗色靠变量切换，禁止写死 hex） |
| 改文案 | `zh` 与 `en` 同步改，key 必须一一对应（本项目不写单测，人工核对） |
| 渠道监控大屏 | `src/upstream/features/channel-monitor-v2/`（禁止手改，改上游） |
| 提示词审计 | `src/upstream/features/prompt-audit/`（禁止手改，改上游） |
| 上游同步 | `node scripts/sync-upstream.mjs --ref <sha>` |

## 6. 提交规范：一个功能模块一个提交

**每完成一个可独立验收的功能模块，就立刻提交，不要攒着。** 这是硬性要求：

- 一个提交只做一件事（例如「侧栏重做」「主题过渡修复」「单测移除」各一个提交），不要把多个模块混在一起。
- 按文件范围分组提交；如果一个文件同时服务多个模块，放进其主要功能对应的提交里。
- 提交前先跑第 3 节的两条闸门（lint + typecheck），提交信息用 `type(scope): 中文描述`。
- 不要提交构建产物、`.tmp-shots/` 截图、临时脚本、编辑器缓存（`.gitignore` 已覆盖的也不要强行 `-f` 加进去）。
- 每个提交应保持可回滚、可单独 review；路由/组件/样式/文案属于同一模块时可以合在一个提交。

```bash
git add <该模块的文件...>
git commit -m "feat(console): 控制台外壳改为侧栏 + 毛玻璃顶栏"
```

## 7. 构建与部署（只需了解，不需要在 UI 任务里执行）

```bash
pnpm build    # 产物就是 dist/，交给静态服务器即可
```

详见 `README.md`。
