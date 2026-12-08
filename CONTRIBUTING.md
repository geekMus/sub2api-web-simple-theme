# 贡献指南

感谢你愿意为 sub2api-web-simple-theme 做贡献。这份文档面向人类贡献者；
仓库里还有一份 [AGENTS.md](AGENTS.md)，那是对 AI 助手的硬约束，两者结论一致但侧重不同。

## 先读这三份

| 文档 | 为什么读
| --- | --- |
| [AGENTS.md](AGENTS.md) | 哪些目录能改、哪些绝对不能改
| [agents/structure.md](agents/structure.md) | 五区边界，改 import 前必看
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 整体结构与数据流

一句话原则：**这是纯前端主题，不改后端契约，不动管理端。**

## 环境准备

需要 **Bun 1.3+**；启动前端还需要 PATH 中有 **Node.js 22.18+**。

```bash
git clone git@github.com:geekMus/sub2api-web-simple-theme.git
cd sub2api-web-simple-theme
bun install
bun run dev
```

首次启动会自动准备本地开发栈（PostgreSQL、Redis、后端二进制）并创建三个开发账号，
详见 [docs/DEVSTACK.md](docs/DEVSTACK.md)。

## 分支模型

| 分支 | 用途 |
| --- | --- |
| `main` | 稳定分支，只接受来自 `dev` 的 PR；合入后自动发版 |
| `dev` | 日常开发主线 |
| `feat/xxx`、`fix/xxx`、`docs/xxx` | 功能分支，从 `dev` 切出，PR 目标 `dev` |

不要直接向 `main` 提交。

## 提交信息

格式：`type(scope): 中文描述`

```text
feat(console): 控制台外壳改为侧栏
fix(charts): 分布表表头与数据列对齐
docs: 补充部署说明
perf(home): 去掉首屏实时模糊
```

常用 type：`feat`、`fix`、`style`、`perf`、`refactor`、`docs`、`chore`。

一个提交只做一件事；改行为要同步改文档，放在同一个提交里。

## 提交前必须跑

```bash
bun run lint:check
bun run typecheck
```

按改动类型追加对应闸门：

| 命令 | 何时运行 |
| --- | --- |
| `bun run check:boundaries` | 改了 import 路径 |
| `bun run check:kernel` | 改了内核区文件 |
| `bun run check:surface` | 改了用户端样式或高度 |
| `bun run check:scrollbars` | 改了滚动条样式 |
| `bun run check:i18n` | 改了文案或语言包 |
| `bun run check:deps` | 增删依赖 |

红了不要提交。CI 会在 PR 上重跑全部闸门。

## 视觉改动的验收

本项目**不写单元测试**，视觉改动靠真实渲染截图验收：

- 暗 / 亮 × 中 / 英至少各看一眼；
- 桌面 1440 与手机 390 两个宽度都看；
- 截图用无头浏览器，**不要抢窗口焦点或置顶**；
- 具体方法见 [agents/verify.md](agents/verify.md)。

## 工具链版本约束

TypeScript 目前固定在 **6.0.x**，暂时不能升到 7：

- `vue-tsc`（含最新 3.4.1）内部依赖 `typescript/lib/tsc`，TS 7 已移除该导出，
  升级会直接让 `bun run typecheck` 崩溃；
- `@typescript-eslint` 的 peer 范围是 `<6.1.0`。

等 Vue 官方工具链支持 TS 7 后再评估。升级前请先跑 `bun run typecheck`。

## 目录约定

| 区域 | 能否修改 |
| --- | --- |
| `src/theme/**`、`src/upstream-ext/**` | 可改，这是本项目的主体 |
| `src/router/**`、`src/stores/**`、`src/i18n/**`、`src/style.css` | 可改 |
| `src/api/**`、`src/types/**` | **不可改**（后端契约） |
| `src/upstream/**` | **不可改**（脚本生成） |
| 管理端页面 | **保持上游原样** |

需要后端尚未提供的字段时，先在 [docs/UI-REQUESTS.md](docs/UI-REQUESTS.md) 登记，不要自己猜类型。

## 提交 PR

1. 从 `dev` 切分支；
2. 完成改动并跑完闸门；
3. 按模板填写 PR 描述，附截图（视觉改动）；
4. 等 CI 全绿，等待 review。
