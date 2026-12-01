# 自包含开发栈（.devstack）

PostgreSQL、Redis、后端二进制、数据文件全在 `.devstack/`（已 gitignore），首次 `bun run dev` 自动安装。
开发者电脑只需 **Bun 1.3+**（不需要 git、不需要预装数据库或后端）。

上游源码（`frontend/src` 快照）**不在安装阶段**：`src/upstream/**` 已入库，跑起来用不到它，
只有 `bun run sync:upstream` 与 `bun run check:kernel` 会按需拉取。

## 启动命令（只有三条）

| 命令 | 作用 |
| --- | --- |
| `bun run dev` | 同时启动前端与后端栈（PostgreSQL、Redis、sub2api） |
| `bun run dev:web` | 只启动前端，可在后端未运行时使用 |
| `bun run dev:backend` | 只启动 PostgreSQL、Redis 与后端 |

三条命令都在当前终端前台运行，按 `Ctrl+C` 停止本次会话启动的服务。
入口统一是 `scripts/devstack/run.ts`；是否走安装向导由 `.env` 的 `STACK_SETUP` 决定（见下），不是单独的命令。

## 启动流程

1. **检测**（纯本地，不联网）：后端栈固定端口是否可用、路径是否纯 ASCII、
   三个组件是否已就位（PG 要求二进制 + 数据目录都齐）。
2. **需要下载** → PostgreSQL / Redis / 后端**并行下载**（PG 下完立刻 initdb，
   与另外两个下载重叠），全部就绪后才进入启动阶段。
3. **不需要下载**（第二次及以后）→ 跳过整个下载阶段，直接启动。
4. **启动**：PG 与 Redis 并行 → 后端（首次初始化自动预置三个开发账号）。
   前端不依赖后端栈，从第一阶段就并行启动，vite 预热与数据库初始化重叠。

## 快速开始

```bash
bun install
bun run dev          # 首次下载约 350MB，之后复用
```

前端默认地址为 http://localhost:3000。若端口顺延，以终端打印的地址为准。

## 开发账号（首次初始化自动创建）

| 角色 | 邮箱 | 密码 | 说明 |
| --- | --- | --- | --- |
| 超级管理员 | `admin@local.com` | `pw000000` | 管理端 `/admin/**` |
| 普通用户 | `user@local.com` | `pw000000` | 用户端，余额 $100 |
| USD 演示用户 | `usd@local.com` | `pw000000` | 用户端，余额 $888，每个页面都预置了数据 |

账号**写死在 `scripts/devstack/seed-users.ts` 与 `scripts/devstack/seed-data.ts`**，
不读任何环境变量。要换账号就改这两个文件，然后 `bun run devstack reset && bun run dev`。

> 后端 AUTO_SETUP 只建管理员；普通用户与 USD 演示用户由 seed 脚本通过管理接口补建，
> 并代签本地合规声明（否则管理接口 423）。只作用于本机数据库。
> USD 用户的数据铺设幂等：重复执行不会堆重复数据。

登录不上 → 多半是 `.devstack` 是旧版本初始化的，`bun run devstack reset` 后重跑。

## Setup 模式（安装向导，不自动建号）

在根目录 `.env` 写：

```bash
STACK_SETUP=1
```

然后：

```bash
bun run devstack reset     # 清掉 config.yaml / .installed / 数据库，回到未初始化状态
bun run dev                # 或 bun run dev:backend
```

- 启动时读取 `.env`：`STACK_SETUP=1` **且后端尚未初始化**时进入 Setup 模式——
  后端启动环境不带 `AUTO_SETUP` / `ADMIN_*`，停在安装向导，**不自动创建任何账号**。
- 已初始化的库不受影响：检测到已初始化就照常启动（打印「跳过安装向导」）。
- 向导必须从**后端端口**打开：http://127.0.0.1:8080/setup（页面和 `/assets/**` 由后端内嵌前端提供，
  走 vite 的 3000 端口会白屏）。填表用项目自带的数据库与缓存：

| 项 | 值 |
| --- | --- |
| PostgreSQL | `127.0.0.1:55432`，用户 / 密码 / 库 `sub2api` / `sub2api` / `postgres` |
| Redis | `127.0.0.1:56379`，无密码，db `0` |
| SSL 模式 | `disable` |

- 检测到 `.installed` 后自动重启后端进入正常模式。管理员账号由你在向导里自己填，devstack 不参与。

> 为什么需要 devstack 代为重启：`/setup/install` 结尾调用的 `sysutil.RestartServiceAsync()`
> 只在 systemd（Linux）下真的退出重启；Windows / macOS 上进程仍停在 setup server
> （没有 `/api/v1`），前端会全 404。

接受 `1 / true / yes / on`（大小写不敏感），其余一律视为关闭。

## 环境配置

项目只读取根目录的 `.env`，可从 [.env.example](../.env.example) 复制。已设置的进程环境变量优先于文件中的同名值。
文件中的值按字面读取，变量引用请写成具体值。修改后重启开发服务。

## 反代到别人的中转站（本地开发）

前端默认连接本机开发栈后端 `http://localhost:8080`。要调试**别人已经部署好的 sub2api 中转站**，
在根目录 `.env`（不进版本库）写：

```bash
VITE_DEV_PROXY_TARGET=https://别人的中转站域名
```

运行 `bun run dev:web`。前端开发服务器会把以下路径转到该后端。

| 路径 | 用途 |
| --- | --- |
| `/api/v1/**` | 业务接口（含 WebSocket） |
| `/v1/**` | OpenAI 兼容网关 |
| `/setup/**` | 安装向导 |

其余路径仍由 vite 自己处理，前端代码、热更新都不受影响。

### 对方开了 Cloudflare Turnstile 时

Turnstile 的 sitekey 绑定线上域名，`localhost` 渲染不出验证码，登录会被拒。
这时改用已有的登录态直接进控制台：

```bash
# .env（token 等同凭据，不要提交）
VITE_DEV_SESSION_TOKEN=<从线上浏览器 localStorage.auth_token 取的 token>
```

dev server 会把它预置进 `localStorage`，打开页面直接是登录态。只对来自本机的请求注入，
不污染 `import.meta.env`，只在 `vite dev` 生效。不写就完全不注入。

### 反代目标必须可达

目标后端不可达时，请求会由 vite 返回 **500**。排查顺序：

```bash
curl -I https://别人的中转站域名/api/v1/settings/public
curl -o /dev/null -w '%{http_code}\n' http://localhost:3000/api/v1/settings/public
```

`VITE_DEV_PROXY_TARGET` 只影响 dev / preview server 的转发目标，**不影响构建产物**。

## 三个组件是什么

| 组件 | 内容 | 为什么这样 |
| --- | --- | --- |
| PostgreSQL | zonky 便携包（约 22MB），解压到 `.devstack/postgres` | 免安装、版本固定、使用开发端口 `55432` |
| Redis | Windows 便携版（约 12MB），macOS / Linux 用系统 `redis-server` | 使用开发端口 `56379` |
| 后端 | **Go 预编译二进制**（压缩包约 39MB） | 上游是 Go 项目（211 个模块依赖），下载几秒 vs 编译几分钟 |
| Mock 上游 | 内置的 OpenAI 兼容 mock 服务（`scripts/devstack/mock-upstream.ts`），端口 `18080` | USD 演示用户的用量只能由真实网关调用产生；seed 建一条 openai 账号 → mock 的链路，用 USD 用户的 Key 打几次网关，仪表盘 / 使用记录就有真数据 |

**始终用项目自带版本**，不碰系统的 5432 / 6379。装过 / 没装 / 后来装 / 后来卸，行为一致。
唯一例外：macOS / Linux 官方无 Redis 预编译包，项目内没有 `redis-server` 时退化用系统版本。

## 维护命令

日常启动只用上面的三条命令；维护操作走 `scripts/devstack/index.ts`：

| 命令 | 作用 |
| --- | --- |
| `bun run devstack stop` | 向当前开发栈的运行会话请求优雅停止 |
| `bun run devstack status` | 服务状态 + 组件检测（会复用还是下载）+ 下载源 |
| `bun run devstack reset` | 清空数据库与数据（二进制保留，下次启动重新初始化并重建账号） |
| `bun run devstack clean` | 删除整个 `.devstack/` |
| `bun run dev:reset [--port <端口>]` | 重启匹配端口的独立前端会话 |

## 目录

```
.devstack/
├── manifest.json       安装记录
├── cache/              下载缓存（可安全删除）
├── upstream/           上游源码快照（sync:upstream / check:kernel 按需拉取）
├── postgres/           PostgreSQL 二进制
├── postgres-data/      数据库数据 ← 你的数据在这
├── redis/              Redis 二进制
├── redis-data/         Redis 持久化
├── backend/            后端二进制 + config.yaml + data/
└── logs/               启动会话日志与服务日志
```

## 启动输出与日志

交互终端显示固定几行任务进度（spinner 与下载进度条原地刷新），全部完成后收掉再打印地址。
非交互终端（重定向、CI）逐行输出。渲染由 `scripts/devstack/progress.ts` 自己实现（不依赖进度库）。
`NO_COLOR=1` 关闭颜色，`STACK_NO_PROGRESS=1` 改为逐行输出。

默认**只显示前端日志**且不加前缀（vite 的编译 / HMR / 报错最常看）；其余服务输出完整写入日志文件。
需要同时看后端日志时：`bun run dev --backend-logs`（或 `--verbose`），所有服务日志带
`[前端]` / `[后端]` / `[数据库]` / `[缓存]` 前缀。

| 文件（.devstack/logs/） | 内容 |
| --- | --- |
| `dev-start.log` | 最近一次完整环境或后端栈会话的输出 |
| `dev-frontend-<PID>.log` | 独立前端会话的输出 |
| `postgres.log`、`redis.log`、`backend.log` | 各服务的原始日志 |

### 首屏预热

vite dev 按需编译，首次访问要转换 180+ 个模块（实测 4~5s）。两层预热：
`vite.config.ts` 的 `server.warmup.clientFiles` + 启动脚本主动请求关键模块，
全部拿到才提示就绪。实测首屏 **4966ms → 386ms**。

## 端口

| 服务 | 端口 | 占用时的行为 |
| --- | --- | --- |
| 前端 | `3000` | 依次尝试下一端口，以启动输出为准 |
| 后端 | `8080` | 启动失败 |
| PostgreSQL | `55432` | 启动失败 |
| Redis | `56379` | 启动失败 |
| Mock 上游 | `18080` | 已有实例则复用 |

固定端口被占时命令报告冲突，外部进程继续运行，开发栈不接管。
仍在运行的本项目会话可在原终端 `Ctrl+C`，或 `bun run devstack stop`。

## 路径含非 ASCII 字符

PostgreSQL 便携版在非 ASCII 路径下 `initdb` 会报 `FATAL: invalid byte sequence for encoding "UTF8"`。
开发栈**不会自动换目录**，直接拒绝启动并说明原因。目录固定为 `<项目根>/.devstack`，
唯一解决办法是把项目移到纯 ASCII 路径。`bun run devstack status` 会做路径检查。

## 下载源

**默认只连官方源**：PostgreSQL 走 Maven Central，Redis / 后端 / 上游源码归档走 github.com。
想加速就自己配，**每项只能配 1 个**：

| 变量 | 作用 |
| --- | --- |
| `STACK_MIRROR_GITHUB` | GitHub 文件加速前缀（release / archive / raw / blob） |
| `STACK_MIRROR_MAVEN` | Maven 仓库地址，形如 `https://maven.aliyun.com/repository/public` |
| `STACK_MIRROR_GIT` | 解析 ref 时 `git ls-remote` 的加速前缀 |
| `STACK_DOWNLOAD_STALL_MS` | 多久没收到字节算卡死（默认 20s） |

配置了镜像时**镜像优先、官方兜底**。连不上、非 200、或超时内一个字节都没收到即换源；
**不做速度评判**。填 `off`（或留空）走官方源；地址必须以 `http(s)://` 开头；
**填多个直接报错**。`bun run devstack status` 打印当前生效的源。

## Ctrl+C

在启动、等待安装向导或运行期间按 `Ctrl+C`，命令会取消正在进行的下载，关闭本次会话启动的服务。
其他会话和外部服务继续运行。Windows 交互终端中退出无需回复 `终止批处理操作吗(Y/N)?`。

收到停止请求后终端**立刻恢复可用**，之后才逐个停服务（可能要十几秒）。收尾卡住时再按一次
`Ctrl+C` 直接强制退出（退出码 130）；另有 20s 看门狗兜底。停止信号只走标准信号
（`SIGINT` / `SIGTERM` / `SIGHUP`，Windows 加 `SIGBREAK`），**绝不碰 stdin / raw 模式**。

也可在另一个终端 `bun run devstack stop`。该会话内的前端随会话退出，独立前端会话继续运行。

## 上游源码快照

`scripts/sync-upstream.mjs` 与 `check-kernel-drift.mjs` 默认读 `.devstack/upstream`。
快照由 `scripts/devstack/upstream.ts` 按需拉取（codeload 归档只解 `frontend/src`，
约 14MB 下载 / 13MB 落盘，不需要 git）。是否重拉看 `.snapshot.json` 的 ref 与 digest 比对。

```bash
bun scripts/devstack/upstream.ts          # 手动拉取/校验
bun scripts/devstack/upstream.ts --force  # 强制重下
bun run sync:upstream --ref <sha>              # 重新生成 src/upstream/**
bun run check:kernel                           # 内核区差异
bun run upstream:info                          # 当前版本 + 上游最新 tag
```

## 跨平台

所有脚本是 Node `.mjs`，没有 `.sh` / `.ps1`，三平台同一套命令。
Windows 解压固定调用 `%SystemRoot%\System32\tar.exe`（bsdtar）——Git Bash 里的 GNU tar 会把
`D:\...` 当远程主机，且不支持 zip。

## 脚本结构（scripts/devstack/）

| 文件 | 职责 |
| --- | --- |
| `run.mjs` | 三条启动命令的统一入口：检测 → 并行下载（如需）→ 启动 |
| `index.mjs` | 维护命令：stop / status / reset / clean |
| `paths.mjs` | 路径、端口契约、.env 装载、STACK_SETUP 解析 |
| `registry.mjs` | 组件清单（下载源 / 版本）与本地检测 detectComponents |
| `postgres.mjs` / `redis.mjs` / `backend.mjs` | 各组件的安装 / 启动 / 停止 |
| `frontend.mjs` + `vite-worker.mjs` | Vite 子进程（IPC 优雅停止、端口顺延） |
| `seed-users.mjs` + `seed-data.mjs` | 三个开发账号与 USD 用户全页面数据 |
| `process.mjs` | 受管子进程：日志落盘、就绪探测、优雅停止 + 强杀兜底 |
| `session.mjs` | 会话互斥与远程停止 |
| `progress.mjs` | 任务板渲染（固定几行原地刷新，无第三方依赖） |
| `ports.mjs` | 端口检查 |
| `mirrors.mjs` | 下载源配置 |
| `util.mjs` | 下载 / 解压 / 日志 / ACL / 批处理宿主清理 |
| `run-log.mjs` | 会话日志落盘 |
| `upstream.mjs` | 上游源码快照（与启动流程无关） |

## 重置与排查

- 数据库：`.devstack/postgres-data/`；后端配置与上传：`.devstack/backend/`
- 回到全新状态：`bun run devstack reset`（保留二进制）或 `bun run devstack clean`（全删）
- 固定端口被占：先确认占用者，当前会话可 `bun run devstack stop`
- 重启独立前端：原终端退出重跑，或 `bun run dev:reset`（顺延时 `--port <实际端口>`）
- 初始化失败：看 `.devstack/logs/backend.log`，再 `bun run devstack reset && bun run dev`
  （`reset` 会连 `config.yaml` 一起删，后端才会重新初始化）
