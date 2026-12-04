# 自包含开发栈（.devstack）

PostgreSQL、Redis、后端二进制、数据文件全在 `.devstack/`（已 gitignore），首次 `bun run dev` 自动安装。

Windows 下，开发栈用 `huge_pages=off` 启动 PostgreSQL，避免普通终端创建大页共享内存时遇到错误 1314。此参数仅用于项目自带的本地 PostgreSQL。
安装 **Bun 1.3+**。需要启动前端时，还需 PATH 中有支持直接运行 TypeScript 的 **Node.js 22.18+**（如 Node.js 24 LTS）。数据库和后端使用开发栈提供的组件。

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
4. **启动**：PostgreSQL、Redis、Mock 上游并行 → 后端（首次初始化自动预置三个开发账号）。
   前端不依赖后端栈，从第一阶段就并行启动，vite 预热与数据库初始化重叠。

## 快速开始

```bash
bun install
bun run dev          # 首次下载缺失的组件，之后复用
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
- 向导必须从**后端端口**打开：http://127.0.0.1:8891/setup（页面和 `/assets/**` 由后端内嵌前端提供，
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

首次需要自定义配置时，把 [.env.example](../.env.example) 复制为项目根目录的 `.env`，再取消所需项目的注释。已有 `.env` 时可逐项合并。所有配置均可选。

项目的 dotenv 加载器只显式读取根目录的 `.env`。Vite 关闭了自身的多文件加载与自动公开变量功能。已进入进程环境的同名变量优先，包括由终端、CI 或 Bun 预加载的变量。配置值按字面读取，请填写实际值。开发服务器和预览需要重新启动才能读取配置，构建到浏览器里的值需要重新构建。

### Vite 和浏览器

| 变量 | 默认行为 | 生效范围 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | 同源 `/api/v1` | 浏览器业务请求。可用相对路径或带 `/api/v1` 的完整 URL。改变生产环境的浏览器请求地址需要重建产物。 |
| `VITE_DEV_PROXY_TARGET` | `http://127.0.0.1:8891`（`bun dev` 自动注入，无需配置） | 开发和预览的代理目标。填后端源地址，供 `/api`、`/v1`、`/setup` 转发。开发时也用于读取公开站点配置；`bun dev` 会注入实际后端端口，预览与直接运行 Vite 使用同一默认值。 |
| `VITE_USAGE_LOOKBACK_DAYS` | `7` | 使用记录可选择的历史范围，以浏览器本地自然日计并含今天，填写正整数。开发服务需重启，生产产物需重新构建。 |
| `VITE_WS_BASE_URL` | 从 API 地址推导网关源地址 | 运维实时 QPS WebSocket 的可选主机和端口，例如 `gateway.example.com:8443`。协议由页面的 HTTP 或 HTTPS 推导，路径由前端拼接。 |
| `VITE_DEV_SESSION_TOKEN` | 留空，正常登录 | 仅 Vite 开发服务器为本机请求注入已有会话。请求的来源地址和 Host 均须为回环地址。 |
| `VITE_LOCAL_AGENT_IMPORT` | 关闭 | 设为 `1` 并重启开发服务器，启用本地直写导入服务；关闭或线上部署时，密钥页仍显示导入入口，但改为生成配置文件。

前端通过 `VITE_*` 读取公开配置。开发会话系列 `VITE_DEV_SESSION_*` 被排除在浏览器变量映射之外，其中实际读取的是 `VITE_DEV_SESSION_TOKEN`。会话凭据应放在本地 `.env` 或进程环境，示例留空。

### 开发栈、终端与截图

| 变量 | 默认行为 | 说明 |
| --- | --- | --- |
| `STACK_SETUP` | 关闭 | `1`、`true`、`yes`、`on` 在后端尚未初始化时启用安装向导，大小写不敏感。 |
| `DEVSTACK_VITE_RUNTIME` | 由 Bun 启动时使用 PATH 中的 `node` | 覆盖 Vite 子进程可执行文件，可填路径或命令名。若开发栈入口直接用 Node 执行，则默认沿用当前可执行文件。 |
| `STACK_DEBUG` | 关闭 | 非空即开启启动和退出诊断，包括填 `0`。关闭时删除或留空。 |
| `STACK_NO_PROGRESS` | 交互终端原地刷新，非交互终端逐行输出 | 设为 `1` 时，交互终端也逐行显示任务状态。 |
| `NO_COLOR` | 运行时和终端自动决定 | 设为 `1` 可在开发栈关闭彩色输出。需要在运行时启动前生效，直接用 Node 时在命令环境中设置。 |
| `STACK_NO_COLOR` | 关闭 | 设为 `1` 时连 `ui.ts` 自己的着色也关掉（和 `NO_COLOR` 叠加生效）。 |
| `STACK_ASCII` | 关闭 | 设为 `1` 时任务板图标不用 emoji，退回 `○ ◐ ✓ ✕` 几何符号。 |
| `EDGE_PATH` | `C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe` | 截图脚本 `shot.ts` 和 `shot-session.ts` 读取进程环境。用 Node 直接运行时先导出该变量。全量巡检 `verify.ts` 使用内置路径。 |

下载镜像和停滞阈值见下方「下载源」。开发栈端口由 `scripts/devstack/paths.ts` 定义，前端起始端口可通过 `--port` 指定。接入教程里生成的客户端变量应配置在对应的客户端运行环境里。

## 本地联调后端

要连接已部署的 Sub2API 后端，在根目录的 `.env` 中设置：

```dotenv
VITE_DEV_PROXY_TARGET=https://gateway.example.com
```

运行 `bun run dev:web`。保持浏览器 API 地址为默认的同源 `/api/v1`，开发服务器会把 `/api`、`/v1` 和 `/setup` 转发到该后端，其中 `/api` 支持 WebSocket。`bun run preview` 也使用这些代理规则。

联调已有会话时，可以另设 `VITE_DEV_SESSION_TOKEN`。Vite 开发服务器会在满足本机请求条件时把会话写入浏览器的 `localStorage`。预览和生产构建均无会话注入。

密钥页的「导入到 Agent」入口始终显示，按环境能力自动选择写入通道。**浏览器直写**（首选，零下载）：支持 File System Access 的 Chrome / Edge 让用户选择一次**用户主目录**（`C:\Users\<用户名>`），前端按相对路径定位 `~/.workbuddy/models.json`、`~/.zcode/v2/provider_config.json`、`~/.dsh/profiles/*/cordis.patch.yml`，句柄存进 IndexedDB，三个目标之后都免选择；写入是「读现有配置 → 合并 → 写回」，WorkBuddy 按模型 ID 去重、ZCode 合并 providerRules 与模型规则、DSH 在 `providers` 下插入或替换 `beichen-api` 块，原配置始终保留。**本地助手**：浏览器不支持或用户需要 ZCode 备份时，页面探测 `127.0.0.1:17890`，未运行则提供单文件助手下载（`beichen-agent.cmd`，双击启动、关闭窗口即停止），助手只监听回环地址，ZCode 写入前把原文件备份为 `.bak-时间戳`。**本地直写**：启用 `VITE_LOCAL_AGENT_IMPORT` 后通过 `localhost` 或回环 IP 打开开发服务器，Vite 中间件直接写入。**Magpie**：始终通过 `magpie://import` 协议唤起客户端确认，不依赖任何本地服务。Claude 专用分组仅提供 Magpie。含凭据的 DeepSeek Harness 凭据文件不生成明文备份。

四个客户端均使用中转站提供的模型 ID。WorkBuddy 的 `id` 和 `name` 都使用该 ID。用同一密钥重新导入时，所选模型的旧版记录会替换为原始 ID。同名模型已绑定其他接口或密钥时，导入会提示冲突并保留原配置。

DeepSeek Harness 44+ 使用 `~/.dsh/profiles/<profile>/cordis.patch.yml`，凭据以引用形式写入同目录的 `.credentials.yaml`；旧版继续使用 `~/.dsh/settings.yaml`。`DSH_HOME` 可覆盖配置目录，`DSH_INSTALL_DIR` 可指定程序目录，否则自动探测多盘符、多版本的常见安装位置。导入会按模型补全视觉输入与推理档位等能力。配置使用 YAML 文档节点更新，保留其他配置和注释，无法识别的结构停止写入；ZCode 仅接受兼容的配置结构与 schemaVersion 1。导入结果分别提示配置已保存、已发起启动或已打开待确认窗口，启动失败不会伪报导入完成。

排查连通性时，分别请求后端和前端的公开配置接口。前端使用启动日志中显示的实际端口。

```bash
curl -fsS https://gateway.example.com/api/v1/settings/public
curl -fsS http://localhost:3000/api/v1/settings/public
```

独立构建产物的浏览器请求地址由 `VITE_API_BASE_URL` 决定。同源部署通常使用默认值，并由部署服务器转发。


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

启动时先打一行横幅，然后是固定几行任务进度：每个任务左侧是它的**阶段 emoji**、右侧是实时耗时；
下载行换成 Bun 同款的 🚚 加进度条与速度。全部完成后整块收掉，换成带框的地址表。

图标全部取自 Bun 包管理器（`ProgressStrings.rs`）的同一套语义：

| 场景 | 图标 |
| --- | --- |
| 等待 | `⚪` |
| 环境检测（运行中） | `🔍` |
| 下载（运行中） | `🚚` + 进度条 |
| 安装 / 初始化 | `📦` |
| 启动服务（运行中） | `🔧` |
| 前端（运行中） | `🌐` |
| 完成 | `🟢` |
| 失败 | `🔴` |
| 跳过 | `➖` |

运行中不换字形（Bun 自己也没有逐行 spinner），进度由右侧耗时与下载进度条体现。

列要对齐，有两条硬约束：

1. **只用 emoji，不混文本符号**：`✔ ✖ ◍` 是「东亚歧义宽度」，同一个码点在不同终端占 1 列还是
   2 列不一定，和 emoji 混排时标题列必然错位。
2. **只用默认 emoji 呈现的码点**（Unicode `Emoji_Presentation=Yes`）：`⚙️`（U+2699 + U+FE0F）、
   `➡️`（U+27A1 + U+FE0F）本质是文本符号，部分终端按 1 列渲染，那一行会比别的行左移一格。

`ui.ts` 在模块加载时自检：图标含 `U+FE0F`、码点不在 emoji 呈现区间、或显示宽度不是 2，直接抛错。

```
  📦 sub2api-web-simple-theme
    bun dev  ·  按 Ctrl+C 停止

  🔍 环境检测    检查端口与路径
  🚚 下载 PostgreSQL  ████████░░░░░░░░░░  42%  9.2 / 22.0MB · 1.4MB/s
  ⚪ Redis
  ⚪ 后端

  🟢 就绪  ·  耗时 5.1s
  ╭──────────────────────────────────────────╮
  │ 前端        http://localhost:3000        │
  │ 后端        http://127.0.0.1:8891        │
  │ PostgreSQL  127.0.0.1:55432              │
  │ Redis       127.0.0.1:56379              │
  │ 日志        .devstack\logs\dev-start.log │
  │ 停止        Ctrl+C                       │
  ╰──────────────────────────────────────────╯
```

非交互终端（重定向、CI）自动降级：不原地刷新、不画框，逐行输出状态变化；
`STACK_NO_PROGRESS=1` 让交互终端也逐行输出，`STACK_ASCII=1` 退回几何符号图标，
`NO_COLOR=1` / `STACK_NO_COLOR=1` 关闭颜色。
渲染由 `scripts/devstack/progress.ts` 实现（不依赖进度库）；图标、颜色、进度条、横幅与地址框
都集中在 `scripts/devstack/ui.ts`，换样式只改那一个文件。

默认**只显示前端日志**且不加前缀（vite 的编译 / HMR / 报错最常看）；其余服务输出完整写入日志文件。
需要同时看后端日志时：`bun run dev --backend-logs`（或 `--verbose`），所有服务日志带
`[前端]` / `[后端]` / `[PostgreSQL]` / `[Redis]` / `[Mock 上游]` 前缀——和任务板里的名字是同一套。

| 文件（.devstack/logs/） | 内容 |
| --- | --- |
| `dev-start.log` | 最近一次完整环境或后端栈会话的输出 |
| `dev-frontend-<PID>.log` | 独立前端会话的输出 |
| `postgres.log`、`redis.log`、`backend.log` | 各服务的原始日志 |

### 首屏预热

Vite 使用 `server.warmup.clientFiles` 预编译首屏文件。启动脚本在端口就绪后主动请求关键模块，并在任务板报告预热结果。

## 端口

| 服务 | 端口 | 占用时的行为 |
| --- | --- | --- |
| 前端 | `3000` | 依次尝试下一端口，以启动输出为准 |
| 后端 | `8891` | 启动失败 |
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

默认从官方源下载。PostgreSQL 使用 Maven Central，Windows Redis、后端二进制和上游源码归档使用 GitHub。
加速站在 [.env.example](../.env.example) 里给了示例，取消对应注释即可启用。
每项**只能配 1 个** HTTP(S) 地址（配多个会直接报错）；留空或写 `off` 使用官方源。

| 变量 | 默认值 | 行为 |
| --- | --- | --- |
| `STACK_MIRROR_GITHUB` | 留空 | GitHub 加速前缀（示例值见 `.env.example`）。生效时先试「前缀 + 原始 URL」，失败再走官方。 |
| `STACK_MIRROR_MAVEN` | 留空 | Maven 仓库地址，路径结构与 Central 一致（示例值见 `.env.example`）。先试镜像，失败再走 Maven Central。 |
| `STACK_MIRROR_GIT` | 留空 | 预留项，当前下载链路使用归档，`status` 可显示此设置。 |
| `STACK_DOWNLOAD_STALL_MS` | `60000` | 连续未收到字节的毫秒阈值，适用于等待响应及接收正文。 |

连接失败、HTTP 状态非 200 或下载超过停滞阈值时，有下一候选源就继续尝试。`bun run devstack status` 可查看镜像配置。

## Ctrl+C

在启动、等待安装向导或运行期间按 `Ctrl+C`，命令会取消正在进行的下载，关闭本次会话启动的服务。
其他会话和外部服务继续运行。Windows 交互终端中退出无需回复 `终止批处理操作吗(Y/N)?`。

收到停止请求后终端**立刻恢复可用**，之后才逐个停服务（可能要十几秒）。收尾卡住时再按一次
`Ctrl+C` 直接强制退出（退出码 130）；另有 20s 看门狗兜底。停止信号只走标准信号
（`SIGINT` / `SIGTERM` / `SIGHUP`，Windows 加 `SIGBREAK`），**绝不碰 stdin / raw 模式**。

也可在另一个终端 `bun run devstack stop`。该会话内的前端随会话退出，独立前端会话继续运行。

## 上游源码快照

`scripts/sync-upstream.ts` 与 `check-kernel-drift.ts` 默认读 `.devstack/upstream`。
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

开发栈启动器和维护脚本由 Bun 执行，前端 Vite 子进程默认由 Node.js 执行。全部维护脚本都是 TypeScript，由 Bun 直接执行（无需编译步骤）。
Windows 解压固定调用 `%SystemRoot%\System32\tar.exe`（bsdtar）——Git Bash 里的 GNU tar 会把
`D:\...` 当远程主机，且不支持 zip。

## 脚本结构（scripts/devstack/）

| 文件 | 职责 |
| --- | --- |
| `run.ts` | 三条启动命令的统一入口：检测 → 并行下载（如需）→ 启动 |
| `index.ts` | 维护命令：stop / status / reset / clean |
| `paths.ts` | 路径、端口契约、.env 装载、STACK_SETUP 解析 |
| `registry.ts` | 组件清单（下载源 / 版本）与本地检测 detectComponents |
| `postgres.ts` / `redis.ts` / `backend.ts` | 各组件的安装 / 启动 / 停止 |
| `frontend.ts` + `vite-worker.ts` | Vite 子进程（IPC 优雅停止、端口顺延） |
| `seed-users.ts` + `seed-data.ts` | 三个开发账号与 USD 用户全页面数据 |
| `process.ts` | 受管子进程：日志落盘、就绪探测、优雅停止 + 强杀兜底 |
| `session.ts` | 会话互斥与远程停止 |
| `ui.ts` | 终端视觉词汇：图标、颜色、进度条、横幅、地址框（换样式只改这里） |
| `progress.ts` | 任务板编排与渲染（固定几行原地刷新，无第三方依赖） |
| `ports.ts` | 端口检查 |
| `mirrors.ts` | 下载源配置 |
| `util.ts` | 下载 / 解压 / 日志 / ACL / 批处理宿主清理 |
| `run-log.ts` | 会话日志落盘 |
| `upstream.ts` | 上游源码快照（与启动流程无关） |

## 重置与排查

- 数据库：`.devstack/postgres-data/`；后端配置与上传：`.devstack/backend/`
- 回到全新状态：`bun run devstack reset`（保留二进制）或 `bun run devstack clean`（全删）
- 固定端口被占：先确认占用者，当前会话可 `bun run devstack stop`
- 重启独立前端：原终端退出重跑，或 `bun run dev:reset`（顺延时 `--port <实际端口>`）
- 初始化失败：看 `.devstack/logs/backend.log`，再 `bun run devstack reset && bun run dev`
  （`reset` 会连 `config.yaml` 一起删，后端才会重新初始化）
