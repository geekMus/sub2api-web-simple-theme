# sub2api-web-simple-theme

[![License](https://img.shields.io/badge/license-LGPL--3.0--or--later-blue?style=flat-square)](./LICENSE)
[![Release](https://img.shields.io/github/v/release/geekMus/sub2api-web-simple-theme?style=flat-square&label=release)](https://github.com/geekMus/sub2api-web-simple-theme/releases)
[![Upstream](https://img.shields.io/badge/upstream-sub2api%20v0.2.28-6b7280?style=flat-square)](https://github.com/Wei-Shaw/sub2api)
[![Vue](https://img.shields.io/badge/Vue-3-42b883?style=flat-square&logo=vue.js)](https://vuejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6?style=flat-square&logo=typescript)](https://www.typescriptlang.org)

在 [sub2api](https://github.com/Wei-Shaw/sub2api) 后端契约之上的一层**纯前端用户界面主题**。
普通用户看到的是本项目实现的 Simple Theme；管理端保持上游原版，逐像素一致。

- **纯前端**：不碰后端业务逻辑，不做代理、不写数据库，只消费 `/api/v1`。
- **可独立部署**：构建产物是静态文件，任何静态服务器 + 反向代理即可上线。
- **上游可追溯**：版本号形如 `0.2.28-2026.12.08`，一眼看出基于哪个 sub2api 上游。

技术栈：Vue 3 + TypeScript + Vite 7 + Pinia + Tailwind CSS + Reka UI + Bun 1.3。

---

## 界面预览

默认跟随系统主题（系统为亮色时呈现亮色界面），也可在顶栏手动切换亮/暗。

**桌面（1920 × 1080）**

| 亮色（默认） | 暗色 |
| --- | --- |
| ![首页 · 亮色](docs/screenshots/home-light.png) | ![首页 · 暗色](docs/screenshots/home-dark.png) |

**移动端（390 × 844）**

| 亮色（默认） | 暗色 |
| --- | --- |
| ![首页 · 移动亮色](docs/screenshots/home-mobile-light.png) | ![首页 · 移动暗色](docs/screenshots/home-mobile-dark.png) |

**功能页（亮色）**

| 仪表盘 | API 密钥 |
| --- | --- |
| ![仪表盘](docs/screenshots/dashboard.png) | ![API 密钥](docs/screenshots/keys.png) |

| 使用记录 | 登录 |
| --- | --- |
| ![使用记录](docs/screenshots/usage.png) | ![登录](docs/screenshots/login.png) |

> 截图中的联系方式、域名、密钥、账号均为虚拟值。

---

## 特性

**账户与密钥**

- 单密钥调用网关已接入的全部模型，无需为每个服务单独订阅。
- 密钥支持卡片 / 表格两种视图、分组、状态筛选、批量操作与快捷导入（Magpie / CC Switch）。
- 密钥用量查询页，可对外分享指定密钥的用量。

**用量与观测**

- 仪表盘：余额、今日/累计用量、模型分布、Token 趋势、最近调用、渠道状态。
- 使用记录：趋势、模型 / 分组 / 端点分布、明细筛选、CSV 导出、错误请求。
- 渠道：可用渠道列表、V1/V2 渠道状态。

**支付与增长**

- 充值中心、订阅、订单、兑换额度、邀请返利；支持多种支付通道回跳。
- 模型广场展示接入的模型与定价。

**其他**

- 批量生图、MCP 配置与 OAuth 授权、后台配置的自定义页面。
- 亮/暗主题 + 三套强调色（默认蓝、柠檬绿、鸢尾紫），移动端完整适配。
- 用户端不使用毛玻璃与背景模糊，表面为不透明实色。

---

## 快速开始

需要 **Bun 1.3+**；启动前端还需要 PATH 中有 **Node.js 22.18+**。

```bash
bun install
bun run dev
```

前端默认 http://localhost:3000，后端 http://127.0.0.1:8891。首次启动会下载开发栈组件（PostgreSQL、Redis、后端二进制）并创建开发账号。

| 角色 | 邮箱 | 密码 | 界面 |
| --- | --- | --- | --- |
| 超级管理员 | `admin@local.com` | `pw000000` | `/admin/**` |
| 普通用户 | `user@local.com` | `pw000000` | 用户端，余额 $100 |
| USD 演示用户 | `usd@local.com` | `pw000000` | 用户端，余额 $888，各页面有演示数据 |

> 这三个账号**只存在于本地开发栈**，由 `scripts/devstack/seed-users.ts` 创建。部署到生产时必须换成真实账号体系。

要验证首次安装流程，在 `.env` 设置 `STACK_SETUP=1`，执行 `bun run devstack:reset && bun run dev`，再打开后端端口的 `/setup`。

详细的自包含开发栈说明见 [docs/DEVSTACK.md](docs/DEVSTACK.md)。

---

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `bun run dev` | 启动前端、后端、PostgreSQL、Redis |
| `bun run dev:web` | 只启动前端 |
| `bun run dev:backend` | 只启动数据库与后端 |
| `bun run build` | 类型检查 + 归属信息同步 + 构建到 `dist/` |
| `bun run preview` | 预览 `dist/` 并代理 API |
| `bun run devstack:status` / `stop` / `reset` / `clean` | 开发栈维护 |
| `bun run sync:upstream` | 同步上游源码（生成 `src/upstream/**`） |
| `bun run upstream:info` | 查看当前适配的上游版本与是否有更新 |
| `bun scripts/dev/assert-layout.ts` | 布局断言（溢出、列数、尺寸、可见性），输出一行 JSON |
| `bun scripts/dev/visual-diff.ts` | 视觉基线比对，只报告发生变化的页面组合 |
| `bun scripts/dev/shot.ts` | 无头浏览器截图，支持 `--clip` 裁剪与 `--max-width` 缩图 |
| `bun scripts/dev/montage.ts` | 多张截图拼成网格图 |

### 校验

提交前至少跑这两条：

```bash
bun run lint:check
bun run typecheck
```

按改动类型追加：

| 命令 | 何时运行 |
| --- | --- |
| `bun run check:boundaries` | 改了 import 路径或跨区引用 |
| `bun run check:kernel` | 改了内核区文件 |
| `bun run check:surface` | 改了用户端样式或高度 |
| `bun run check:scrollbars` | 改了滚动条相关样式 |
| `bun run check:i18n` | 改了文案或语言包 |
| `bun run check:deps` | 增删依赖 |
| `bun run a11y` | 想检查可访问性问题 |
| `bun run size:report` | 想看构建产物体积 |

---

## 项目结构

```text
src/
├── upstream/      上游原版 UI（脚本生成，禁止手改）
├── theme/         用户端界面（本项目的核心）
├── upstream-ext/  上游页面扩展
├── api/ types/ stores/ i18n/ utils/ composables/ constants/   内核层（后端契约与共享基础设施）
├── router/        路由装配
├── App.vue main.ts  应用入口
└── style.css
```

**五区边界**：theme 不引用 upstream，upstream 不引用 theme，kernel 两边都不引用，组装层可以引用所有区。
改动前请读 [AGENTS.md](AGENTS.md) 与 [agents/structure.md](agents/structure.md)。

- 可改：`src/theme/**`、`src/upstream-ext/**`、`src/router/**`、`src/stores/**`、`src/i18n/**`、`src/style.css`、`docs/**`、`agents/**`。
- 禁止手改：`src/api/**`、`src/types/**`、`src/upstream/**`；管理端页面保持上游原样。
- `src/types/**` 只允许补「后端已提供、且在 [docs/UI-REQUESTS.md](docs/UI-REQUESTS.md) 登记过」的字段。

---

## 部署

构建产物是纯静态文件，部署只需要两步：**SPA 回退** + **接口反向代理**。

```bash
bun run build      # 产物在 dist/
```

Nginx 示例：

```nginx
server {
  listen 80;
  root /var/www/sub2api-theme/dist;

  location /      { try_files $uri $uri/ /index.html; }
  location /api   { proxy_pass http://127.0.0.1:8891; }
  location /v1    { proxy_pass http://127.0.0.1:8891; }
  location /setup { proxy_pass http://127.0.0.1:8891; }
}
```

构建会额外写出 `dist/version.json` 与页面 meta（版本、commit、上游版本、构建时间），可在浏览器控制台或部署检查脚本里读取。

---

## 文档

**使用与部署**

| 文档 | 内容 |
| --- | --- |
| [docs/DEVSTACK.md](docs/DEVSTACK.md) | 自包含开发栈：启动、端口、账号、环境变量、维护 |
| [docs/DEMO.md](docs/DEMO.md) | 在线演示站（GitHub Pages）：内存数据、覆盖范围、本地验证、部署 |
| [docs/CONTACT-INFO.md](docs/CONTACT-INFO.md) | 客服联系方式（contact_info）配置格式 |

**开发规范**

| 文档 | 内容 |
| --- | --- |
| [AGENTS.md](AGENTS.md) | 协作硬规则：可改范围、提交规范、闸门 |
| [agents/README.md](agents/README.md) | 工作流总览 |
| [agents/structure.md](agents/structure.md) | 五区边界与守卫脚本 |
| [agents/tasks.md](agents/tasks.md) | 任务落点表 |
| [agents/verify.md](agents/verify.md) | 视觉验证方法 |
| [agents/review.md](agents/review.md) | 改动价值判断与回滚标准 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | 人类贡献者指南 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 架构、路由、数据流、外壳 |
| [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) | 设计令牌、组件类、交互组件 |
| [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md) | 依赖清单、使用范围与来源 |
| [docs/PERFORMANCE.md](docs/PERFORMANCE.md) | 构建体积基线与首屏性能约定 |
| [docs/AI-VERIFY-COST.md](docs/AI-VERIFY-COST.md) | AI 校验流程的 token 成本与断言优先策略 |

**契约登记**

| 文档 | 内容 |
| --- | --- |
| [docs/KERNEL-PATCHES.md](docs/KERNEL-PATCHES.md) | 内核补丁登记（未登记会被闸门拦下） |
| [docs/UI-REQUESTS.md](docs/UI-REQUESTS.md) | 后端字段需求登记 |
| [docs/legal](docs/legal) | 合规文本 |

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

## 版本、归属与许可证

- 版本号为「**上游版本 + 日期**」：`0.2.28-2026.12.08` 表示「基于上游 sub2api v0.2.28，2026-12-08 发布」；同一天再发一次顺延为 `0.2.28-2026.12.08.1`。开发构建为 `0.2.28-2026.12.08+dev`。
- 合入 `main` 后由 [.github/workflows/release.yml](.github/workflows/release.yml) 自动发版，产物为打包后的源码、打包后的 `dist` 与 `version.json`。提交标题带 `[no-release]` 时只构建不发版。
- 更新说明由 `scripts/release-notes.mjs` 生成：把上一个 tag 到本次的提交按类型分成 **✨ 新功能 / 🔧 改进 / 🐛 修复 / ⚡ 性能 / 🔒 安全 / 📦 其他**，并附上游基线与完整变更链接。本地预览：`node scripts/release-notes.mjs --version <版本> --dry-run`。
- 源码包里带着 `VERSION` 与 `version.json`，解压后直接 `bun install && bun run build`，版本号仍是发布时的版本。
- 版本解析优先级：`APP_VERSION` 环境变量 → 根目录 `VERSION` 文件 → 最近的 git tag → 上游版本 + 今天 + dev。逻辑在 `scripts/lib/version.ts` + `scripts/build-version.ts`。
- 归属信息由 `bun run attribution:sync` 从 `package.json`、`NOTICE`、`upstream.lock.json` 生成，不要手改生成物。
- 上游 UI 与内核以 [NOTICE](NOTICE) 为准；本项目使用 [LGPL-3.0-or-later](LICENSE)。
- 变更记录见 [CHANGELOG.md](CHANGELOG.md)；发现安全问题请按 [SECURITY.md](SECURITY.md) 私下报告，不要开公开 issue。

### 分支

| 分支 | 用途 |
| --- | --- |
| `main` | 稳定分支，只接受来自 `dev` 的 PR，合入即发版 |
| `dev` | 日常开发主线 |
| `feat/xxx`、`fix/xxx`、`docs/xxx` | 从 `dev` 切出，PR 目标 `dev` |

提交信息使用 `type(scope): 中文描述`，例如 `feat(console): 控制台外壳改为侧栏`。