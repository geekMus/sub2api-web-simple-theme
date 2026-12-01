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

打开 http://localhost:3000 ，首次启动自动建好两个账号：

| 角色 | 邮箱 | 密码 | 界面 |
| --- | --- | --- | --- |
| 超级管理员 | `admin@local.test` | `admin123456` | 管理端 `/admin/**` |
| 普通用户 | `user@local.test` | `user123456` | 用户端，余额 $100 |

改账号：在 `.env` 设 `STACK_ADMIN_EMAIL` / `STACK_ADMIN_PASSWORD` / `STACK_USER_EMAIL` /
`STACK_USER_PASSWORD` / `STACK_USER_BALANCE`，然后 `pnpm devstack reset && pnpm dev`。
**只在首次建库时生效**，改已有库不生效。

登录不上 → 多半是 `.devstack` 是旧版本初始化的，`pnpm devstack reset` 后重跑。

> 后端 AUTO_SETUP 只建管理员；普通用户由 `scripts/devstack/seed-users.mjs` 通过管理接口补建，
> 并代签本地合规声明（否则管理接口 423）。只作用于本机数据库。

## 环境配置

项目只读取根目录的 `.env`，可从 [.env.example](../.env.example) 复制。已设置的进程环境变量优先于文件中的同名值。
文件中的值按字面读取，变量引用请写成具体值。修改后重启开发服务。

## 反代到别人的中转站（本地开发）

默认 `pnpm dev` 连本机 devstack 后端（`http://localhost:8080`）。有时需要在本地前端
上调试**别人已经部署好的 sub2api 中转站**——这时不用起本地后端，把 `/api` 反代过去即可。

### 用法

在根目录 `.env`（不进版本库）写：

```bash
VITE_DEV_PROXY_TARGET=https://别人的中转站域名
```

然后正常 `pnpm dev`。dev server 会把下面三条路径转到该后端：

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
VITE_DEV_SESSION_USER={"id":1,"username":"你","email":"你@example.com","role":"admin"}
VITE_DEV_SESSION_TTL_HOURS=400          # 可选，默认 400 小时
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

默认 `pnpm dev` 用 `AUTO_SETUP` 自动建表并写入 `admin@local.test` / `user@local.test`，
方便直接登录调试。想验证**真实首次安装流程**时用：

```bash
pnpm devstack reset     # 清掉 config.yaml / .installed / 数据库，回到未初始化状态
pnpm dev:setup
```

这个模式做三件事：

1. 启动后端时**不带** `AUTO_SETUP` / `ADMIN_EMAIL` / `ADMIN_PASSWORD`（也清掉外部 shell 里的残留），
   后端因此停在 setup server，只暴露 `/setup/*`；
2. 打印向导地址并等你填完，**不预置任何账号**（普通用户也不会建）；
3. 检测到 `.installed` 出现后，**替后端重启到正常模式**。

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

> 端口被占用时会自动顺延，启动输出里打印的才是实际端口，照着它填。
| SSL 模式 | `disable` |

管理员账号由你自己填，devstack 不参与。

## 三个组件是什么

| 组件 | 内容 | 为什么这样 |
| --- | --- | --- |
| PostgreSQL | zonky 便携包（约 22MB），解压到 `.devstack/postgres` | 免安装、版本固定、端口 55432 不冲突 |
| Redis | Windows 便携版（约 12MB）；macOS / Linux 用系统 `redis-server` | 同上 |
| 后端 | **Go 预编译二进制**（压缩包约 39MB，解压后约 125MB） | 见下 |

**后端为什么不从源码编译**：上游后端是 **Go 项目**（`go.mod` 声明 Go 1.27.4，211 个模块依赖，
1497 个 .go 文件约 5.9 万行）。编译需要 Go 工具链 + 拉 211 个模块 + 几分钟构建，
而下载预编译二进制只要几秒。开发栈的目标是「有 Node 和 git 就能跑」，所以选下载。

> 注意：`.devstack/upstream/` 里的 `backend/` 只是**源码**，供 `sync-upstream.mjs` 与
> `check-kernel-drift.mjs` 读取；实际运行的是 `.devstack/backend/sub2api.exe`。

## 命令

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 完整环境：后端与前端并行，Ctrl+C 一起停（含下载） |
| `pnpm dev:setup` | 安装向导模式：**不创建任何账号**，先自己在 `/setup` 走一遍初始化 |
| `pnpm dev:backend` | 只起 PostgreSQL + Redis + 后端 |
| `pnpm dev:frontend` | 只起前端（等同 `pnpm dev:web`） |
| `pnpm dev:reset` | 按端口清残留进程后重启前端 |
| `pnpm devstack install` | 只安装（下载 PG / Redis / 后端 + 初始化数据库） |
| `pnpm devstack start` | 起数据库 / Redis / 后端（不含前端） |
| `pnpm devstack stop` | 停全部服务 |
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
└── logs/               各服务日志 + dev-start.log
```

## 启动输出

启动阶段是 bun 风格的多任务进度条（ANSI，零依赖）：

```
devstack
  ✓ postgres  port 55432  2.9s
  ✓ redis     port 56379  1.6s
  ✓ backend   port 8080  2.9s
  ✓ upstream
  ⠿ frontend  ██████░░░░  warmup 4/5
```

完成后进度条收掉，打印对齐的地址与账号，之后 vite 输出（地址、HMR、报错）原样透传：

```
  ✓ ready in 5.7s

  frontend  http://localhost:3000
  backend   http://127.0.0.1:8080
  postgres  127.0.0.1:55432
  redis     127.0.0.1:56379

  admin     admin@local.test / admin123456
  user      user@local.test  / user123456
```

- 下载信息（字节数、速度、换源）显示在任务行右侧，不单独占行；
- 耗时只在任务结束时显示；
- 非 TTY（重定向到文件）降级成逐行日志；
- `NO_COLOR=1` 只关颜色；`STACK_NO_PROGRESS=1` 关掉进度条。

本次启动的完整输出写在 `.devstack/logs/dev-start.log`，**每次启动覆盖**，不会无限增长。

## 启动流程

```
安装检测（四件事并行）→ PostgreSQL ∥ Redis → 后端 ∥ 前端
```

- **安装阶段并行**：PG 下载、Redis 下载、后端下载同时进行；PG 解压完立刻 `initdb`，
  与另外两个下载继续重叠。上游源码不参与（按需拉取）。
- **前后端并行**：前端 vite 起来后 `/` 就能返回 HTML，只有 `/api` 需要后端，首屏不依赖后端
  （配置注入有 2s 超时兜底）。
- **首屏预热**：vite dev 按需编译，首次访问要转换 180+ 个模块（实测 4~5s，二次访问仅 0.3s）。
  两层预热：`vite.config.ts` 的 `server.warmup.clientFiles`，加上 `start-dev.mjs` 主动请求
  `/`、`main.ts`、`App.vue`、`style.css`、`router/index.ts`，全部拿到才提示就绪。实测首屏 **4966ms → 386ms**。
- **ACL 快速检测**：`prepareStackDir` 原本每次 `icacls /T` 递归几万文件（5.8s），
  现在只看目录自身有无 `(I)` 继承标记或 `DENY` 项，已修过的直接跳过（5834ms → 39ms）。

## 端口

首选端口如下；**被别的程序占用时自动顺延**，不需要手动改配置。

| 服务 | 首选 | 说明 |
| --- | --- | --- |
| 前端 | 3000 | 被占就 3001、3002… |
| 后端 | 8080 | 同上 |
| PostgreSQL | 55432 | 同上 |
| Redis | 56379 | 同上 |

启动前 `scripts/devstack/ports.mjs` 统一解析一次，结果写进 `.devstack/ports.json`：

- 端口空着 → 直接用；
- 被**我们自己的**上次实例占着（PG 看 `pg_ctl status`、Redis 发 `PING`、后端探 `/health`）→ 复用，不换；
- 被**别人的程序**占着 → 往后 +1 找空位，并在日志里说明「端口 X 被占用，改用 Y」。

解析结果会缓存到 `ports.json`，下次启动沿用同一组端口，不会每次漂。想重新挑端口：
`pnpm devstack reset` 或 `clean`（会连 `ports.json` 一起删）。

后端 `config.yaml` 里记着数据库 / 缓存 / 自身端口，端口顺延后启动前会自动同步那三行
（`syncConfigPorts()`），保证配置和实际监听一致——否则后端会去连旧端口。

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

**不会卡住**。Windows 上 pnpm 的 script 由 cmd.exe 通过临时 .cmd 批处理跑，按 Ctrl+C 时
cmd 会打印 `终止批处理操作吗(Y/N)?` 并阻塞等待输入，而服务其实早已停完（约 250ms）。

`suppressBatchPrompt()` 在收尾完成、退出前，顺着父进程链找到最近的 cmd.exe 并结束它。
只杀最近的那个祖先（实测 6 个并发 cmd 只杀 1 个），拿不到进程链时安静放弃。

**会立刻停掉下载**：收到 SIGINT 后第一件事就是断开连接、删 `.part`，然后再停服务。
再按一次直接退（130）。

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
- 端口被占：`pnpm devstack stop`；前端冲突用 `pnpm dev:reset`
- 初始化失败：看 `.devstack/logs/backend.log`，再 `pnpm devstack reset && pnpm dev`
  （`reset` 会连 `config.yaml` 一起删，后端才会重新初始化）
