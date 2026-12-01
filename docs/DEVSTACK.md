# 自包含开发栈（.devstack）

项目**不依赖开发者电脑上装了什么**。上游仓库、PostgreSQL、Redis、后端二进制、数据库文件，
全部放在项目根目录的 `.devstack/` 下（已 gitignore），首次 `pnpm dev` 自动检测并下载安装。

开发者电脑只需要：**Node >= 20** + **git**。

## 快速开始

```bash
pnpm install
pnpm dev          # 自动安装 .devstack（首次约 350MB）+ 起数据库/Redis/后端/前端
```

打开 http://localhost:3000 。首次启动会自动建好两个账号，**不用注册**，直接登录：

| 角色 | 登录邮箱 | 密码 | 能看到什么 |
| --- | --- | --- | --- |
| **超级管理员** | `admin@local.test` | `admin123456` | 管理控制台 `/admin/**`（上游原版界面） |
| **普通用户** | `user@local.test` | `user123456` | 用户端界面，初始余额 **$100** |

首次初始化完成后终端会打印这两个账号，也可以随时从代码里确认（这里是**唯一权威来源**）：

```bash
# 管理员：backend.mjs 的 DEFAULT_ADMIN；普通用户：seed-users.mjs 的 SEED_USERS
grep -n "STACK_ADMIN_EMAIL\|STACK_ADMIN_PASSWORD" scripts/devstack/backend.mjs
grep -n "STACK_USER_EMAIL\|STACK_USER_PASSWORD\|STACK_USER_BALANCE" scripts/devstack/seed-users.mjs
```

**怎么改账号**：在 `.env` 里设 `STACK_ADMIN_EMAIL` / `STACK_ADMIN_PASSWORD` /
`STACK_USER_EMAIL` / `STACK_USER_PASSWORD` / `STACK_USER_BALANCE`，然后

```bash
pnpm devstack reset   # 清库保留二进制
pnpm dev              # 重新初始化并建账号
```

> ⚠️ 这些变量**只在首次初始化建库时生效**。库已经建好后再改 `.env` 不会改已有账号的密码——
> 必须 `reset` 后重跑。

### 登录不上怎么排查

| 现象 | 原因 / 处理 |
| --- | --- |
| 提示「邮箱或密码错误」 | 大概率是 `.devstack` 是**旧版本初始化**的，账号还是老的。`pnpm devstack reset` 后重跑 `pnpm dev` |
| 登录成功但管理端一直弹「合规确认」 | 合规声明没签。正常情况下 `seed-users.mjs` 会自动代签；手动处理：用管理员登录后在弹窗里点确认 |
| 普通用户不存在 | 首次初始化时 `seed-users.mjs` 可能因管理员登录失败而跳过（终端会有黄色警告）。`pnpm devstack reset` 后重跑 |

> **后端 AUTO_SETUP 本身只建管理员**；普通用户由 `scripts/devstack/seed-users.mjs` 在首次初始化后
> 通过管理接口补建，并**代签本地合规声明**（否则管理接口一律 423，界面会被合规弹窗挡住）。
> 代签只作用于本机 `.devstack` 的数据库，不影响任何线上实例。

## 命令

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 起完整环境：**后端就绪后**再起前端，Ctrl+C 一起停（含正在进行的下载） |
| `pnpm dev:backend` | **只起后端**（PostgreSQL + Redis + 后端），不起前端；适合只想调接口 / 让前端连远程后端 |
| `pnpm dev:frontend` | **只起前端**（等同 `pnpm dev:web`），假定后端已在跑 |
| `pnpm dev:web` | 只起 vite（不经 devstack 脚本） |
| `pnpm devstack install` | 只安装依赖（下载 + 初始化数据库 + 克隆上游） |
| `pnpm devstack start` | 起数据库 / Redis / 后端（不含前端） |
| `pnpm devstack stop` | 停全部服务 |
| `pnpm devstack status` | 看各服务状态 |
| `pnpm devstack reset` | 清空数据库与数据（二进制保留） |
| `pnpm devstack clean` | 删除整个 `.devstack/` |
| `pnpm dev:reset` | 杀端口上的残留进程并重启前端 |

## 目录结构

```
.devstack/
├── manifest.json       安装记录（时间、端口、平台）
├── cache/              下载缓存（zip，可安全删除）
├── upstream/           上游 sub2api 仓库，按 upstream.lock.json 的 ref 检出
├── postgres/           PostgreSQL 二进制（仅系统没装时下载）
├── postgres-data/      数据库集群数据 ← 你的数据在这里
├── redis/              Redis 二进制（仅系统没装时下载）
├── redis-data/         Redis 持久化
├── backend/            后端二进制 + config.yaml + data/
└── logs/               各服务日志
```

## 路径含中文时会发生什么

PostgreSQL 便携版在**安装路径含非 ASCII 字符**时，`initdb` 会在 post-bootstrap 阶段报
`FATAL: invalid byte sequence for encoding "UTF8"`（例如 `新建文件夹` 的 GBK 字节 0xd0 0xc2），
装到一半就失败。这不是 Windows 特有问题，而是路径编码问题。

开发栈**不会自动换目录**：目录永远由项目位置（或 `STACK_DIR`）决定。路径含非 ASCII 字符时
直接拒绝启动并说明原因，不会在别处偷偷装一份：

```
✘ 开发栈目录含非 ASCII 字符，PostgreSQL 无法在该路径初始化，已停止启动：
  D:\Projects\新建文件夹\sub2api-web-simple-theme\.devstack
请把项目移到纯 ASCII 路径（例如 D:\Projects\sub2api-web），或用 STACK_DIR 指定一个纯 ASCII 目录。
```

两种解决方式，二选一：

- 把项目移到纯 ASCII 路径；
- 在 `.env` 里指定一个纯 ASCII 的开发栈目录：

```bash
STACK_DIR=D:/devstack/sub2api-web
```

`pnpm devstack doctor` 会先做路径检查并标出不可用的原因。

## 启动流程与耗时

### 进度条

`pnpm dev` 的启动阶段渲染一个多任务进度条（ANSI，无第三方依赖），
风格参考 bun：小写、对齐、耗时放右列，不堆框线和感叹号。

```
devstack
  ✓ postgres  port 55432  2.9s
  ✓ redis     port 56379  1.6s
  ✓ backend   port 8080  2.9s
  ✓ upstream
  ⠿ frontend  ██████░░░░  warmup 4/5
```

启动完成后进度条收掉，打印一段对齐的地址与账号信息：

```
  ✓ ready in 5.7s

  frontend  http://localhost:3000
  backend   http://127.0.0.1:8080
  postgres  127.0.0.1:55432
  redis     127.0.0.1:56379

  admin     admin@local.test / admin123456
  user      user@local.test  / user123456
```

- 并行任务各占一行，能同时看到谁在跑、谁完成了；
- 下载信息（字节数、速度、换源提示）显示在对应任务行右侧，不单独占行；
- 耗时只在任务结束时显示，进行中不跳变；
- 非 TTY（输出重定向到文件 / CI）自动降级成逐行日志；
- `NO_COLOR=1` 只关颜色，进度条仍在；`STACK_NO_PROGRESS=1` 才彻底关掉进度条。

> 为什么不用 ora / listr2：`scripts/devstack/**` 的前提是**零依赖**，clone 下来在
> `pnpm install` 之前就能跑。进度渲染器只有 ANSI 转义序列，Windows 10+ 终端都支持。

**两个入口共用同一套实现**：`pnpm dev`（start-dev.mjs）和 `pnpm devstack start`（index.mjs）
的安装/启动流程都来自 `lifecycle.mjs`，所以并行度和进度条表现完全一致。
区别只在于起完栈之后：前者继续起 vite 前端并接管 Ctrl+C 收尾，后者打印服务状态后退出。

### 顺序：数据库 → 后端 ∥ 前端

```
安装检测（四件事并行）→ PostgreSQL ∥ Redis → 后端 ∥ 前端
```

**前后端并行**：前端 vite 起来后 `/` 能正常返回 HTML，只有 `/api` 反代需要后端；
首屏渲染本身不依赖后端（配置注入有 2s 超时兜底），所以不必等后端就绪再起前端。

实测进程启动时间（`.devstack` 已装好）：

| 进程 | 时间 | 说明 |
| --- | --- | --- |
| redis-server | 09:58:10 | 与 postgres **同时** |
| postgres | 09:58:10 | 与 redis **同时** |
| sub2api | 09:58:13 | 库就绪后 |
| vite | 与后端重叠 | 并行启动 |

### 首屏预热

vite dev 是按需编译的。首次访问 `/` 时浏览器要发 **180+ 个模块请求**，每个都得等 vite
现场转换——实测首屏要 **4~5 秒**才挂载，而同一进程里第二次访问只要 0.3 秒。

两层预热：

1. `vite.config.ts` 的 `server.warmup.clientFiles`：vite 启动后异步预转换入口链路；
2. `start-dev.mjs` 的 `warmupFrontend()`：等端口就绪后主动请求 `/`、`main.ts`、`App.vue`、
   `style.css`、`router/index.ts`，**全部拿到才提示「前端就绪」**。

实测（预热后打开浏览器）：

| 场景 | 首屏挂载 |
| --- | --- |
| 预热前 | 4966ms |
| 预热后第一次 | **386ms** |
| 预热后第二次 | 128ms |

所以看到「前端就绪」时，打开页面就是秒开。

### 首次启动：安装阶段并行

四件事互不依赖，全部并行：PostgreSQL 下载、Redis 下载、后端二进制下载、上游仓库 clone。
`initdb` 依赖 PG 解压结果，所以 PG 一下载完就立刻初始化，**与另外三个下载继续重叠**。

### 后续启动：跳过多余的 ACL 递归

`prepareStackDir` 原本每次启动都跑 `icacls /T` 递归整个 `.devstack`。装满后有几万个文件，
实测要 **5.8 秒**，而这在每次 `pnpm dev` 都会发生。

现在先做零成本快速检测：只有目录 ACL 里还有 `(I)` 继承标记或 `DENY` 项才需要修，
已经修过的直接跳过。安装检测阶段从 **5834ms 降到 39ms**。

> ACL 修复本身仍然保留：首次创建 `.devstack`、或换了有 `Everyone:(CI)(DENY)(DC)` 策略的机器时，
> 该修还是会修。

## 端口

都用非默认端口，避免和你机器上已有的服务冲突：

| 服务 | 端口 |
| --- | --- |
| 前端 | 3000 |
| 后端 | 8080 |
| PostgreSQL | 55432 |
| Redis | 56379 |

## 四种场景的行为（都已实测）

| 场景 | 行为 |
| --- | --- |
| 用户已装 PostgreSQL / Redis | 仍用 `.devstack/` 自带版本，端口 55432 / 56379；系统服务（5432 / 6379）照常运行，两者互不影响 |
| 用户没装 | 自动下载便携版到 `.devstack/`，无需预装任何数据库 |
| 本来装了、后来卸了 | 无影响——项目从不读系统安装，启动照常 |
| 本来没装、后来装了 | 无影响——项目仍用自己的版本，不会切到系统那份 |

实测证据：系统 PostgreSQL（5432）与项目 PostgreSQL（55432）可同时监听，
系统 Redis（6379）与项目 Redis（56379）同理；项目侧 PG 进程路径始终是
`.devstack/postgres/bin/postgres.exe`。

## 数据库始终用项目自带的一份

**不管你的电脑上有没有装 PostgreSQL / Redis，都只用 `.devstack/` 里的那一份。**

- 端口固定：PostgreSQL **55432**、Redis **56379**，不会碰系统的 5432 / 6379，天然不冲突；
- 版本固定（PostgreSQL 16.9），数据目录与二进制永远匹配，不会出现「系统升级 PG 后起不来」；
- 因此四种情况行为完全一致：装过 / 没装 / 后来装 / 后来卸 —— 都不影响本项目。

> 唯一的例外：macOS / Linux 官方不提供 Redis 预编译包，这两个平台在项目内没有
> `redis-server` 时会退化为使用 `PATH` 里的系统版本（Windows 不受影响）。

## 上游仓库

`scripts/sync-upstream.mjs` 和 `scripts/check-kernel-drift.mjs` 默认读 `.devstack/upstream`，
不再依赖开发者电脑上预先存在的同级目录。也可用 `--source <dir>` 显式指定。

```bash
pnpm sync:upstream --ref <sha>   # 从 .devstack/upstream 重新生成 src/upstream/**
pnpm check:kernel                # 内核区与 .devstack/upstream 的差异
```

## 上游版本与升级

`upstream.lock.json` 记录我们基于哪个上游版本适配：

```json
{
  "repo": "https://github.com/Wei-Shaw/sub2api",
  "ref": "81ce8356d9a289411987bdefeddc9710340d6d52",
  "version": "v0.2.25-49-g81ce8356d",
  "versionBase": "v0.2.25",
  "commitsAhead": 49,
  "commitDate": "2026-11-26T12:06:32+08:00",
  "commitSubject": "Merge pull request #9094 ...",
  "syncedAt": "2026-11-29T17:47:28.874Z",
  "fileCount": 334
}
```

| 字段 | 含义 |
| --- | --- |
| `version` | `git describe --tags --long` 的结果：最近 tag + 之后的提交数 + commit 短 sha |
| `versionBase` / `commitsAhead` | 直接看出「基于哪个 tag、往后第几个提交」 |
| `commitDate` / `commitSubject` | 该 commit 的时间与标题，便于核对 |
| `syncedAt` / `fileCount` | 上次同步时间与生成的文件数 |

查看与升级：

```bash
pnpm upstream:info                          # 当前版本 + 上游最新 tag 对比
pnpm sync:upstream --ref v0.2.26            # 升到某个 tag（或 --ref <sha>）
pnpm check:kernel                           # 内核补丁是否都需要重新登记
```

`sync-upstream` 每次同步都会重新计算并写入这些字段，不需要手工维护。

## 跨平台

所有脚本都是 **Node .mjs**，没有 `.sh` / `.ps1`，Windows / macOS / Linux 用同一套命令。
下载、进程管理、端口检测全部用 Node 内置能力实现；解压调用系统自带的 tar。

Windows 上解压固定调用 `%SystemRoot%\System32\tar.exe`（bsdtar），**不受 PATH 顺序影响**：
在 Git Bash / MSYS 终端里直接执行 `tar` 会命中 Git 自带的 GNU tar，它会把 `D:\...`
当成远程主机而报 `tar: Cannot connect to D: resolve failed`，且不支持 zip。

## 下载加速

首次 `pnpm dev` 要拉 PostgreSQL（约 22MB）、Redis（约 12MB）、后端（约 40MB）并 clone 上游仓库。
默认 **加速站优先、直连兜底**：某个源连不上、卡死或速度太慢都会自动换下一个，全部失败才报错。

| 组件 | 默认下载源顺序 |
| --- | --- |
| PostgreSQL（Maven Central 的 zonky 包） | 阿里云 Maven → 华为云 Maven → Maven Central |
| Redis / 后端二进制 | `github.geekmus.com` → `gh-proxy.com` → `ghfast.top` → 直连 |
| 上游仓库 clone | `gh-proxy.com` → `ghfast.top` → 直连 |

> `github.geekmus.com` 是自建的单文件加速站，只代理 release 资产 / archive / raw / blob，
> **不支持 git 协议**（`/info/refs` 返回 400），所以 clone 上游仓库不能用它。

为什么是「加速站优先」而不是「直连优先」：国内直连 GitHub 常见「连得上但只有几十 KB/s」，
只按「失败才换源」永远轮不到镜像，体验上就是「下载特别慢」。

换源判定（命中任一条即换下一个源）：

- 连不上、返回非 200、重定向过多；
- **卡死**：`STACK_DOWNLOAD_STALL_MS`（默认 20s）内一个字节都没收到。

> **不做速度评判**：慢就慢，不因为「看起来慢」主动换源。之前按平均速度换源会
> 把已经下到一半的连接掐掉重来，反而更慢，也容易误判。

覆盖方式：写在项目根目录的 `.env`，或直接给环境变量。

| 变量 | 作用 | 示例 |
| --- | --- | --- |
| `STACK_MIRROR_GITHUB` | GitHub **文件**加速前缀，逗号分隔，按序尝试 | `https://github.geekmus.com/` |
| `STACK_MIRROR_MAVEN` | Maven 镜像地址 | `https://maven.aliyun.com/repository/public` |
| `STACK_MIRROR_GIT` | 上游仓库 **clone** 的加速前缀（需支持 git 协议） | `https://gh-proxy.com/` |
| `STACK_DOWNLOAD_STALL_MS` | 多久没收到字节算卡死 | `20000` |

给前三个变量填 `off` 表示只用官方直连。`pnpm devstack doctor` 会打印当前生效的下载源。

### Ctrl+C 之后终端为什么不会卡住

Windows 上 `pnpm dev` 的 script 是由 **cmd.exe 通过一个临时 .cmd 批处理**跑的。
用户按 Ctrl+C 时，cmd.exe 和我们的 Node 进程**同时**收到 CTRL_C_EVENT：

- 我们开始优雅停止（停后端 / Redis / PostgreSQL，实测约 **250ms**）；
- cmd.exe 同时在终端上打印 `终止批处理操作吗(Y/N)?` 并**阻塞等待输入**。

结果就是：服务其实已经停干净了，但终端看起来卡死，必须手动按 Y 才回到 shell。

修复：`suppressBatchPrompt()` 在收尾完成、退出之前，顺着父进程链找到承载我们的那个
`cmd.exe` 并结束它——提示还没被读到，进程就没了，终端直接回到 shell。
只结束**最近的 cmd.exe 祖先**（已用 6 个并发 cmd 验证只杀 1 个），不碰用户自己开的其它窗口；
拿不到进程链时安静放弃，功能退化为旧行为，不会让启动失败。

实测：Ctrl+C 后 **1 秒内** cmd 退出、4 个端口全部释放。

### Ctrl+C 会不会停掉下载

会，而且立刻停。`pnpm dev` 收到 SIGINT/SIGTERM 后**第一件事**就是取消进行中的下载：
断开连接、删掉 `.part` 半成品，然后再去停后端 / Redis / PostgreSQL。
安装阶段按一次 Ctrl+C 就干净退出；再按一次直接退（`130`）。
被取消不算错误，下次 `pnpm dev` 会重新下载。

## 数据在哪、怎么重置

- 数据库文件：`.devstack/postgres-data/`
- 后端配置与上传：`.devstack/backend/`
- 想回到全新状态：`pnpm devstack reset`（保留二进制）或 `pnpm devstack clean`（全删）

## 常见问题

**端口被占**：`pnpm devstack stop` 后再起；前端端口冲突用 `pnpm dev:reset`。

**初始化失败**：看 `.devstack/logs/backend.log`，删掉 `.devstack/backend/config.yaml` 和
`.devstack/backend/.installed` 后重跑 `pnpm devstack reset && pnpm dev`。

**想换开发栈目录**：设 `STACK_DIR`（相对项目根或绝对路径），默认 `.devstack`。
