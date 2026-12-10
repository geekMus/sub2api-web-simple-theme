# 自包含开发栈（.devstack）

开发栈把 PostgreSQL、Redis、后端二进制、数据与日志放在项目内 `.devstack/`（已 gitignore），首次启动时自动准备；始终使用项目自带版本，不占用系统默认数据库端口。

需要 **Bun 1.3+**；启动前端还需要 PATH 中有 **Node.js 22.18+**。上游源码快照不在安装阶段拉取，只有同步/内核检查按需下载。

## 启动

| 命令 | 作用 |
| --- | --- |
| `bun run dev` | 前端：标准 Vite dev server，代理到后端 |
| `bun run dev:demo` | 前端 + **浏览器内存演示数据**（见 [DEMO.md](./DEMO.md)），不需要任何后端 |
| `bun run server` | 后端栈：PostgreSQL、Redis、后端 |

前后端分开启动，各占一个终端。命令都在当前终端前台运行，`Ctrl+C` 停止本次会话启动的服务。

> `dev:demo` 不下载、不启动任何后端组件，纯前端进程；日志里的
> 「无法获取公开配置，将回退到 API 调用」是预期现象（演示数据在浏览器内存里，不需要后端配置）。

## 地址与端口

| 服务 | 地址 / 端口 |
| --- | --- |
| 前端 | http://localhost:3000（被占用时顺延，以启动输出为准） |
| 后端 | http://127.0.0.1:8891 |
| PostgreSQL | 127.0.0.1:55432 |
| Redis | 127.0.0.1:56379 |
| 模型上游（本地桩） | 127.0.0.1:18080 |

固定端口被占用时启动失败，不接管已有进程。用 `bun run devstack:stop` 停止本项目的开发栈会话。

## 开发账号

首次初始化自动创建：

| 角色 | 邮箱 | 密码 | 说明 |
| --- | --- | --- | --- |
| 超级管理员 | `admin@local.com` | `pw000000` | 管理端 |
| 普通用户 | `user@local.com` | `pw000000` | 用户端，余额 $100 |
| USD 演示用户 | `usd@local.com` | `pw000000` | 用户端，余额 $888，页面有演示数据 |

账号定义在 `scripts/devstack/seed-users.ts` 与 `scripts/devstack/seed-data.ts`。修改后执行：

```bash
bun run devstack:reset
bun run server
```

## 安装向导（不自动建号）

在 `.env` 设置 `STACK_SETUP=1`，清空并重新初始化：

```bash
bun run devstack:reset
bun run server
```

后端首次启动时进入安装向导，不创建任何账号。向导必须从后端端口打开：http://127.0.0.1:8891/setup。数据库参数：

| 项 | 值 |
| --- | --- |
| PostgreSQL | `127.0.0.1:55432`，用户/密码/库：`sub2api/sub2api/postgres` |
| Redis | `127.0.0.1:56379`，无密码，db 0 |
| SSL | `disable` |

完成后后端切回正常模式，管理员由向导创建。

## 环境配置

复制 [.env.example](../.env.example) 为根目录 `.env`。只读取根目录 `.env`；进程环境中已有的同名变量优先。修改开发/预览配置后重启；进入浏览器构建的值需要重新构建。

| 变量 | 默认 | 作用 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | 同源 `/api/v1` | 浏览器业务请求地址 |
| `VITE_DEV_PROXY_TARGET` | 本地后端 `http://127.0.0.1:8891` | 开发/预览的 `/api`、`/v1`、`/setup` 代理目标 |
| `VITE_USAGE_LOOKBACK_DAYS` | `7` | 使用记录可选历史窗口（自然日，含今天） |
| `VITE_WS_BASE_URL` | 从 API 地址推导 | 运维实时 QPS WebSocket 主机 |
| `VITE_DEV_SESSION_TOKEN` | 空 | 仅开发服务器为本机请求注入已有会话 |
| `STACK_SETUP` | 关 | 后端未初始化时启用安装向导 |
| `STACK_DEBUG` | 关 | 开发栈启动/退出诊断 |
| `STACK_MIRROR_GITHUB` / `STACK_MIRROR_MAVEN` | 官方源 | 下载加速前缀；每项只配一个地址，且必须是 `https://`（镜像内容会解压执行） |

## 连接已部署后端

```dotenv
VITE_DEV_PROXY_TARGET=https://gateway.example.com
```

运行 `bun run dev`。同源 `/api/v1` 保持不变；需要已有会话时另设 `VITE_DEV_SESSION_TOKEN`。

## 维护

| 命令 | 说明 |
| --- | --- |
| `bun run devstack:status` | 服务状态、组件检测和下载源 |
| `bun run devstack:stop` | 优雅停止当前开发栈会话 |
| `bun run devstack:reset` | 清空数据库与后端数据，保留二进制 |
| `bun run devstack:clean` | 删除整个 `.devstack/` |

## 目录

```text
.devstack/
├── postgres/ postgres-data/   数据库二进制与数据
├── redis/ redis-data/         缓存二进制与持久化
├── backend/                   后端二进制、config.yaml、上传文件
├── upstream/                  上游源码快照（按需）
├── cache/                     下载缓存
├── logs/                      会话与各服务日志
└── manifest.json              安装记录
```

日志文件：

- `dev-start.log`：完整开发栈会话
- `dev-frontend-<PID>.log`：前端启动日志
- `postgres.log`、`redis.log`、`backend.log`：各服务原始日志

默认只显示前端日志；加 `--backend-logs` 同时输出所有服务日志。

## 上游源码快照

`src/upstream/**` 已入库，日常开发不需要上游源码。同步和内核检查会读取 `.devstack/upstream`：

```bash
bun scripts/devstack/upstream.ts          # 拉取/校验快照
bun run sync:upstream --ref <tag|sha>     # 重新生成 src/upstream/**
bun run check:kernel                      # 检查内核漂移
bun run upstream:info                     # 当前版本与上游最新 tag
```

## 排查

- 登录失败或数据库结构过期：`bun run devstack:reset && bun run dev`。
- 初始化失败：查看 `.devstack/logs/backend.log`，重置后重跑。
- 路径含非 ASCII 字符时 PostgreSQL 便携版无法初始化，请把项目移到纯 ASCII 路径。
- 端口冲突：先确认占用进程，再用 `bun run devstack:stop` 停止本项目会话。

## 演示数据

首次启动会为 **USD 演示用户**（`usd@local.com`）铺设一批真实用量：

| 维度 | 规模 |
| --- | --- |
| 分组 | 3 个（演示-OpenAI 分组 / -高级 / -轻量） |
| 模型 | 9 个（含推理模型与 embedding 模型） |
| 端点 | 3 个（`/v1/chat/completions`、`/v1/responses`、`/v1/embeddings`） |
| 累计请求 | 每次启动补一轮，约 60+ 次 |

用法是按 `scripts/devstack/seed-data.ts` 里的 `USAGE_PLAN` 打**真实网关调用**：
请求经网关转发到 `scripts/devstack/mock-upstream.ts`，后端据此记录用量并计费。
所以分布图、Token 统计、费用都是真实计算出来的，不是伪造记录。

`mock-upstream.ts` **只替代「上游模型厂商」这一层**（本该发给 OpenAI / Anthropic 的请求在本地应答），
其余全部是真的：真实后端、真实 PostgreSQL / Redis、真实网关鉴权与计费，用量记录真实写库。
它存在的理由是管理端没有「写入用量日志」的接口，演示数据只能由真实调用产生。

想重置数据：`bun run devstack:reset && bun run server`。
