# 变更日志

本文件记录本项目的所有重要变更，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)。

版本号规则是「**上游版本 + 发布日期**」，例如 `0.2.28-2026.12.08` 表示：
基于上游 sub2api `v0.2.28`，于 2026-12-08 发布。同一天再发一次顺延为 `0.2.28-2026.12.08.1`。

## [未发布]

### 新增

- 演示站首页页脚增加 GitHub 仓库入口（GitHub 图标 + `owner/repo` + 「源码仓库」），
  地址取自归属常量 `ATTRIBUTION.repository`；**只在演示构建出现**（`VITE_DEMO=1`），
  开发环境与生产发布构建都不含该入口，产物里也没有对应组件、样式与图标。

### 变更

- 演示站去掉底部常驻提示条：说明统一交给「演示站说明」公告，该公告写明演示账号与
  [源码仓库](https://github.com/geekMus/sub2api-web-simple-theme)地址。
- README 改为中文入口：`README.md` 为中文，英文移到 `README_EN.md`。
- README 开头改为居中版式（标题 + 一句定位标语 + 徽章 + 语言切换），
  「管理端保持上游原版」从开头叙述挪到「特性」列表，作为一条能力说明。
- 演示站登录页默认填好演示账号（`demo@local.com` / `demo123`），访客只需点「登录」。

### 修复

- 演示站「演示站说明」公告每次刷新都重新弹出：已读状态改存 `localStorage`
  （键 `sub2api-demo:read-announcements`），每个浏览器只弹一次。

## [0.2.28-2026.12.08]

首个公开版本，基于上游 sub2api `v0.2.28`（commit `aa5d53fe`）。

### 新增

- 用户端 Simple Theme：首页、登录/注册、仪表盘、API 密钥、使用记录、兑换、邀请返利、
  模型广场、可用渠道、渠道状态、个人资料、充值中心、订单、批量生图、MCP、自定义页面。
- 亮/暗主题与三套强调色，移动端完整适配。
- 自包含开发栈：一条 `bun run dev` 拉起 PostgreSQL、Redis、后端与前端，并铺设演示数据。
- 发布流程：合入 `main` 自动构建并发布源码包、`dist` 包与 `version.json`。

### 变更

- 版本号从纯日期 CalVer 改为「上游版本 + 日期」，便于判断基于哪个上游。
- 使用记录与仪表盘的分布表改为表头独立、纵向滚动条只出现在数据区。
- **性能**：去掉首屏大面积 `filter: blur()` 与逐帧重绘动画，滚动不再掉帧。

### 修复

- 表格列宽与表头不对齐、文字被截断。
- 发布说明里产物表格文件名为空（shell 反引号被当作命令执行）。

[未发布]: https://github.com/geekMus/sub2api-web-simple-theme/compare/0.2.28-2026.12.08...dev
[0.2.28-2026.12.08]: https://github.com/geekMus/sub2api-web-simple-theme/releases/tag/v0.2.28-2026.12.08
