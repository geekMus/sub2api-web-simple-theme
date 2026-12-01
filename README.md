# sub2api-web-simple-theme

在 `sub2api` 后端契约之上的一层**纯前端**：普通用户看到的是我们自己的 simple-theme 界面，
超级管理员看到的是上游原版界面。技术栈 Vue 3 + Vite + TypeScript + Pinia + Tailwind，包管理 pnpm 10。

后端契约未做任何改动，页面仍走相对路径 `/api/v1/...`：开发时由 Vite 代理到本地后端，
部署时把 `dist/` 交给任意静态服务器即可。

## 开发账号

首次 `pnpm dev` 会自动建好这两个账号，**不用注册**，直接登录 http://localhost:3000 ：

| 角色 | 登录邮箱 | 密码 | 能看到什么 |
| --- | --- | --- | --- |
| **超级管理员** | `admin@local.test` | `admin123456` | 管理控制台 `/admin/**`（上游原版界面） |
| **普通用户** | `user@local.test` | `{{SECRET_qn8s1x3v}}` | 用户端界面，初始余额 **$100** |

> 想改账号：在 `.env` 里设 `STACK_ADMIN_EMAIL` / `STACK_ADMIN_PASSWORD` /
> `STACK_USER_EMAIL` / `STACK_USER_PASSWORD`，然后 `pnpm devstack reset` 清库重跑
> （**只在首次初始化建库时生效**，改已有库不生效）。

## 快速开始

项目**不依赖你电脑上装了什么**——上游仓库、PostgreSQL、Redis、后端二进制全部放在项目根目录的
`.devstack/` 里，首次 `pnpm dev` 自动检测并安装。只需要 **Node >= 20** 和 **git**。

```bash
pnpm install
pnpm dev              # 首次会自动下载安装（约 350MB），之后直接复用
```

只起一半也行：

```bash
pnpm dev:backend      # 只起 PostgreSQL + Redis + 后端（不起前端）
pnpm dev:frontend     # 只起前端（假定后端已在跑，等同 pnpm dev:web）
```

`pnpm dev` 按 **数据库 → 后端 → 前端** 的顺序推进，后端就绪后才起 vite（否则 `/api` 反代不到，页面白屏）。

打开 http://localhost:3000 ，用上面「开发账号」里的邮箱密码登录。

数据库与 Redis 始终用项目自带的版本（固定端口 55432 / 56379），不碰你系统里的 5432 / 6379，
所以装没装、以后装或卸都不影响。详见 [docs/DEVSTACK.md](./docs/DEVSTACK.md)。

后端地址与端口可用环境变量覆盖：把 `.env.example` 复制成 `.env` 改就行
（`.env` 和 `.env.local` 都会被读，后者优先级更高；两者都已在 `.gitignore` 里）。

## 构建与部署

```bash
pnpm build            # 先 vue-tsc 类型检查，再构建到 dist/
pnpm preview          # 用 dist/ 起服务，并把 API 代理到后端，便于联调验证
```

`dist/` 是纯静态目录，Nginx 示例（SPA 回退必须配，否则刷新子路由 404）：

```nginx
location /      { try_files $uri $uri/ /index.html; }
location /api   { proxy_pass http://127.0.0.1:8080; }
location /v1    { proxy_pass http://127.0.0.1:8080; }
location /setup { proxy_pass http://127.0.0.1:8080; }
```

产物目录可用 `VITE_OUT_DIR` 覆盖（默认 `dist`）。

## 项目结构

```
src/
├── upstream/      上游原版 UI：管理端、setup 向导、上游通用组件 —— 脚本生成，禁止手改
├── theme/         我们的用户端：用户视图、登录注册、公开页、公共组件、设计令牌与样式
├── upstream-ext/  对上游页面的少量扩展（可同时引用 upstream 与 theme）
├── router/  App.vue  main.ts   组装层：路由表、应用根、入口
└── api/ types/ stores/ i18n/ utils/ composables/ constants/ style.css   内核层：数据与基础设施，保持中立
```

**不能改的目录**（改了会破坏契约，或下次同步被覆盖）：

| 路径 | 为什么不能改 |
| --- | --- |
| `src/api/**`、`src/types/**` | 后端契约的请求层与类型映射，改它等于改接口 |
| `src/upstream/**` | `scripts/sync-upstream.mjs` 生成，手改会被覆盖 |
| `src/upstream/views/admin/**` 与管理外壳组件 | 管理端界面冻结，必须与上游逐像素一致 |

完整的分区规则、import 方向、可改范围与上游同步流程见 [agents/structure.md](./agents/structure.md)。

## 文档

| 文档 | 内容 | 维护者 |
| --- | --- | --- |
| [AGENTS.md](./AGENTS.md) | AI/协作者的硬性约定入口 | AI |
| [agents/README.md](./agents/README.md) | AI 协同总览：工作流、文档责任、易错点 | AI |
| [agents/structure.md](./agents/structure.md) | 目录结构、四区边界、不可改目录、上游同步 | AI |
| [agents/tasks.md](./agents/tasks.md) | 任务坐标：想做的事落在哪个文件 | AI |
| [agents/verify.md](./agents/verify.md) | 验收闸门与截图方法 | AI |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | 启动链路、数据流、i18n、构建形态 | AI |
| [docs/DESIGN-SYSTEM.md](./docs/DESIGN-SYSTEM.md) | 用户端设计系统：令牌、组件类、页面骨架 | AI |
| [docs/KERNEL-PATCHES.md](./docs/KERNEL-PATCHES.md) | 内核区相对上游的补丁登记（脚本校验） | AI |
| [docs/DEVSTACK.md](./docs/DEVSTACK.md) | 自包含开发栈：目录、命令、端口、重置方式 | AI |
| [docs/UI-REQUESTS.md](./docs/UI-REQUESTS.md) | 界面需要后端新字段时的登记处 | 人 |
| [docs/legal/](./docs/legal/) | 法务文档，管理端合规弹窗以 `?raw` 内联 | 上游 |

### AI 维护的文档怎么更新

- 上表「维护者 = AI」的文档随代码一起改：**改了行为就同步改对应文档**，放在同一个提交里。
- 文档只写**当前结论**：不写方案讨论、执行记录、评审报告、阶段计划；这类过程材料不进仓库。
- 文档里的路径、命令、目录名必须与仓库实际一致；改完顺手核对一遍链接。
- 新增或删除文档时，同步更新上表与 [agents/README.md](./agents/README.md) 的文件清单。

## 上游版本

当前适配的上游版本记录在 [`upstream.lock.json`](./upstream.lock.json)：仓库、版本（如
`v0.2.25-49-g81ce8356d` = v0.2.25 之后第 49 个提交）、commit、提交日期、同步时间。

```bash
pnpm upstream:info    # 查看当前版本 + 上游是否有更新的 tag
```

升级上游时用 `pnpm sync:upstream --ref <tag|sha>`，脚本会自动把版本信息写回 lock。

## 分支与质量门禁

- `main`：稳定分支（可发布），只接受来自 `dev` 的 PR；合并后自动把 main 同步回 dev。
- `dev`：**日常开发主线**，功能与修复都合到这里。
- `feat/xxx`、`fix/xxx`、`docs/xxx`：从 `dev` 切出的单功能分支，PR 目标为 `dev`。

`.github/workflows/quality-checks.yml` 在 push 到 `dev`（纯文档/许可证改动跳过）与 PR 到 `dev`/`main` 时自动运行：
ESLint、TypeScript 类型检查、四区边界、内核漂移、主题口径、生产构建，最后汇总成一道质量门槛。

## 校验

```bash
pnpm lint:check                      # eslint
pnpm typecheck                       # vue-tsc --noEmit
node scripts/check-boundaries.mjs    # 四区 import 方向，有越界 exit 1
node scripts/check-kernel-drift.mjs  # 内核区改动是否都已登记，有未登记 exit 1
node scripts/check-theme-surface.mjs # 用户端底色与高度口径，不一致 exit 1
```

本项目不写单元测试；界面改动按 [agents/verify.md](./agents/verify.md) 用真实渲染截图验收。

## 许可证

本项目整体以 [GNU Lesser General Public License v3.0 or later](./LICENSE)（LGPL-3.0-or-later）发布。

- **上游 UI**（`src/upstream/**`）由上游 [sub2api](https://github.com/Wei-Shaw/sub2api) 的前端源码生成，
  版权归上游作者 Wesley Liddick 所有，同样按 LGPL-3.0-or-later 授权。
- **内核区**（`src/{api,types,stores,i18n,utils,composables,constants}/**`）来自上游 `frontend/src`，
  只包含 [内核补丁登记](./docs/KERNEL-PATCHES.md) 中列出的本地改动。
- 上游版权与第三方组件声明见 [NOTICE](./NOTICE)。

同步上游时不要移除 `NOTICE` 与本节说明。

