# sub2api-web-simple-theme

在 `sub2api` 后端契约之上的一层纯前端。普通用户看 simple-theme 界面，超级管理员看上游原版界面。
Vue 3 + Vite 7 + TypeScript + Pinia + Tailwind，pnpm 10。

后端契约未改，页面仍走 `/api/v1/...`：开发时 Vite 代理到本地后端，部署时把 `dist/` 交给静态服务器。

## 开发账号

首次 `pnpm dev` 自动创建，无需注册：

| 角色 | 邮箱 | 密码 | 界面 |
| --- | --- | --- | --- |
| 超级管理员 | `admin@local.test` | `admin123456` | 管理端 `/admin/**` |
| 普通用户 | `user@local.test` | `user123456` | 用户端，余额 $100 |

改账号：在 `.env` 设 `STACK_ADMIN_*` / `STACK_USER_*`，然后 `pnpm devstack reset && pnpm dev`（只在首次建库时生效）。

不想让脚本建号、要验证真实首次安装流程：`pnpm devstack reset && pnpm dev:setup`，
然后到 http://127.0.0.1:8080/setup 自己填（数据库 `127.0.0.1:55432`，用户/密码/库 `sub2api`/`sub2api`/`postgres`；
Redis `127.0.0.1:56379`）。详见 [docs/DEVSTACK.md](./docs/DEVSTACK.md)。

## 快速开始

只需 **Node >= 20**。PostgreSQL、Redis、后端二进制全在 `.devstack/`（已 gitignore）；
上游源码按需拉取（`sync:upstream` / `check:kernel`），日常 `pnpm dev` 用不到它。

```bash
pnpm install
pnpm dev              # 首次下载约 350MB，之后复用
```

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 完整环境（后端 + 前端），Ctrl+C 一起停 |
| `pnpm dev:setup` | 安装向导模式：不创建任何账号，自己在 `/setup` 走一遍初始化 |
| `pnpm dev:backend` | 只起 PostgreSQL + Redis + 后端 |
| `pnpm dev:frontend` | 只起前端（后端需已在跑） |

打开 http://localhost:3000 。数据库与 Redis 用项目自带版本（55432 / 56379），不碰系统的 5432 / 6379。
端口被别的程序占用时会自动顺延，以启动输出里打印的地址为准。
详见 [docs/DEVSTACK.md](./docs/DEVSTACK.md)。

## 构建与部署

```bash
pnpm build     # vue-tsc + vite build → dist/
pnpm preview   # 用 dist/ 起服务并代理 API
```

Nginx 需要 SPA 回退 + 三条 API 反代，WebSocket 还要单独转发 Upgrade 头：

```nginx
location /      { try_files $uri $uri/ /index.html; }
location /api   { proxy_pass http://127.0.0.1:8080; }
location /v1    { proxy_pass http://127.0.0.1:8080; }
location /setup { proxy_pass http://127.0.0.1:8080; }

# 管理端实时 QPS 走 WebSocket，必须转发 Upgrade
location /api/v1/admin/ops/ws/ {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 3600s;
}
```

产物目录用 `VITE_OUT_DIR` 覆盖。完整说明（两种部署形态、跨域、Host 白名单、
自检命令）见 [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md)。

## 项目结构

```
src/
├── upstream/      上游原版 UI（脚本生成，禁止手改）
├── theme/         我们的用户端
├── upstream-ext/  对上游页面的扩展
├── router/ App.vue main.ts   组装层
└── api/ types/ stores/ i18n/ utils/ composables/ constants/   内核层
```

**不能改**：`src/api/**`、`src/types/**`（后端契约）、`src/upstream/**`（脚本生成）。
分区规则与 import 方向见 [agents/structure.md](./agents/structure.md)。

## 校验

```bash
pnpm lint:check                      # eslint
pnpm typecheck                       # vue-tsc
node scripts/check-boundaries.mjs    # 四区 import 方向
node scripts/check-kernel-drift.mjs  # 内核补丁登记
node scripts/check-theme-surface.mjs # 用户端底色与高度
```

不写单元测试；界面改动用真实截图验收（见 [agents/verify.md](./agents/verify.md)）。

## 分支

- `dev`：日常开发主线，功能与修复都合这里。
- `main`：稳定分支，只接受来自 `dev` 的 PR。
- `feat/xxx`、`fix/xxx`、`docs/xxx`：从 `dev` 切出，PR 目标 `dev`。

push 到 `dev` 与 PR 会触发 `.github/workflows/quality-checks.yml`（ESLint、类型检查、四区边界、内核漂移、主题口径、生产构建）。

开发完成后**必须提交**到本地 `dev`；**推送不是必须的**，只在用户要求时才 `git push`。

## 上游版本

`upstream.lock.json` 记录仓库、版本、commit、同步时间。

```bash
pnpm upstream:info                   # 当前版本 + 上游最新 tag
pnpm sync:upstream --ref <tag|sha>   # 升级并重新生成 src/upstream/**
```

## 文档

| 文档 | 内容 |
| --- | --- |
| [AGENTS.md](./AGENTS.md) | AI/协作者硬性约定 |
| [agents/README.md](./agents/README.md) | 工作流、文档责任、易错点 |
| [agents/structure.md](./agents/structure.md) | 四区边界、不可改目录、上游同步 |
| [agents/tasks.md](./agents/tasks.md) | 任务落点 |
| [agents/verify.md](./agents/verify.md) | 验收与截图 |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | 启动链路、数据流、构建 |
| [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) | 部署、反向代理、WebSocket、跨域 |
| [docs/DESIGN-SYSTEM.md](./docs/DESIGN-SYSTEM.md) | 设计令牌与组件类 |
| [docs/KERNEL-PATCHES.md](./docs/KERNEL-PATCHES.md) | 内核补丁登记 |
| [docs/DEVSTACK.md](./docs/DEVSTACK.md) | 自包含开发栈 |
| [docs/UI-REQUESTS.md](./docs/UI-REQUESTS.md) | 界面需要的后端字段 |

文档只写当前结论，不写过程材料。改行为就同提交改文档。

## 许可证

[LGPL-3.0-or-later](./LICENSE)。上游 UI（`src/upstream/**`）版权归上游作者，同为 LGPL；
内核区来自上游 `frontend/src`，仅含 [内核补丁](./docs/KERNEL-PATCHES.md) 列出的改动。见 [NOTICE](./NOTICE)。
