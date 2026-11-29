# AGENTS.md

给 AI 助手（以及人类协作者）的仓库约定。**动手前先读完第 1 节。**

## 1. 硬性边界：只改用户界面，不动 API

本项目是 `sub2api` 的后端契约之上的一层**纯前端**。所有任务默认只做界面（UI/UX）改动。

### 管理端界面冻结：只做普通用户的页面

- 所有 UI 改动默认只针对**普通用户能看到的界面**（用户控制台、官网/公开页、登录注册、支付页等）。
- 超级管理员（admin）专属的页面与组件（`src/views/admin/**`、`AppLayout` / `AppSidebar` / `AppHeader` 管理外壳、管理端专属弹窗与卡片）**一律不改**。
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

## 2. 用户端 / 管理端边界规则

两端必须靠**目录**隔离，不靠运行时探测。完整方案见 `docs/USER-ADMIN-ISOLATION-PLAN.md`，
当前越界基线见 `docs/BOUNDARIES-BASELINE.md`。

### 两侧目录

| 侧 | 目录 |
| --- | --- |
| **用户端** | `src/views/user/**`、`src/views/auth/**`、`src/views/public/**`、`src/views/{HomeView,ModelPlazaView,KeyUsageView,NotFoundView,LegalDocumentView,CustomPageView}.vue`、`src/components/user/**`、`src/components/shell/**`、`src/components/ui/user/**` |
| **管理端** | `src/views/admin/**`、`src/components/admin/**`、`src/components/layout/**`、`src/features/prompt-audit/**`、`src/features/channel-monitor-v2/**`、`src/components/ui/admin/**` |
| **中立** | `src/components/common/**`、`src/api/**`、`src/types/**`、`src/stores/**`、`src/utils/**`、`src/composables/**`、`src/router/**` |

### 禁止交叉 import

- 用户端目录**不得** import 管理端目录（含 `components/layout/**` 的 `AppLayout` / `AppSidebar` / `AppHeader` / `TablePageLayout`）。
- 管理端目录**不得** import 用户端目录（含 `components/shell/**`、`components/user/**`）。
- `components/ui/user/**` 与 `components/ui/admin/**` 互不引用。
- 需要在两端复用某段**逻辑**时，把纯逻辑下沉到 `composables/ui/` 或 `utils/`，样式与外壳各留一份；
  **不要**用 `variant` prop 让一个组件同时服务两端（`BaseDialog`、`TablePageLayout` 已经证明会让归属无法判断）。
- 新增越界必须同步在 `scripts/check-boundaries.mjs` 的 `WHITELIST` 里登记 `from` / `to` / `stage` / `reason`；
  **白名单只减不增**，修掉一条删一条。

### `common/` 只放无样式语义组件

`src/components/common/**` 只允许「没有自己的外观主张、两端都能接受」的组件（`Toast`、`NavigationProgress`、`ModelIcon`、`PlatformIcon` 这类）。
判断标准：如果这个组件带有 `.st-*` / `.btn` / `.card` 之类的设计系统类、或者需要区分两端外观，
它就该拆成 `ui/user/` 与 `ui/admin/` 两份，而不是塞进 `common/`。

### 禁止运行时外壳探测

不要在共享组件里用 `document.querySelector('.st-root')`、`closest('.st-root')`、`body:has(.st-root)` 之类的
**运行时探测**来决定自己长什么样。外壳归属必须在**路由/目录层**确定：管理端路由自带 `AppLayout`，
用户端页面自带 `UserShell`。运行时探测会让「管理端弹窗被误判成用户端弹窗」这类问题无法静态排查。

### 什么时候跑边界检查

```bash
node scripts/check-boundaries.mjs            # 默认：只把「新增越界」算失败
node scripts/check-boundaries.mjs --strict   # 严格：白名单里的历史遗留也算失败（看进度）
```

- **改动了任何 import 路径**之后（尤其是搬组件、改目录）必跑一次；
- 每个阶段（0/1/2/3/4）收尾时跑一次 `--strict`，把条数变化记进 `docs/BOUNDARIES-BASELINE.md`；
- 提 PR 前跑默认模式，必须退出码 0；
- 脚本不依赖任何 npm 包（Node 内置模块，Node >= 20），不需要装依赖也不需要改 `package.json`。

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
| 新增页面 | `src/views/...` + `src/router/index.ts` + `src/i18n/locales/{zh,en}/` |
| 改侧边栏/导航 | `src/components/layout/AppSidebar.vue`、`src/router/meta.d.ts` |
| 改表格/表单 | 优先复用 `src/components/common/`；不要新造一套 |
| 改颜色/间距/圆角 | `tailwind.config.js` + `src/style.css` 的 CSS 变量（暗色主题靠变量切换，禁止写死 hex） |
| 改文案 | `zh` 与 `en` 同步改，key 必须一一对应（本项目不写单测，人工核对） |
| 渠道监控大屏 | `src/features/channel-monitor-v2/` |
| 提示词审计 | `src/features/prompt-audit/` |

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
