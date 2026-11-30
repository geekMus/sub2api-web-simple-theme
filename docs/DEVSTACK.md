# 自包含开发栈（.devstack）

项目**不依赖开发者电脑上装了什么**。上游仓库、PostgreSQL、Redis、后端二进制、数据库文件，
全部放在项目根目录的 `.devstack/` 下（已 gitignore），首次 `pnpm dev` 自动检测并下载安装。

开发者电脑只需要：**Node >= 20** + **git**。

## 快速开始

```bash
pnpm install
pnpm dev          # 自动安装 .devstack（首次约 350MB）+ 起数据库/Redis/后端/前端
```

打开 http://localhost:3000 ，用默认管理员登录：

| 账号 | 密码 |
| --- | --- |
| `admin@local.test` | `admin123456` |

可用 `.env` 里的 `STACK_ADMIN_EMAIL` / `STACK_ADMIN_PASSWORD` 覆盖（**只在首次初始化生效**）。

## 命令

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 起完整环境（栈 + 前端），Ctrl+C 一起停 |
| `pnpm dev:web` | 只起前端（假定后端已在跑） |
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

## 端口

都用非默认端口，避免和你机器上已有的服务冲突：

| 服务 | 端口 |
| --- | --- |
| 前端 | 3000 |
| 后端 | 8080 |
| PostgreSQL | 55432 |
| Redis | 56379 |

## 优先复用系统已装的 PostgreSQL / Redis

如果系统里已经装了 PostgreSQL 或 Redis，**不会重复下载**，直接复用二进制，只把数据文件落在
`.devstack/` 里。检测顺序：

1. 环境变量 `STACK_PG_BIN` / `STACK_REDIS_BIN`（指定 bin 目录）
2. `PATH` 里的 `postgres` / `redis-server`
3. 常见安装位置（Windows 的 `C:\Program Files\PostgreSQL\*`、macOS 的 Homebrew、Linux 的 `/usr/lib/postgresql/*`）

都找不到才下载便携版到 `.devstack/`。

## 上游仓库

`scripts/sync-upstream.mjs` 和 `scripts/check-kernel-drift.mjs` 默认读 `.devstack/upstream`，
不再依赖开发者电脑上预先存在的同级目录。也可用 `--source <dir>` 显式指定。

```bash
pnpm sync:upstream --ref <sha>   # 从 .devstack/upstream 重新生成 src/upstream/**
pnpm check:kernel                # 内核区与 .devstack/upstream 的差异
```

## 跨平台

所有脚本都是 **Node .mjs**，没有 `.sh` / `.ps1`，Windows / macOS / Linux 用同一套命令。
解压、下载、进程管理、端口检测全部用 Node 内置能力实现。

## 数据在哪、怎么重置

- 数据库文件：`.devstack/postgres-data/`
- 后端配置与上传：`.devstack/backend/`
- 想回到全新状态：`pnpm devstack reset`（保留二进制）或 `pnpm devstack clean`（全删）

## 常见问题

**端口被占**：`pnpm devstack stop` 后再起；前端端口冲突用 `pnpm dev:reset`。

**初始化失败**：看 `.devstack/logs/backend.log`，删掉 `.devstack/backend/config.yaml` 和
`.devstack/backend/.installed` 后重跑 `pnpm devstack reset && pnpm dev`。

**想用自己的 PostgreSQL**：设 `STACK_PG_BIN` 指向它的 `bin` 目录，数据仍会落在 `.devstack/postgres-data/`。
