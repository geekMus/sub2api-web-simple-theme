# 开发

从零到能改代码，按顺序做这几步。**动手前必读 [AGENTS.md](../AGENTS.md)（硬规则）与 [agents/README.md](../agents/README.md)（工作流）。**

---

## 1. 环境

| 需要 | 版本 | 用途 |
| --- | --- | --- |
| Bun | **1.3+** | 包管理与脚本运行时 |
| Node.js | **22.18+**（在 PATH 里） | Vite 运行环境 |

```bash
git clone git@github.com:geekMus/sub2api-web-simple-theme.git
cd sub2api-web-simple-theme
bun install
bun run dev      # 终端 1：前端
bun run serve    # 终端 2：后端栈
```

前后端是两个独立命令，各开一个终端。首次 `bun run serve` 会自动下载开发栈组件
（PostgreSQL、Redis、后端二进制）并创建开发账号，细节见 [DEVSTACK.md](./DEVSTACK.md)。

不想起后端、只看界面时用 `bun run dev:demo`。

---

## 2. 命令

### 启动

前后端分开启动，各占一个终端：

| 命令 | 作用 |
| --- | --- |
| `bun run dev` | 前端：标准 Vite dev server（localhost:3000），代理到后端 |
| `bun run dev:demo` | 前端 + 浏览器内存演示数据，**不需要后端** |
| `bun run serve` | 后端栈：PostgreSQL + Redis + 后端（127.0.0.1:8891） |

`dev` 是原生 `vite` 命令，热更新、插件、配置全部走 Vite 标准链路，没有任何自定义包装。
代理目标由 `vite.config.ts` 兜底为 `http://127.0.0.1:8891`（即 `server` 的后端端口），
需要指向别处时在 `.env` 设 `VITE_DEV_PROXY_TARGET`。

`server` 未启动时 `dev` 仍可运行，只是接口请求会失败。

dev server **不做类型检查**：原先由 `vite-plugin-checker` 在启动时跑一遍 `vue-tsc`
（实测约 24s CPU，与首屏编译抢核），现已移除。类型错误以提交前的 `bun run typecheck` 为准，
需要即时反馈时看编辑器的 Volar 提示。

端口被占用时前端自动顺延，以启动输出为准；固定端口（后端 8891）被占用则直接失败。
详见 [DEVSTACK.md](./DEVSTACK.md#地址与端口)。

### 开发栈维护

| 命令 | 作用 |
| --- | --- |
| `bun run devstack` | 子命令入口（等同 `devstack --help`） |
| `bun run devstack:status` | 服务状态、组件检测、下载源 |
| `bun run devstack:stop` | 优雅停止当前会话 |
| `bun run devstack:reset` | 清空数据库与后端数据，保留二进制 |
| `bun run devstack:clean` | 删除整个 `.devstack/` |

### 上游同步

| 命令 | 作用 |
| --- | --- |
| `bun run sync:upstream` | 同步上游源码，重新生成 `src/upstream/**` |
| `bun run upstream:info` | 查看当前适配的上游版本与是否有更新 |

### 构建

| 命令 | 作用 |
| --- | --- |
| `bun run build` | 归属同步 + 类型检查 + 构建到 `dist/` |
| `bun run preview` | 预览 `dist/` 并代理 API |

### 验证工具

| 命令 | 作用 |
| --- | --- |
| `bun scripts/dev/assert-layout.ts` | 布局断言（溢出、列数、尺寸、可见性），输出一行 JSON |
| `bun scripts/dev/verify.ts` | 多路由多断点巡检，报告溢出与 console 错误 |
| `bun scripts/dev/visual-diff.ts` | 视觉基线比对，只报告变化的页面组合 |
| `bun scripts/dev/shot.ts` | 无头浏览器截图，支持 `--clip` 与 `--max-width` |
| `bun scripts/dev/montage.ts` | 多张截图拼成网格图 |
| `bun run a11y` | 可访问性扫描 |
| `bun run size:report` | 构建产物体积报告 |

用法见 [agents/verify.md](../agents/verify.md)。

### 编辑器（VSCode）

仓库自带 `.vscode/settings.json` 与 `extensions.json`，打开项目时会提示安装推荐插件：

| 插件 | 作用 |
| --- | --- |
| `bradlc.vscode-tailwindcss` | Tailwind 语法与补全；**缺了它 `@tailwind` 会报 Unknown at rule** |
| `vue.volar` | Vue 3 语言支持 |
| `dbaeumer.vscode-eslint` | 与 `bun run lint:check` 同一套规则 |
| `editorconfig.editorconfig` | 按 `.editorconfig` 统一缩进与换行 |

`settings.json` 关掉了内置的 `css.validate`：`@tailwind` / `@apply` / `@layer` 是 Tailwind 的
自定义 at-rule，不是标准 CSS，内置语言服务不认识它们，必然报 `Unknown at rule`。
关掉之后由 Tailwind 插件接管校验，既能消除误报，又不影响真正的 CSS 报错。

个人配置放 `.vscode/settings.local.json` 或其它文件，`.gitignore` 只放行
`settings.json` / `extensions.json` / `launch.json` 这三个共享文件。

---

## 3. 提交前必须过闸门

至少两条：

```bash
bun run lint:check
bun run typecheck
```

按改动类型追加：

| 命令 | 何时运行 |
| --- | --- |
| `bun run check:boundaries` | 改 import 路径或跨区引用 |
| `bun run check:kernel` | 改内核区文件 |
| `bun run check:surface` | 改用户端样式或高度口径 |
| `bun run check:scrollbars` | 改滚动条相关样式 |
| `bun run check:i18n` | 改文案或语言包 |
| `bun run check:deps` | 增删依赖（空置依赖报错） |
| `bun run check:workflows` | 改 `.github/workflows/**`（action 版本） |
| `bun run attribution:check` | 改包名、许可证、上游锁文件 |
| `bun run typecheck:scripts` | 只改 `scripts/**` 时可替代全量 typecheck |

本项目**不写单元测试**，不要引入测试框架。CI（`.github/workflows/quality-checks.yml`）在 push 到 `dev` 与 PR 时跑全部闸门。

---

## 4. 目录与边界

```text
src/
├── upstream/      上游原版 UI（脚本生成，禁止手改）
├── theme/         用户端界面（本项目的核心）
├── upstream-ext/  上游页面扩展
├── api/ types/ stores/ i18n/ utils/ composables/ constants/   内核层
├── router/        路由装配
├── App.vue main.ts
└── style.css
```

**一句话**：theme 不碰 upstream，upstream 不碰 theme，kernel 两边都不碰，组装层可引用所有区。
完整分区表与守卫脚本见 [agents/structure.md](../agents/structure.md)，改 import 前必读。

| 状态 | 路径 |
| --- | --- |
| **只读** | `src/api/**`、`src/types/**`、`src/upstream/**`、管理端 `AppLayout`/`AppSidebar`/`AppHeader` |
| **可改** | `src/theme/**`、`src/upstream-ext/**`、`src/router/**`、`src/stores/**`、`src/i18n/**`、`src/style.css`、`docs/**`、`agents/**` |
| **别动** | `package.json` 依赖版本、`vite.config.ts` 的 `server.proxy`/`build.outDir`/`injectPublicSettings`、构建产物 |

`src/types/**` 只允许补「后端已提供、且在 [UI-REQUESTS.md](./UI-REQUESTS.md) 登记过」的字段。
需要后端没给的字段时去登记，不要自己拼请求或猜字段。

---

## 5. 改哪里

常见改动落到哪个文件，查 [agents/tasks.md](../agents/tasks.md)。几个高频场景：

| 想做的事 | 落点 |
| --- | --- |
| 改用户端页面 | `src/theme/views/**` |
| 改外壳 / 导航 / 侧栏 | `src/theme/components/**` |
| 改设计令牌、组件类 | [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md) + `src/theme/styles/**` |
| 新增路由 | `src/router/index.ts`（只动路由与 meta） |
| 改文案 | `src/i18n/**`（只增 key，中英都要加） |
| 扩展上游页面 | `src/upstream-ext/**` |
| 改接口调用 | **不改** `src/api/**`，改用 store 或登记 [UI-REQUESTS.md](./UI-REQUESTS.md) |

用量明细、API 密钥和我的订单在没有用户端分页偏好时默认每页 10 条。用户端分页组件把手动选择保存到独立的浏览器偏好，不读取或覆盖管理端使用的通用分页记录。

---

## 6. 提交与分支

| 分支 | 用途 |
| --- | --- |
| `main` | 稳定分支，只接受来自 `dev` 的 PR，合入即发版 |
| `dev` | 日常开发主线 |
| `feat/xxx`、`fix/xxx`、`docs/xxx` | 从 `dev` 切出，PR 目标 `dev` |

- **日常开发在 `dev`**，不要直接提交 `main`。
- 一个提交只做一件事，按文件范围分组；提交信息 `type(scope): 中文描述`。
- 改行为要同步改文档，放同一个提交。
- 不提交构建产物、`.tmp-shots/` 截图、临时脚本。
- 每次开发完成后必须提交，不要留一堆未提交改动。

完整规则见 [AGENTS.md](../AGENTS.md) 第 6 节与 [CONTRIBUTING.md](../CONTRIBUTING.md)。

---

## 7. 构建与发版

```bash
bun run build      # 产物 dist/
```

版本号是「**上游版本 + 日期**」：`0.2.28-2026.12.08` 表示基于上游 sub2api `v0.2.28`，2026-12-08 发布；
同一天再发顺延为 `0.2.28-2026.12.08.1`，开发构建为 `0.2.28-2026.12.08+dev`。

| 项 | 说明 |
| --- | --- |
| 发版触发 | 合入 `main` 后由 `.github/workflows/release.yml` 自动执行；提交标题带 `[no-release]` 只构建不发版 |
| 产物 | 打包源码、打包 `dist`、`version.json` |
| 版本解析优先级 | `APP_VERSION` 环境变量 → 根目录 `VERSION` → 最近 git tag → 上游版本 + 今天 + dev（`scripts/lib/version.ts`） |
| 更新说明 | `scripts/release-notes.mjs` 按类型分组；本地预览 `node scripts/release-notes.mjs --version <版本> --dry-run` |
| 归属信息 | `bun run attribution:sync` 从 `package.json`、`NOTICE`、`upstream.lock.json` 生成，不要手改生成物 |

部署到生产见 [DEPLOY.md](./DEPLOY.md)。

---

## 专题文档

架构、设计系统、性能、依赖、契约登记、合规文本，以及协作规范，
统一索引在 [docs/README.md](./README.md)，不在本文重复维护。

常用的几个直达：

| 文档 | 内容 |
| --- | --- |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | 架构、五区分层、启动链路、数据流、路由分组 |
| [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md) | 设计令牌、`.st-*` 组件类、交互组件 |
| [DEVSTACK.md](./DEVSTACK.md) | 开发栈：端口、账号、环境变量、日志、维护 |
