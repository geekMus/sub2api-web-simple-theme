# AGENTS.md

给 AI 助手（以及人类协作者）的仓库约定。**动手前读完本文，再读 [agents/README.md](./agents/README.md)。**

## 1. 硬性边界：只改用户端界面

本项目是 `sub2api` 后端契约之上的一层纯前端。默认只做**普通用户能看到**的界面改动。

### 不能改（只读）

| 路径 | 原因 |
| --- | --- |
| `src/api/**` | 请求层：axios 实例、拦截器、token 刷新、错误分类 + 各资源接口 = 后端契约 |
| `src/types/**` | 后端契约的 TypeScript 映射 |
| `src/upstream/**` | 由 `scripts/sync-upstream.mjs` 生成，手改会被下次同步覆盖 |
| `src/upstream/views/admin/**`、`AppLayout`/`AppSidebar`/`AppHeader` 等管理外壳 | 管理端界面冻结，必须与上游逐像素一致 |

即使只是"为了让类型编译通过"也不许动前两项。界面确实需要后端没给的字段时，
在 [docs/UI-REQUESTS.md](./docs/UI-REQUESTS.md) 登记一条，交给人去和后端对齐；不要自己拼请求、不要猜字段。

### 可以改

`src/theme/**`（用户端视图、组件、样式）、`src/upstream-ext/**`（上游页面的少量扩展）、
`src/router/**`（只限路由与 meta）、`src/stores/**`（只限视图状态）、`src/i18n/**`（只增 key）、
`src/style.css`、`tailwind.config.js`、`docs/**`、`agents/**`。

### 其他不要动

- `package.json` 的依赖版本；新增 UI 依赖必须先说明理由并得到确认。
- `vite.config.ts` 的 `server.proxy` / `build.outDir` / `injectPublicSettings` 行为。
- `dist/`、`*.tsbuildinfo`、`vite.config.js`：构建产物，已忽略。
- 后端仓库 `../sub2api/`：原版 sub2api，只作为本地联调的后端，不改任何后端代码。

## 2. 四区边界规则

`src/` 按目录分成上游区 / 主题区 / 扩展区 / 内核区，外加只做装配的组装区；区与区之间只允许规定方向的 import。
分区表、禁止的 import 方向、守卫脚本用法见 **[agents/structure.md](./agents/structure.md)**，改任何 import 路径前必读。

一句话版：**theme 不碰 upstream，upstream 不碰 theme，kernel 两边都不碰，组装层（router / App / main）可以引用所有区。**

## 3. 写完代码必须跑

```bash
pnpm lint:check     # eslint
pnpm typecheck      # vue-tsc --noEmit
```

改了 import 路径再加跑 `node scripts/check-boundaries.mjs`；动了内核区再加跑 `node scripts/check-kernel-drift.mjs`；
改了用户端样式或高度口径再加跑 `node scripts/check-theme-surface.mjs`（防「页面底部漏底色」回归）。
这些检查在 CI 里会再跑一遍（见第 6 节「CI 质量门禁」），本地先跑过能省一轮等待。
本项目**不写单元测试**：不要新增、维护或运行单测，也不要引入任何测试框架或测试脚本。

## 4. 视觉改动的验收

必须给出**真实渲染的截图**，不接受口头描述；暗色（默认）与亮色、中文与英文至少各看一眼。
截图用无头浏览器，**不要**抢窗口焦点、不要把窗口置顶。方法见 [agents/verify.md](./agents/verify.md)。

## 5. 任务落点

想做的事该改哪个文件，查 [agents/tasks.md](./agents/tasks.md)。落点不在表里、或落在"不能改"的目录时，
先说明原因再动手，不要绕。

## 6. 分支模型与提交规范

### 分支

| 分支 | 用途 | 规则 |
| --- | --- | --- |
| `main` | 稳定分支（可发布） | **只接受来自 `dev` 的 PR**；合并后由工作流自动把 main 同步回 dev |
| `dev` | 日常开发主线 | 功能、修复、重构都合到这里 |
| `feat/xxx`、`fix/xxx`、`docs/xxx` | 单个功能/修复分支 | 从 `dev` 切出，PR 目标 `dev` |

**日常开发在 `dev` 分支。** 不要直接往 `main` 提交（发布除外）。

### 提交

- 一个提交只做一件事，按文件范围分组；提交前跑第 3 节的闸门。
- 提交信息 `type(scope): 中文描述`，例如 `feat(console): 控制台外壳改为侧栏 + 毛玻璃顶栏`。
- 改了行为要同步改文档（`agents/**`、`docs/**`），文档变更跟着同一个提交走。
- 不要提交构建产物、`.tmp-shots/` 截图、临时脚本。

### CI 质量门禁

`.github/workflows/quality-checks.yml` 在 **push 到 `dev`**（纯文档 / 许可证改动跳过）和 **PR 到 `dev` / `main`** 时自动运行，
内容与第 3 节一致（ESLint、类型检查、四区边界、内核漂移、主题口径、生产构建），最后有一道
「质量门槛」job 汇总。**PR 必须全绿才能合并。**

## 7. 构建与部署

```bash
pnpm build    # 产物 dist/
```

详见 [README.md](./README.md)。
