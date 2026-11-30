# agents —— AI 协同配置

这个目录是给 AI 助手看的"工作手册"。仓库里的 AI 文档只有一处入口：根目录 [AGENTS.md](../AGENTS.md) 说规则，
本目录说**怎么做**。改了仓库结构或流程，先改这里，再改 AGENTS.md 的入口链接。

## 文件清单

| 文件 | 回答什么问题 |
| --- | --- |
| [structure.md](./structure.md) | 代码怎么分区、哪些目录不能改、上游代码怎么同步 |
| [tasks.md](./tasks.md) | 想做某件事，应该改哪个文件 |
| [verify.md](./verify.md) | 改完怎么验证、截图怎么出 |

## 分支

- **日常开发在 `dev`**；`main` 是稳定分支，只接受来自 `dev` 的 PR（发布用）。
- 单功能分支从 `dev` 切出（`feat/xxx`、`fix/xxx`、`docs/xxx`），PR 目标 `dev`。
- 合并到 `main` 后，`sync-main-to-dev` 工作流会自动把 main 同步回 dev。
- push 到 `dev`（纯文档/许可证改动跳过）以及 PR 到 `dev`/`main` 都会触发 `.github/workflows/quality-checks.yml`，
  **门禁全绿才能合并**。

## 工作流

1. **先定位**：在 [tasks.md](./tasks.md) 找到落点。落点为空或在"不能改"目录里 → 停下来说明原因，不要绕。
2. **再确认边界**：[structure.md](./structure.md) 的四区表。跨区 import 一律先查再写。
3. **动手**：只改落点文件；需要新数据时登记 [../docs/UI-REQUESTS.md](../docs/UI-REQUESTS.md)，不碰 `src/api`、`src/types`。
4. **跑闸门**：`pnpm lint:check`、`pnpm typecheck`；改了 import 加跑 `node scripts/check-boundaries.mjs`；
   动了内核区加跑 `node scripts/check-kernel-drift.mjs`。
5. **出证据**：视觉改动按 [verify.md](./verify.md) 附真实截图（暗/亮 × 中/英）。
6. **同步文档**：行为变了就改对应文档，和代码放进同一个提交。

## 文档责任

| 文档 | 谁维护 | 什么时候改 |
| --- | --- | --- |
| `README.md` | AI | 项目定位、命令、目录结构、文档索引变化时 |
| `AGENTS.md` | AI | 硬性规则变化时（改前确认是用户的本意） |
| `agents/*.md` | AI | 分区、落点、验证方式变化时 |
| `docs/ARCHITECTURE.md` | AI | 启动链路、数据流、构建形态变化时 |
| `docs/DESIGN-SYSTEM.md` | AI | 新增/修改 `.st-*` 令牌或组件类时 |
| `docs/KERNEL-PATCHES.md` | AI | 每改一次内核区文件就登记一行（脚本会校验） |
| `docs/UI-REQUESTS.md` | 人 | AI 只追加需求，不改结论 |
| `docs/legal/*.md` | 上游 | 跟随上游同步，不单独改 |

## 写作约定

- **只写当前结论**：不写方案对比、执行记录、评审报告、阶段计划、历史快照。过程材料不进仓库。
- 表格优先于长段落；命令用代码块，路径用反引号。
- 路径必须真实存在；改完文档核对一遍相对链接。
- 中文正文、英文代码标识；同一概念全仓库用同一个词（例如统一叫"内核区"，不写"核心层"）。

## 已知易错点

| 现象 | 原因 | 正确做法 |
| --- | --- | --- |
| 改了 `src/upstream/**` 但下次同步消失 | 该目录由脚本生成 | 改到 `src/upstream-ext/**`，或改上游后重新同步 |
| 管理端样式被用户端污染 | 管理端被套进 `.st-root` 外壳 | 管理端必须走 `AppLayout`，不套 `ConsoleShell`/`UserShell` |
| 内核区 import 了 `@/upstream/**` | 内核必须中立 | 把 UI 常量/样式移出内核，或改由页面注入 |
| `check-kernel-drift` 报"未登记" | 改了内核文件没登记 | 在 `docs/KERNEL-PATCHES.md` 表格补一行（文件/改动摘要/原因） |
| 改完页面不刷新 | 只杀了 vite，pnpm 父进程仍占着 3000 端口 | `bash scripts/dev/dev-reset.sh` 按端口整棵杀进程再起 |
| 类型检查报错就想去改 `src/types` | 那是后端契约 | 在视图里做派生/兜底，或登记 UI 需求 |
