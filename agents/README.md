# agents —— AI 协同手册

根目录 [AGENTS.md](../AGENTS.md) 说规则，本目录说**怎么做**。

## 文件

| 文件 | 回答什么 |
| --- | --- |
| [structure.md](./structure.md) | 代码怎么分区、哪些不能改、上游怎么同步 |
| [tasks.md](./tasks.md) | 想做某件事改哪个文件 |
| [verify.md](./verify.md) | 改完怎么验证、截图怎么出 |
| [review.md](./review.md) | 一个改动该不该做、边界在哪、怎么回滚 |

## 工作流

1. **定位**：在 [tasks.md](./tasks.md) 找落点。为空或在只读目录 → 停下说明原因。
2. **确认边界**：[structure.md](./structure.md) 的四区表，跨区 import 先查再写。
3. **动手**：只改落点文件；需要新字段时登记 [../docs/UI-REQUESTS.md](../docs/UI-REQUESTS.md)。
4. **跑闸门**：`bun run lint:check`、`bun run typecheck`；按改动追加 `check-boundaries` / `check-kernel-drift`。
   改动前先过一遍 [review.md](./review.md)：纯美化、等价改写、未验证范围的改动不做。
5. **出证据**：视觉改动附真实截图（暗/亮 × 中/英），见 [verify.md](./verify.md)。
6. **同步文档**：行为变了改对应文档，与代码同提交。
7. **提交并推送**：闸门全绿后 `git commit`（一个提交只做一件事），本次会话的
   提交做完就 `git push`。**换了会话留下的旧提交不要急着推**，先问用户。

## 文档责任

| 文档 | 什么时候改 |
| --- | --- |
| [README.md](../README.md) | 中文入口（GitHub 默认展示）：项目定位、特性、文档索引（只做入口，不写细节） |
| [README_EN.md](../README_EN.md) | 英文入口；改 README 时两份同步 |
| [docs/README.md](../docs/README.md) | 全部文档索引；新增或改名文档必须同步这里 |
| [docs/DEVELOPMENT.md](../docs/DEVELOPMENT.md) | 开发命令、闸门、目录结构、构建与发版 |
| [docs/DEPLOY.md](../docs/DEPLOY.md) | 生产部署：构建、托管、反向代理、升级回滚 |
| [docs/DEVSTACK.md](../docs/DEVSTACK.md) | 开发栈端口、账号、环境变量、日志变化 |
| `AGENTS.md` | 硬性规则变化（改前确认是用户本意） |
| `agents/*.md` | 分区、落点、验证方式变化 |
| `docs/ARCHITECTURE.md` | 启动链路、数据流、构建形态变化 |
| `docs/DESIGN-SYSTEM.md` | 新增或修改 `.st-*` 令牌与组件类 |
| `docs/KERNEL-PATCHES.md` | 每改一次内核文件登记一行（脚本校验） |
| `docs/UI-REQUESTS.md` | AI 只追加需求，不改结论 |
| `docs/legal/*.md` | 跟随上游同步 |

## 写作约定

- 只写当前结论：不写方案对比、执行记录、阶段计划。
- 表格优先于长段落；命令用代码块，路径用反引号。
- 路径必须真实存在；改完核对相对链接。
- 中文正文、英文代码标识；同一概念全仓库同一个词。

## 易错点

| 现象 | 正确做法 |
| --- | --- |
| 改了 `src/upstream/**` 但下次同步消失 | 改到 `src/upstream-ext/**`，或改上游后重新同步 |
| 管理端样式被用户端污染 | 管理端必须走 `AppLayout`，不套 `ConsoleShell`/`UserShell` |
| 内核区 import 了 `@/upstream/**` | 把 UI 常量/样式移出内核，或改由页面注入 |
| `check-kernel-drift` 报未登记 | 在 `docs/KERNEL-PATCHES.md` 补一行 |
| 要重启开发服务 | 在启动终端按 `Ctrl+C`，退出后重跑原命令（`bun run dev` / `dev:web` / `dev:backend`）。独立前端也可用 `bun run dev:reset`，端口顺延时用 `--port` 指定实际端口 |
| 类型报错就想改 `src/types` | 在视图里派生兜底，或登记 UI 需求 |
