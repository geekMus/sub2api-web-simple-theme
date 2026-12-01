# 自包含开发栈（.devstack）

PostgreSQL、Redis、后端二进制、数据文件全在 `.devstack/`（已 gitignore），首次 `pnpm dev` 自动安装。
开发者电脑只需 **Node 20.19+ 或 22.12+**（不需要 git、不需要预装数据库或后端）。

上游源码（`frontend/src` 快照）**不在安装阶段**：`src/upstream/**` 已入库，跑起来用不到它，
只有 `pnpm sync:upstream` 与 `pnpm check:kernel` 会按需拉取。

## 快速开始

```bash
pnpm install
pnpm dev          # 首次下载约 350MB，之后复用
```

前端默认地址为 http://localhost:3000。若端口顺延，以终端打印的地址为准。首次启动会自动建好两个账号：

| 角色 | 邮箱 | 密码 | 界面 |
| --- | --- | --- | --- |
| 超级管理员 | `admin@local.com` | `pw000000` | 管理端 `/admin/**` |
| 普通用户 | `user@local.com` | `pw000000` | 用户端，余额 $100 |

这三个账号**写死在 `scripts/devstack/seed-users.mjs`**，不读任何环境变量，也不提供覆盖入口。
要换账号就改那个文件，然后 `pnpm devstack reset && pnpm dev`。

登录不上 → 多半是 `.devstack` 是旧版本初始化的，`pnpm devstack reset` 后重跑。

> 后端 AUTO_SETUP 只建管理员；普通用户由 `scripts/devstack/seed-users.mjs` 通过管理接口补建，
> 并代签本地合规声明（否则管理接口 423）。只作用于本机数据库。

## 环境配置

项目只读取根目录的 `.env`，可从 [.env.example](../.env.example) 复制。已设置的进程环境变量优先于文件中的同名值。
文件中的值按字面读取，变量引用请写成具体值。修改后重启开发服务。

## 反代到别人的中转站（本地开发）

前端默认连接本机开发栈后端 `http://localhost:8080`。要调试**别人已经部署好的 sub2api 中转站**，
可以独立启动本地前端，把 API 请求反代给该后端。

### 用法

在根目录 `.env`（不进版本库）写：

```bash
VITE_DEV_PROXY_TARGET=https://别人的中转站域名
```

运行 `pnpm dev:frontend` 或 `pnpm dev:web`。前端开发服务器会把以下路径转到该后端。

| 路径 | 用途 |
| --- | --- |
| `/api/v1/**` | 业务接口（含 WebSocket，见下） |
| `/v1/**` | OpenAI 兼容网关 |
| `/setup/**` | 安装向导 |

其余路径仍由 vite 自己处理，所以前端代码、热更新都不受影响。

### 对方开了 Cloudflare Turnstile 时

Turnstile 的 sitekey 绑定线上域名，`localhost` 渲染不出验证码，登录会被拒。
这时改用已有的登录态直接进控制台：

```bash
# .env（token 等同凭据，不要提交）
VITE_DEV_SESSION_TOKEN=<从线上浏览器 localStorage.auth_token 取的 token>
```

dev server 会把它预置进 `localStorage`（`auth_token` / `auth_user` / `token_expires_at`），
打开页面直接是登录态，真实用户信息随后由 `/auth/me` 覆盖。

实测行为：

- **只对来自本机的请求注入**：Host 是 `192.168.x.x` 这类局域网地址时不注入（返回的 HTML 里没有那段脚本）
- **不污染 `import.meta.env`**：token 只用于本机 HTML 注入，不会随模块下发
- **只在 `vite dev` 生效**：`pnpm build` 的产物里没有这段脚本

不写 `VITE_DEV_SESSION_TOKEN` 就完全不注入，正常走登录流程。

### 反代目标必须可达

目标后端不可达时，请求会由 vite 返回 **500**，不是浏览器的网络错误。排查顺序：

```bash
# 1. 目标本身通不通
curl -I https://别人的中转站域名/api/v1/settings/public

# 2. 经 dev server 通不通（应返回与上一步一致的状态码）
curl -o /dev/null -w '%{http_code}\n' http://localhost:3000/api/v1/settings/public
```

实测对照：把目标后端停掉后，直连后端仍 200，而经 dev server 的同一请求变 500——
说明 500 就是反代目标不可达，不是前端问题。

### 与本地后端的区别

`VITE_DEV_PROXY_TARGET` 只影响 dev / preview server 的转发目标，**不影响构建产物**。
`pnpm build` 出来的静态站点默认走相对路径 `/api/v1`，由部署时的反代决定去向。

## 安装向导模式（`pnpm dev:setup`）

默认 `pnpm dev` 用 `AUTO_SETUP` 自动建表并写入 `admin@local.com` / `user@local.com`，
方便直接登录调试。想验证**真实首次安装流程**时用：

```bash
pnpm devstack reset     # 清掉 config.yaml / .installed / 数据库，回到未初始化状态
pnpm dev:setup
```

1. 先启动 PostgreSQL、Redis 和后端。后端在未初始化时进入安装模式，启动时清除继承的
   `AUTO_SETUP`、`ADMIN_EMAIL`、`ADMIN_PASSWORD`，由你在向导里创建管理员。普通用户需自行创建。
2. 打印向导地址，等待你完成安装。等待期间终端切换到运行日志，可查看后端实时输出。
3. 检测到 `.installed` 后，再次显示进度并重启后端进入正常模式。`pnpm dev:setup` 随后启动前端，
   `pnpm devstack start --setup` 继续在前台运行后端栈。

> 为什么需要第 3 步：`/setup/install` 结尾调用的 `sysutil.RestartServiceAsync()`
> 只在 systemd（Linux）下真的退出重启；Windows / macOS 上只打一行日志，进程仍停在
> setup server（没有 `/api/v1`），前端会全 404。所以由 devstack 代劳：停 → 等端口释放 → 正常模式重启。

**向导必须从后端端口打开**：`http://127.0.0.1:8080/setup`。页面和 `/assets/**`
都由后端内嵌前端提供；走 vite 的 3000 端口会因为 `/assets` 没有代理而白屏。

填表时用项目自带的数据库与缓存：

| 项 | 值 |
| --- | --- |
| PostgreSQL | `127.0.0.1:55432`，用户 / 密码 / 库 `sub2api` / `sub2api` / `postgres` |
| Redis | `127.0.0.1:56379`，无密码，db `0` |
| SSL 模式 | `disable` |

管理员账号由你自己填，devstack 不参与。

## 三个组件是什么

| 组件 | 内容 | 为什么这样 |
| --- | --- | --- |
| PostgreSQL | zonky 便携包（约 22MB），解压到 `.devstack/postgres` | 免安装、版本固定、使用开发端口 `55432` |
| Redis | Windows 便携版（约 12MB），macOS / Linux 用系统 `redis-server` | 使用开发端口 `56379` |
| 后端 | **Go 预编译二进制**（压缩包约 39MB，解压后约 125MB） | 见下 |

**后端为什么不从源码编译**：上游后端是 **Go 项目**（`go.mod` 声明 Go 1.27.4，211 个模块依赖，
1497 个 .go 文件约 5.9 万行）。编译需要 Go 工具链 + 拉 211 个模块 + 几分钟构建，
而下载预编译二进制只要几秒。开发栈的目标是「有 Node 和 git 就能跑」，所以选下载。

> 注意：`.devstack/upstream/` 里的 `backend/` 只是**源码**，供 `sync-upstream.mjs` 与
> `check-kernel-drift.mjs` 读取；实际运行的是 `.devstack/backend/sub2api.exe`。

## 命令

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 在前台运行 PostgreSQL、Redis、后端与前端 |
| `pnpm dev:setup` | 在前台启动后端栈，完成 `/setup` 后重启后端并启动前端 |
| `pnpm dev:backend` | 在前台运行 PostgreSQL、Redis 与后端 |
| `pnpm dev:frontend` 或 `pnpm dev:web` | 在前台独立运行前端，启动无须后端 |
| `pnpm dev:reset [--port <端口>]` | 请求停止匹配端口的本项目独立前端会话，再以前台模式启动独立前端 |
| `pnpm devstack install` | 下载 PostgreSQL、Redis 及后端，初始化数据库 |
| `pnpm devstack start` 或 `pnpm devstack:start` | 等同 `pnpm dev:backend` |
| `pnpm devstack start --setup` | 在前台运行后端栈的安装向导模式，完成后重启后端 |
| `pnpm devstack start --no-backend` | 在前台只运行 PostgreSQL 与 Redis |
| `pnpm devstack stop` 或 `pnpm devstack:stop` | 向当前开发栈的运行会话请求停止 |
| `pnpm devstack status` | 看服务状态 |
| `pnpm devstack doctor` | 诊断：会复用还是下载 |
| `pnpm devstack reset` | 清空数据库与数据（二进制保留） |
| `pnpm devstack clean` | 删除整个 `.devstack/` |

## 目录

```
.devstack/
├── manifest.json       安装记录
├── cache/              下载缓存（可安全删除）
├── upstream/           上游 sub2api 仓库
├── postgres/            PostgreSQL 二进制
├── postgres-data/       数据库数据 ← 你的数据在这
├── redis/              Redis 二进制
├── redis-data/         Redis 持久化
├── backend/            后端二进制 + config.yaml + data/
└── logs/               启动会话日志与服务日志
```

## 启动输出与日志

启动时，交互终端显示当前模式的任务进度：每个组件占一行，spinner 与下载进度条在同一行上原地刷新，全部完成后收掉再打印地址。非交互终端（重定向到文件、CI）逐行输出。进度渲染由 `listr2` 负责，`scripts/devstack/**` 不再手写 ANSI 光标控制。
服务就绪后，终端打印实际访问地址，再显示运行日志。安装向导等待期间也会显示运行日志。
`NO_COLOR=1` 关闭颜色，`STACK_NO_PROGRESS=1` 改为逐行输出。

### 运行日志显示哪些服务

默认**只显示前端日志**，且不加前缀——开发时最常看的是 vite 的编译结果、HMR 与报错，后端日志刷屏会盖住它们。数据库、缓存、后端的输出仍然完整写入 `.devstack/logs/`。

需要同时看后端日志时加参数：

```bash
pnpm dev --backend-logs      # 或 --verbose
```

此时所有服务的日志都会显示，并带 `[前端]` / `[后端]` / `[数据库]` / `[缓存]` 前缀区分来源。

日志默认写入 `.devstack/logs/`。配置了 `STACK_DIR` 时，日志在该目录下的 `logs/` 中。

| 文件名 | 内容 |
| --- | --- |
| `dev-start.log` | 最近一次完整环境或后端栈会话的输出 |
| `dev-frontend-<PID>.log` | 独立前端会话的输出，按进程 ID 单独保存 |
| `postgres.log`、`redis.log`、`backend.log` | 各服务的原始日志 |

## 启动流程

- **后端栈**先检查安装，再启动 PostgreSQL 和 Redis，最后启动后端。所需组件并行下载，
  上游源码按需另行拉取。完整环境等后端就绪后启动 Vite。
- **独立前端**启动 Vite 即可提供页面，连接后端的请求取决于代理目标是否可达。
- **首屏预热**：vite dev 按需编译，首次访问要转换 180+ 个模块（实测 4~5s，二次访问仅 0.3s）。
  两层预热：`vite.config.ts` 的 `server.warmup.clientFiles`，加上 `start-dev.mjs` 主动请求
  `/`、`main.ts`、`App.vue`、`style.css`、`router/index.ts`，全部拿到才提示就绪。实测首屏 **4966ms → 386ms**。
- **ACL 快速检测**：`prepareStackDir` 原本每次 `icacls /T` 递归几万文件（5.8s），
  现在只看目录自身有无 `(I)` 继承标记或 `DENY` 项，已修过的直接跳过（5834ms → 39ms）。

## 端口

| 服务 | 端口 | 占用时的行为 |
| --- | --- | --- |
| 前端 | `VITE_DEV_PORT`，默认 `3000` | 依次尝试下一端口，以启动输出为准 |
| 后端 | `8080` | 启动失败 |
| PostgreSQL | `55432` | 启动失败 |
| Redis | `56379` | 启动失败 |

后端栈所需的固定端口已被占用时，命令会报告冲突。外部进程和旧会话留下的进程都会继续运行，
开发栈不会接管它们。仍在运行的本项目后端栈可在原终端按 `Ctrl+C`，或使用 `pnpm devstack stop`。
旧版留下的游离进程需手动确认并关闭。独立前端可在这些端口有冲突时照常启动。

**始终用项目自带版本**，不碰系统的 5432 / 6379。装过 / 没装 / 后来装 / 后来卸，行为一致。
唯一例外：macOS / Linux 官方无 Redis 预编译包，项目内没有 `redis-server` 时退化用系统版本。

## 路径含非 ASCII 字符

PostgreSQL 便携版在非 ASCII 路径下 `initdb` 会报 `FATAL: invalid byte sequence for encoding "UTF8"`。
开发栈**不会自动换目录**，直接拒绝启动并说明原因。

两种解决：把项目移到纯 ASCII 路径，或在 `.env` 设 `STACK_DIR=D:/devstack/sub2api-web`。
`pnpm devstack doctor` 会做路径检查。

## 下载加速

默认**加速站优先、直连兜底**（国内直连 GitHub 常见「连得上但几十 KB/s」，只按失败换源永远轮不到镜像）。

| 组件 | 顺序 |
| --- | --- |
| PostgreSQL | 阿里云 Maven → 华为云 Maven → Maven Central |
| Redis / 后端 | `github.geekmus.com` → `gh-proxy.com` → `ghfast.top` → 直连 |
| 上游源码归档 | 同 GitHub 文件（`github.geekmus.com` → `gh-proxy.com` → `ghfast.top` → 直连） |

> `github.geekmus.com` 只代理单文件（release / archive / raw / blob），**不支持 git 协议**。
> 上游源码改用 codeload 归档后不再需要 git 协议，自建站因此也能用上了。

换源条件：连不上、非 200、重定向过多、或 `STACK_DOWNLOAD_STALL_MS`（默认 20s）内一个字节都没收到。
**不做速度评判**——按平均速度换源会把下到一半的连接掐掉重来，反而更慢。

| 变量 | 作用 |
| --- | --- |
| `STACK_MIRROR_GITHUB` | GitHub 文件加速前缀，逗号分隔 |
| `STACK_MIRROR_MAVEN` | Maven 镜像 |
| `STACK_MIRROR_GIT` | 解析 ref 时的 `git ls-remote` 加速前缀（需支持 git 协议） |
| `STACK_DOWNLOAD_STALL_MS` | 多久没收到字节算卡死 |

填 `off` 表示只用官方直连。`pnpm devstack doctor` 打印当前生效的源。

## Ctrl+C

在启动、等待安装向导或运行期间按 `Ctrl+C`，命令会取消正在进行的下载，关闭本次会话启动的
服务。其他会话和外部服务继续运行。在 Windows 交互终端中，退出无需回复 `终止批处理操作吗(Y/N)?`。

收到停止请求后终端**立刻恢复可用**，之后才逐个停掉服务（停 PostgreSQL / Redis / 后端 / Vite
可能需要十几秒）。如果收尾卡住，再按一次 `Ctrl+C` 直接强制退出（退出码 130），不留后台进程。

停止信号只走标准信号（`SIGINT` / `SIGTERM` / `SIGHUP`，Windows 额外加 `SIGBREAK`），
**不会把终端切进 raw 模式**——早期版本用 `setRawMode(true)` 自己解析 Ctrl+C 字节，会让终端
在收尾期间保持 raw 状态，Git Bash (mintty) 下这个状态跨进程残留，导致之后新开的 shell
收不到键盘输入。现在仅对 mintty 这类可能不发 `SIGINT` 的终端保留字节兜底，但不改终端模式。

也可在另一个终端运行 `pnpm devstack stop`，向当前开发栈的后端会话请求关闭。该会话内的前端
随会话退出，独立前端会话继续运行。

## 上游源码快照

`scripts/sync-upstream.mjs` 与 `check-kernel-drift.mjs` 默认读 `.devstack/upstream`，也可 `--source <dir>`。
快照由 `scripts/devstack/upstream.mjs` 按需拉取，**不是 git clone**：按 `upstream.lock.json` 的 ref
下载 codeload 归档，只解出 `frontend/src`（约 14MB 下载 / 13MB 落盘）。

| 方式 | 落盘 | 耗时 | 依赖 |
| --- | --- | --- | --- |
| `git clone --filter=blob:none` + fetch + checkout | 106MB | ~9s | git + 支持 git 协议的镜像 |
| codeload 归档只解 `frontend/src` | 13MB | ~1.5s | 无 |

内容与同一个 commit 的 git 检出逐字节相同（同一棵树）。是否要重拉不看 git，看快照目录里的
`.snapshot.json`（`repo` / `ref` / `fileCount` / `digest`）：ref 与 lock 一致、且 digest 校验通过就复用。
这既是「有没有变」的比对机制，也省掉了每次启动的 `git fetch`。

```bash
node scripts/devstack/upstream.mjs          # 手动拉取/校验（缺失或不一致才真的下载）
node scripts/devstack/upstream.mjs --force  # 强制重下
```

```bash
pnpm sync:upstream --ref <sha>   # 重新生成 src/upstream/**
pnpm check:kernel                # 内核区差异
pnpm upstream:info               # 当前版本 + 上游最新 tag
```

`upstream.lock.json` 记录 `repo` / `ref` / `version`（`<tag>-<领先提交数>-g<短sha>`）/ `versionBase` /
`commitsAhead` / `commitDate` / `syncedAt` / `fileCount`，同步时自动写入。版本信息来自 GitHub API，
不再需要 `git describe`。

`pnpm upstream:info` 用 GitHub API 查最新 release tag 与落后提交数（未认证 60 次/小时，手动命令足够），
API 不可用时退回 `git ls-remote`。

## 跨平台

所有脚本是 Node `.mjs`，没有 `.sh` / `.ps1`，三平台同一套命令。
Windows 解压固定调用 `%SystemRoot%\System32\tar.exe`（bsdtar）——Git Bash 里的 GNU tar 会把
`D:\...` 当远程主机，且不支持 zip。

## 重置与排查

- 数据库：`.devstack/postgres-data/`；后端配置与上传：`.devstack/backend/`
- 回到全新状态：`pnpm devstack reset`（保留二进制）或 `pnpm devstack clean`（全删）
- 固定端口被占时，先确认占用者。当前开发栈可从原终端退出，也可用 `pnpm devstack stop` 请求关闭。
- 要重启独立前端时，可在原终端退出后重跑，或用 `pnpm dev:reset`。该命令默认查找
  `VITE_DEV_PORT`（默认 `3000`）上的独立前端会话。若前端已顺延，用 `pnpm dev:reset --port <端口>`
  指定启动时打印的实际端口。外部进程继续运行，前端启动时会顺延端口。
- 初始化失败：看 `.devstack/logs/backend.log`，再 `pnpm devstack reset && pnpm dev`
  （`reset` 会连 `config.yaml` 一起删，后端才会重新初始化）
