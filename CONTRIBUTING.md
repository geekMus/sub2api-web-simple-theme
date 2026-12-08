# 贡献指南

感谢你愿意为 sub2api-web-simple-theme 做贡献。
本文面向人类贡献者，只讲**怎么参与**；环境、命令、闸门、目录约定统一放在
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)，不在两处重复。

一句话原则：**这是纯前端主题，不改后端契约，不动管理端。**

---

## 先读这三份

| 文档 | 为什么读 |
| --- | --- |
| [AGENTS.md](AGENTS.md) | 哪些目录能改、哪些绝对不能改（硬规则） |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | 环境、命令、闸门、目录结构 |
| [agents/structure.md](agents/structure.md) | 五区边界，改 import 前必看 |

---

## 分支模型

| 分支 | 用途 |
| --- | --- |
| `main` | 稳定分支，只接受来自 `dev` 的 PR；合入后自动发版 |
| `dev` | 日常开发主线 |
| `feat/xxx`、`fix/xxx`、`docs/xxx` | 功能分支，从 `dev` 切出，PR 目标 `dev` |

不要直接向 `main` 提交。

---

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

---

## 提交前

跑完 [docs/DEVELOPMENT.md 第 3 节](docs/DEVELOPMENT.md#3-提交前必须过闸门) 里的闸门。
**红了不要提交。** CI 会在 PR 上重跑全部闸门，PR 必须全绿。

---

## 视觉改动的验收

本项目**不写单元测试**，视觉改动靠真实渲染验收：

- 暗 / 亮 × 中 / 英至少各看一眼；
- 桌面 1440 与手机 390 两个宽度都看；
- 截图用无头浏览器，**不要抢窗口焦点或置顶**；
- 具体方法见 [agents/verify.md](agents/verify.md)。

能用脚本断言的（布局、溢出、列数、尺寸、可见性）优先跑
`bun scripts/dev/assert-layout.ts`，不要靠看图。

---

## 工具链版本约束

TypeScript 目前固定在 **6.0.x**，暂时不能升到 7：

- `vue-tsc`（含最新 3.4.1）内部依赖 `typescript/lib/tsc`，TS 7 已移除该导出，
  升级会直接让 `bun run typecheck` 崩溃；
- `@typescript-eslint` 的 peer 范围是 `<6.1.0`。

等 Vue 官方工具链支持 TS 7 后再评估。升级前请先跑 `bun run typecheck`。

---

## 提交 PR

1. 从 `dev` 切分支；
2. 完成改动，跑完闸门；
3. 按模板填写 PR 描述，视觉改动附截图；
4. 等 CI 全绿，等待 review。
