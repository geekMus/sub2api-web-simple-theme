# AGENTS.md

给 AI 助手与人类协作者的仓库约定。**动手前读完本文，再读 [agents/README.md](./agents/README.md)。**

## 1. 边界：只改用户端界面

本项目是 `sub2api` 后端契约之上的纯前端，默认只做**普通用户能看到**的改动。

**只读**

| 路径 | 原因 |
| --- | --- |
| `src/api/**` | axios 实例、拦截器、token 刷新、错误分类 = 后端契约 |
| `src/types/**` | 后端契约的类型映射；**后端已提供**的新字段须先登记 `docs/UI-REQUESTS.md` 并在 `docs/KERNEL-PATCHES.md` 登记，才能补类型 |
| `src/upstream/**` | `scripts/sync-upstream.ts` 生成，手改会被覆盖 |
| `src/upstream/views/admin/**`、`AppLayout`/`AppSidebar`/`AppHeader` | 管理端冻结，须与上游逐像素一致 |

`src/api/**` 任何情况下不许动；`src/types/**` 只允许补后端已提供、且按上表登记过的字段。
需要后端没给的字段时，在 [docs/UI-REQUESTS.md](./docs/UI-REQUESTS.md) 登记，不要自己拼请求或猜字段。

**可改**：`src/theme/**`、`src/upstream-ext/**`、`src/router/**`（路由与 meta）、`src/stores/**`（视图状态）、
`src/i18n/**`（只增 key）、`src/style.css`、`tailwind.config.js`、`docs/**`、`agents/**`。

**其他不要动**：`package.json` 依赖版本（新增 UI 依赖先说明理由）、`vite.config.ts` 的
`server.proxy`/`build.outDir`/`injectPublicSettings`、构建产物、`../sub2api/`（只读后端）。

改动是否有必要、要不要回滚，按 [agents/review.md](./agents/review.md) 判断：**不为改而改**，
不改变原版业务逻辑、不裁剪 `src/upstream/**`、不扩大未验证范围；文档重构不得改变该规范的总体意思。

## 2. 四区边界

一句话：**theme 不碰 upstream，upstream 不碰 theme，kernel 两边都不碰，组装层可引用所有区。**
分区表与守卫脚本见 [agents/structure.md](./agents/structure.md)，改 import 路径前必读。

## 3. 写完代码必须跑

```bash
bun run lint:check     # eslint
bun run typecheck      # vue-tsc --noEmit
```

按改动追加：改 import → `bun scripts/check-boundaries.ts`；动内核 → `bun scripts/check-kernel-drift.ts`；
改用户端样式或高度 → `bun scripts/check-theme-surface.ts`；改滚动条 → `bun scripts/check-scrollbars.ts`；
改文案 / 语言包 → `bun run check:i18n`；改依赖 → `bun run check:deps`（空置依赖报错）。

改 `.github/workflows/**` 时，按 [docs/CI-ACTIONS.md](./docs/CI-ACTIONS.md) 核对 action 版本：
只用已迁移 Node 24 的版本，**CI 日志里不允许出现弃用警告**。

本项目**不写单元测试**，不要引入测试框架。

## 4. 界面改动的验收

**能用脚本验证的，就不要看图。** 布局、溢出、列数、可见性、尺寸这类问题一律先用
`bun scripts/dev/assert-layout.ts` 等非视觉手段断言；断言通过即可认为改对了。

确实只有肉眼/视觉判断才能确认的（配色、字重、留白观感），该看就看，**不设上限**。
遇到反复修不好的顽固视觉问题，允许用截图辅助定位和迭代，同样**不设限制**。
但**不需要为了给用户看专门去截图**：验证时顺手截的图可以一并给出，没有就不必补。

无头浏览器检查时，**不要**抢窗口焦点或置顶。方法见 [agents/verify.md](./agents/verify.md)。

## 5. 任务落点

查 [agents/tasks.md](./agents/tasks.md)。落点不在表里或落在只读目录时，先说明原因再动手。

## 6. 分支与提交

| 分支 | 用途 |
| --- | --- |
| `main` | 稳定分支，只接受来自 `dev` 的 PR |
| `dev` | 日常开发主线，功能与修复都合这里 |
| `feat/xxx`、`fix/xxx`、`docs/xxx` | 从 `dev` 切出，PR 目标 `dev` |

**日常开发在 `dev`**，不要直接提交 `main`。

**每次开发完成后必须提交**（本地 `git commit`），不要留一堆未提交改动在工作区。

**推送时机**：同一次会话里做完的任务，提交完就推送；换了会话（接手别人或之前会话
留下的提交）则先不推，等用户确认。判断依据是「这批提交是不是本次会话做的」，
不是「用户有没有说 push」。

提交规范：

- 一个提交只做一件事，按文件范围分组。
- 提交信息 `type(scope): 中文描述`，例如 `feat(console): 控制台外壳改为侧栏`。
- 改行为要同步改文档，放同一个提交。
- 不提交构建产物、`.tmp-shots/` 截图、临时脚本。
- 提交前跑完第 3 节的闸门，红了不要提交。

CI（`.github/workflows/quality-checks.yml`）在 push 到 `dev` 与 PR 时跑全部闸门，**PR 必须全绿**。
纯文档 / 许可证改动（`**.md`、`docs/**`、`agents/**`）的 push 会按 `paths-ignore` 跳过闸门；
PR 不跳过，文档一致性由 PR 把关。

## 7. 构建

```bash
bun run build    # 产物 dist/
```

版本号规则、发版流程与产物说明见 [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md#7-构建与发版)；
生产部署见 [docs/DEPLOY.md](./docs/DEPLOY.md)。
