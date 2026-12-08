# sub2api-web-simple-theme

[sub2api](https://github.com/geekMus/sub2api) 后端契约之上的纯前端用户界面；普通用户使用 Simple Theme，管理端保持上游原版。

技术栈：Vue 3 + TypeScript + Vite 7 + Pinia + Tailwind CSS + Reka UI + Bun 1.3。

## 界面预览

| 首页 | 登录 |
| --- | --- |
| ![首页](docs/screenshots/home.png) | ![登录](docs/screenshots/login.png) |

| 仪表盘 |
| --- |
| ![仪表盘](docs/screenshots/dashboard.png) |

| API 密钥 | 使用记录 |
| --- | --- |
| ![API 密钥](docs/screenshots/keys.png) | ![使用记录](docs/screenshots/usage.png) |

> 截图中的联系方式、域名、密钥均为虚拟值。

## 快速开始

需要 **Bun 1.3+**；启动前端还需要 PATH 中有 **Node.js 22.18+**。

```bash
bun install
bun run dev
```

前端默认 http://localhost:3000，后端 http://127.0.0.1:8891。首次启动会下载开发栈组件并创建开发账号。

| 角色 | 邮箱 | 密码 | 界面 |
| --- | --- | --- | --- |
| 超级管理员 | `admin@local.com` | `pw000000` | `/admin/**` |
| 普通用户 | `user@local.com` | `pw000000` | 用户端，余额 $100 |
| USD 演示用户 | `usd@local.com` | `pw000000` | 用户端，余额 $888，各页面有演示数据 |

要验证首次安装流程，在 `.env` 设置 `STACK_SETUP=1`，执行 `bun run devstack:reset && bun run dev`，再打开后端端口的 `/setup`。详见 [DEVSTACK](docs/DEVSTACK.md)。

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `bun run dev` | 启动前端、后端、PostgreSQL、Redis |
| `bun run dev:web` | 只启动前端 |
| `bun run dev:backend` | 只启动数据库与后端 |
| `bun run build` | 类型检查、同步归属信息、构建到 `dist/` |
| `bun run preview` | 预览 `dist/` 并代理 API |
| `bun run devstack:status` / `stop` / `reset` / `clean` | 开发栈维护 |

自定义配置：复制 [.env.example](./.env.example) 为 `.env`。连接已部署后端：

```dotenv
VITE_DEV_PROXY_TARGET=https://gateway.example.com
```

## 项目结构

```text
src/
├── upstream/      上游原版 UI（脚本生成，禁止手改）
├── theme/         用户端界面
├── upstream-ext/  上游页面扩展
├── router/ App.vue main.ts   组装层
└── api/ types/ stores/ i18n/ utils/ composables/ constants/   内核层
```

- 可改：`src/theme/**`、`src/upstream-ext/**`、`src/router/**`、`src/stores/**`、`src/i18n/**`、`src/style.css`。
- 禁止手改：`src/api/**`、`src/upstream/**`；`src/types/**` 只允许补后端已提供并登记过的字段。管理端页面保持上游原样。

## 校验与构建

```bash
bun run lint:check
bun run typecheck
bun run check:boundaries
bun run check:kernel
bun run check:surface
bun run check:scrollbars
bun run check:i18n
bun run build
# 可选：产物体积基线
bun run size:report
```

部署到静态服务器时配置 SPA 回退，并转发 `/api`、`/v1`、`/setup`：

```nginx
location /      { try_files $uri $uri/ /index.html; }
location /api   { proxy_pass http://127.0.0.1:8891; }
location /v1    { proxy_pass http://127.0.0.1:8891; }
location /setup { proxy_pass http://127.0.0.1:8891; }
```

## 文档

| 文档 | 内容 |
| --- | --- |
| [AGENTS.md](./AGENTS.md) | 协作硬规则 |
| [agents/README.md](./agents/README.md) | 工作流 |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | 架构、路由、页面模块 |
| [docs/DESIGN-SYSTEM.md](./docs/DESIGN-SYSTEM.md) | 设计令牌、组件与布局 |
| [docs/DEVSTACK.md](./docs/DEVSTACK.md) | 自包含开发栈 |
| [docs/DEPENDENCIES.md](./docs/DEPENDENCIES.md) | 依赖清单、使用范围与来源 |
| [docs/PERFORMANCE.md](./docs/PERFORMANCE.md) | 构建体积基线与分包结论 |
| [docs/CONTACT-INFO.md](./docs/CONTACT-INFO.md) | 客服联系方式配置 |
| [docs/KERNEL-PATCHES.md](./docs/KERNEL-PATCHES.md) | 内核补丁登记 |
| [docs/UI-REQUESTS.md](./docs/UI-REQUESTS.md) | 后端字段需求 |
| [docs/legal](./docs/legal) | 合规文本 |
| [docs/DOCS-REFACTOR-PROMPT.md](./docs/DOCS-REFACTOR-PROMPT.md) | 文档重构提示词与截图脱敏规范 |

## 版本、归属与许可证

- 版本号为「**上游版本 + 日期**」：`0.2.28-2026.12.08`，含义是「基于上游 sub2api v0.2.28，2026.12.08 发布」；同一天再发一次顺延为 `0.2.28-2026.12.08.1`。
  带上游版本是为了能按需挑选：想要某个上游版本的最新修复、或最新上游的最新提交，看版本号即可判断。开发构建为 `0.2.28-2026.12.08+dev`。
- 合入 `main` 后由 [.github/workflows/release.yml](./.github/workflows/release.yml) 自动发版，产物为打包后的源码、打包后的 `dist` 与 `version.json`。提交标题带 `[no-release]` 时只构建不发版。
- **源码包里带着 `VERSION` 和 `version.json`**：解压后直接 `bun install && bun run build`，版本号仍是发布时的版本，不会退回 `dev`。
- 版本解析优先级：`APP_VERSION` 环境变量 → 根目录 `VERSION` 文件 → 最近的 git tag → 上游版本+今天+dev。逻辑在 `scripts/lib/version.ts` + `scripts/build-version.ts`。
- 归属信息由 `bun run attribution:sync` 从 `package.json`、`NOTICE`、`upstream.lock.json` 生成，不要手改生成物。
- 上游 UI 与内核以 [NOTICE](./NOTICE) 为准；本项目使用 [LGPL-3.0-or-later](./LICENSE)。

## 分支

- `dev`：日常开发主线。
- `main`：稳定分支，只接受 `dev` 的 PR。
- 功能/修复分支从 `dev` 切出，PR 目标为 `dev`。

提交信息使用 `type(scope): 中文描述`；完成本次任务后提交并推送 `dev`。
