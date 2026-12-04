# sub2api-web-simple-theme

在 `sub2api` 后端契约之上的一层纯前端。普通用户看 simple-theme 界面，超级管理员看上游原版界面。
Vue 3 + Vite 7 + TypeScript + Pinia + Tailwind，Bun 1.3。

后端契约未改，页面仍走 `/api/v1/...`：开发时 Vite 代理到本地后端，部署时把 `dist/` 交给静态服务器。

## 开发账号

首次 `bun run dev` 自动创建三个账号，无需注册：

| 角色 | 邮箱 | 密码 | 界面 |
| --- | --- | --- | --- |
| 超级管理员 | `admin@local.com` | `pw000000` | 管理端 `/admin/**` |
| 普通用户 | `user@local.com` | `pw000000` | 用户端，余额 $100 |
| USD 演示用户 | `usd@local.com` | `pw000000` | 用户端，余额 $888，**每个页面都预置了数据** |

账号写死在 `scripts/devstack/seed-users.ts` 与 `scripts/devstack/seed-data.ts`，不读环境变量。
改账号：改这两个文件，然后 `bun run devstack reset && bun run dev`（只在首次建库时生效）。

不想让脚本建号、要验证真实首次安装流程：在 `.env` 设 `STACK_SETUP=1`，然后
`bun run devstack reset && bun run dev`，打开 http://127.0.0.1:8891/setup，使用 PostgreSQL
`127.0.0.1:55432`（用户、密码、库分别为 `sub2api`、`sub2api`、`postgres`）和 Redis `127.0.0.1:56379`。
安装完成后命令会重启后端（不会自动创建任何账号）。详见 [docs/DEVSTACK.md](./docs/DEVSTACK.md)。

## 快速开始

安装 **Bun 1.3+** 和 **Node.js 22.18+**（如 Node.js 24 LTS）。开发栈用 Bun 启动，Vite 子进程默认用 PATH 中的 Node.js。PostgreSQL、Redis、后端二进制由 `.devstack/` 管理；
上游源码按需拉取（`sync:upstream` / `check:kernel`），日常 `bun run dev` 用不到它。

```bash
bun install
bun run dev              # 首次下载缺失的组件，之后复用
```

启动命令只有三条：

| 命令 | 作用 |
| --- | --- |
| `bun run dev` | 同时启动前端与后端（PostgreSQL、Redis、sub2api） |
| `bun run dev:web` | 只启动前端，可在后端未运行时使用 |
| `bun run dev:backend` | 只启动 PostgreSQL、Redis 与后端 |

启动流程：先做一次本地检测（端口 / 路径 / 组件），缺组件时**并行下载**、全部就绪后再启动；
第二次及以后检测到组件齐全就直接启动。是否走安装向导由 `.env` 的 `STACK_SETUP` 决定，不是单独的命令。

三条命令都在当前终端前台运行。启动时显示进度，就绪后显示运行日志。按 `Ctrl+C` 会停止本次
命令启动的服务，在 Windows 交互终端中无需回复批处理的 `Y/N` 提示。

后端、PostgreSQL 与 Redis 分别固定使用 `8891`、`55432` 和 `56379`。所需端口已被占用时启动失败，
已有进程继续运行。前端从 `3000` 开始找空闲端口，访问启动输出中的前端地址。
维护命令和日志位置见 [docs/DEVSTACK.md](./docs/DEVSTACK.md)。

需要自定义配置时，将 [.env.example](./.env.example) 复制为项目根目录的 `.env`。变量的默认值、作用阶段和覆盖顺序见 [开发栈环境配置](./docs/DEVSTACK.md#环境配置)。

要在本地前端调试**别人已部署的 sub2api 中转站**，在 `.env` 设
`VITE_DEV_PROXY_TARGET=https://对方域名`，运行 `bun run dev:web`。前端开发服务器会把 `/api`、
`/v1`、`/setup` 反代过去。
`VITE_DEV_SESSION_TOKEN` 可选，仅用于在本机开发服务中载入已有会话。

## 构建与部署

```bash
bun run build     # vue-tsc + vite build → dist/
bun run preview   # 用 dist/ 起服务并代理 API
```

Nginx 需要 SPA 回退，否则刷新子路由 404：

```nginx
location /      { try_files $uri $uri/ /index.html; }
location /api   { proxy_pass http://127.0.0.1:8891; }
location /v1    { proxy_pass http://127.0.0.1:8891; }
location /setup { proxy_pass http://127.0.0.1:8891; }
```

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
bun run lint:check                      # eslint
bun run typecheck                       # vue-tsc
bun scripts/check-boundaries.ts    # 四区 import 方向
bun scripts/check-kernel-drift.ts  # 内核补丁登记
bun scripts/check-theme-surface.ts # 用户端底色与高度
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
bun run upstream:info                   # 当前版本 + 上游最新 tag
bun run sync:upstream --ref <tag|sha>   # 升级并重新生成 src/upstream/**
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
| [docs/DESIGN-SYSTEM.md](./docs/DESIGN-SYSTEM.md) | 设计令牌与组件类 |
| [docs/KERNEL-PATCHES.md](./docs/KERNEL-PATCHES.md) | 内核补丁登记 |
| [docs/DEVSTACK.md](./docs/DEVSTACK.md) | 自包含开发栈 |
| [docs/UI-REQUESTS.md](./docs/UI-REQUESTS.md) | 界面需要的后端字段 |

文档只写当前结论，不写过程材料。改行为就同提交改文档。

## 隐形归属信息

页面不展示版权，但以下位置可查到。内容由 `scripts/sync-attribution.ts` 从 `package.json`、`NOTICE`、`upstream.lock.json` 统一生成（版权年份区间、项目版本、上游版本/ref、仓库地址都不手写）：

```bash
bun run attribution:sync    # 元数据变化后更新
bun run attribution:check   # 校验是否过期（CI 会跑，过期即失败）
```

`bun run build` 会先自动同步；不要手改生成物（`attribution.generated.ts`、`public/humans.txt`、`index.html` 的 `@attribution` 标记块）。

| 位置 | 内容 |
| --- | --- |
| 网页源码 | `index.html` 头部注释 + `author` / `copyright` / `license` / `source` / `generator` meta + JSON-LD `SoftwareApplication` |
| `/humans.txt` | 团队、感谢与站点信息（`<link rel="author">` 指向） |
| 浏览器控制台 | 启动 banner；输入 `__SIMPLE_THEME_ATTRIBUTION__` 查看结构化对象 |
| 生产构建产物 | JS 中的归属字符串（控制台 banner，可搜索 `sub2api-web-simple-theme`）；HTML 注释与 meta 保留在 `dist/index.html` |
| `/version.json` | 部署版本快照（构建时生成）：`versionScheme`、`frontendVersion`、`release`、`commit`、`branch`、`buildTime`、`upstreamVersion`、`upstreamRef`、`upstreamSyncedAt`、`license`、`repository` |
| `dist/index.html` 构建字段 | `meta[name=version|upstream-version|build-commit|build-time]`、`<script id="app-version-info">`、`<body data-version data-upstream-version data-upstream-ref>` |
| 仓库 | `NOTICE`、`LICENSE` |

部署后查版本：`curl https://站点/version.json`，或看 `meta[name=version]` / `meta[build-commit]`；运行时可在控制台读 `__SIMPLE_THEME_ATTRIBUTION__`（含 `version` / `commit` / 上游版本/ref）。

## 版本号

采用和 [MarkPic](https://github.com/geekMus/MarkPic) 相同的日历版本（CalVer），规则在 `scripts/lib/version.ts`：

- **发布版**：`YYYY.MM.DD`（同一天第二版 `YYYY.MM.DD.1`、`.2`…），对应 git tag `vYYYY.MM.DD`；
- **开发版**：`YYYY.MM.DD+dev`，没有日期 tag 时自动生成；当前仓库**暂不发布版本**，构建即为此格式；
- 解析顺序：`APP_VERSION`（或 `--version`）> 最近的日期 tag > 今天 + `+dev`；commit 取短 hash，构建时间取生成时刻；
- 版本信息只写 `dist/`（`version.json` + 页面 meta/JSON），不固化进源码，所以不会因为跨天或发版提交产生脏文件。

以后要发版：打一个 `vYYYY.MM.DD` tag 再 `bun run build`，版本自动变成正式版号（`release: true`），无需改代码。

## 许可证

[LGPL-3.0-or-later](./LICENSE)。上游 UI（`src/upstream/**`）版权归上游作者，同为 LGPL；
内核区来自上游 `frontend/src`，仅含 [内核补丁](./docs/KERNEL-PATCHES.md) 列出的改动。见 [NOTICE](./NOTICE)。
