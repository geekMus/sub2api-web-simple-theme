<div align="center">

# sub2api-web-simple-theme

**在 [sub2api](https://github.com/Wei-Shaw/sub2api) 后端契约之上的一层更有设计感的简约风纯前端主题。**

[![Live Demo](https://img.shields.io/badge/live%20demo-online-2ea44f?style=flat-square)](https://geekmus.github.io/sub2api-web-simple-theme/)
[![License](https://img.shields.io/badge/license-LGPL--3.0--or--later-blue?style=flat-square)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/geekMus/sub2api-web-simple-theme?style=flat-square&label=release)](https://github.com/geekMus/sub2api-web-simple-theme/releases)
[![Upstream](https://img.shields.io/badge/upstream-sub2api%20v0.2.28-6b7280?style=flat-square)](https://github.com/Wei-Shaw/sub2api)
[![Vue](https://img.shields.io/badge/Vue-3-42b883?style=flat-square&logo=vue.js)](https://vuejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?style=flat-square&logo=typescript)](https://www.typescriptlang.org)

技术栈：Vue 3 + TypeScript + Vite 7 + Pinia + Tailwind CSS + Reka UI + Bun 1.3

**中文** | [English](README_EN.md)

</div>

---

## 特性

- **管理端零改动**：普通用户看到的是本项目实现的 Simple Theme；管理端逐像素保持上游原版，不做任何裁剪。
- **纯前端**：不碰后端业务逻辑，不做代理、不写数据库，只消费 `/api/v1`。
- **可独立部署**：构建产物是静态文件，任何静态服务器 + 反向代理即可上线。
- **上游可追溯**：版本号形如 `0.2.28-2026.12.08`，一眼看出基于哪个 sub2api 上游。
- **账户与密钥**：单密钥调用网关已接入的全部模型；密钥支持卡片 / 表格视图、分组、状态筛选、
  批量操作与快捷导入（Magpie / CC Switch）；可生成对外分享的用量查询链接。
- **用量与观测**：仪表盘（余额、今日 / 累计用量、模型分布、Token 趋势、最近调用、渠道状态）；
  使用记录（趋势、模型 / 分组 / 端点分布、明细筛选、CSV 导出、错误请求）；可用渠道与 V1/V2 渠道状态。
- **支付与增长**：充值中心、订阅、订单、兑换额度、邀请返利、模型广场定价展示。
- **其它**：批量生图、MCP 配置与 OAuth 授权、后台配置的自定义页面；
  亮 / 暗主题 + 三套强调色（默认蓝、柠檬绿、鸢尾紫）；移动端完整适配，用户端不使用毛玻璃与背景模糊。

---

## 界面预览

默认跟随系统主题（系统为亮色时呈现亮色界面），也可在顶栏手动切换亮/暗。

| 桌面 · 亮色（默认） | 桌面 · 暗色 |
| --- | --- |
| ![首页 · 亮色](docs/screenshots/home-light.png) | ![首页 · 暗色](docs/screenshots/home-dark.png) |

| 移动端 · 亮色 | 移动端 · 暗色 |
| --- | --- |
| ![首页 · 移动亮色](docs/screenshots/home-mobile-light.png) | ![首页 · 移动暗色](docs/screenshots/home-mobile-dark.png) |

| 仪表盘 | API 密钥 |
| --- | --- |
| ![仪表盘](docs/screenshots/dashboard.png) | ![API 密钥](docs/screenshots/keys.png) |

| 使用记录 | 登录 |
| --- | --- |
| ![使用记录](docs/screenshots/usage.png) | ![登录](docs/screenshots/login.png) |

> 截图中的联系方式、域名、密钥、账号均为虚拟值。

---

## 快速开始

需要 **Bun 1.3+**；前端还需要 PATH 中有 **Node.js 22.18+**（Vite 运行环境）。

```bash
bun install
bun run dev      # 终端 1：前端
bun run server   # 终端 2：后端栈
```

前端 http://localhost:3000 ，后端 http://127.0.0.1:8891 。
`server` 首次启动会自动下载开发栈组件（PostgreSQL、Redis、后端二进制）并创建开发账号：

| 角色 | 邮箱 | 密码 | 界面 |
| --- | --- | --- | --- |
| 超级管理员 | `admin@local.com` | `pw000000` | `/admin/**` |
| 普通用户 | `user@local.com` | `pw000000` | 用户端，余额 $100 |
| USD 演示用户 | `usd@local.com` | `pw000000` | 用户端，余额 $888，各页面有演示数据 |

> 这三个账号**只存在于本地开发栈**，由 `scripts/devstack/seed-users.ts` 创建。部署到生产必须换成真实账号体系。

只想看界面、不想起后端 —— 可以起本地演示站，也可以直接打开[在线演示](https://geekmus.github.io/sub2api-web-simple-theme/)：

```bash
bun run dev:demo     # 浏览器内存数据，刷新即重置
```

完整开发环境、命令与闸门见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)；
生产上线见 [docs/DEPLOY.md](docs/DEPLOY.md)。

---

## 浏览器支持

生产构建使用 Vite 7 默认的 `baseline-widely-available` 基线：

| 浏览器 | 最低版本 |
| --- | --- |
| Chrome / Edge | 107 |
| Firefox | 104 |
| Safari | 16 |

不支持 Internet Explorer。

---

## 文档

**使用与部署**

| 文档 | 内容 |
| --- | --- |
| [docs/DEPLOY.md](docs/DEPLOY.md) | 生产部署：构建、静态托管、反向代理、升级 |
| [docs/DEMO.md](docs/DEMO.md) | 在线演示站（GitHub Pages，浏览器内存数据） |
| [docs/CONTACT-INFO.md](docs/CONTACT-INFO.md) | 客服联系方式 `contact_info` 配置格式 |

**开发**

| 文档 | 内容 |
| --- | --- |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | 开发入口：环境、命令、闸门、目录、改哪里 |
| [AGENTS.md](AGENTS.md) | 硬规则：可改范围、分支与提交规范 |
| [agents/README.md](agents/README.md) | AI 协同手册与工作流 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 架构、五区分层、数据流、路由 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 人类贡献者指南 |

全部文档（含设计系统、依赖清单、性能基线、契约登记与协作规范）
统一索引在 [docs/README.md](docs/README.md)。

---

## 参与贡献

欢迎贡献，动手前请先读 [CONTRIBUTING.md](CONTRIBUTING.md)。

- 问题反馈与功能建议：使用 [issue 模板](.github/ISSUE_TEMPLATE)。
- 提交 PR：目标分支是 `dev`，并确保 CI 全部闸门通过。
- 安全漏洞：按 [SECURITY.md](SECURITY.md) 私下报告，不要开公开 issue。
- 无障碍障碍：测试范围与报告方式见 [ACCESSIBILITY.md](ACCESSIBILITY.md)。
- 参与本项目即表示同意遵守 [贡献者行为准则](CODE_OF_CONDUCT.md)。

---

## 免责声明

本项目是 sub2api 的**非官方前端主题**，只提供界面层实现，不包含后端服务。
与 [sub2api](https://github.com/Wei-Shaw/sub2api) 上游作者无隶属、无背书关系。

- **合规使用**：请在遵守所在国家或地区法律法规的前提下使用本项目，严禁任何违法用途。
- **风险自担**：本项目仅用于技术学习与研究。因使用本项目导致的账号封禁、服务中断、
  数据丢失或其他直接或间接损失，作者不承担任何责任。
- **无商业授权**：开发者从未授权任何个人或组织基于本项目进行任何形式的商业运营。
  以本项目名义或基于本项目开展的商业活动，与本项目及开发者无关；
  由此产生的一切纠纷、损失与法律责任，由实施方自行承担。
- **上游版权**：上游 UI 与内核版权归其作者所有，授权与归属以 [NOTICE](NOTICE) 为准。

---

## 版本与许可

- 版本号为「**上游版本 + 日期**」：`0.2.28-2026.12.08` 表示「基于上游 sub2api v0.2.28，2026-12-08 发布」；
  同一天再发一次顺延为 `0.2.28-2026.12.08.1`，开发构建为 `0.2.28-2026.12.08+dev`。
- 合入 `main` 后由 [.github/workflows/release.yml](.github/workflows/release.yml) 自动发版；
  提交标题带 `[no-release]` 时只构建不发版。发版细节见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#7-构建与发版)。
- 本项目使用 [LGPL-3.0-or-later](LICENSE)；上游版权见 [NOTICE](NOTICE)。
- 变更记录见 [CHANGELOG.md](CHANGELOG.md)；安全问题请按 [SECURITY.md](SECURITY.md) 私下报告，不要开公开 issue。

---

## Star 历史

<a href="https://star-history.com/#geekMus/sub2api-web-simple-theme&Date">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=geekMus/sub2api-web-simple-theme&type=Date&theme=dark" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=geekMus/sub2api-web-simple-theme&type=Date" />
   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=geekMus/sub2api-web-simple-theme&type=Date" />
 </picture>
</a>

---

<div align="center">

**如果这个项目对你有帮助，欢迎点个 Star ⭐**

</div>
