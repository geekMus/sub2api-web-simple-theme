# 结构、分区与权限边界

## 1. 目录结构

```
.
├── index.html                  入口 HTML（Vite 注入公开配置与开发登录态）
├── vite.config.ts              别名 @ → src、dev/preview 代理、分包策略
├── tailwind.config.js          设计令牌的 Tailwind 侧映射
├── env.example                 环境变量样例
├── upstream.lock.json          上游同步锚点：repo / ref / syncedAt / fileCount
├── public/                     原样拷贝的静态资源（logo 等）
├── .devstack/                  自包含开发栈（gitignore）：上游仓库 / PG / Redis / 后端 / 数据
├── scripts/
│   ├── devstack/               开发栈：安装、启停、组件定义（纯 Node，跨平台）
│   ├── sync-upstream.mjs       从 .devstack/upstream 生成 src/upstream/**
│   ├── check-boundaries.mjs    四区 import 方向守卫
│   ├── check-kernel-drift.mjs  内核区漂移 + 补丁登记守卫
│   └── dev/                    本地验证工具（截图、全量巡检、端口清理）
├── docs/                       当前结论型文档（架构 / 设计系统 / 内核补丁 / UI 需求 / 法务）
├── agents/                     本目录：AI 协同手册
└── src/
    ├── upstream/               上游原版 UI（脚本生成，禁止手改）
    ├── theme/                  我们的用户端
    ├── upstream-ext/           对上游页面的少量扩展
    ├── router/ App.vue main.ts 组装层
    └── api/ types/ stores/ i18n/ utils/ composables/ constants/ style.css   内核层
```

## 2. 四区 + 组装区

一个 Vue SPA 只有一套运行时（一个 `main.ts`、一个 router、一个 Pinia、一个 i18n、一个 axios 实例），
所以切分点必须落在 **UI 层**，数据层共用一份。

| 区 | 目录 | 能 import 谁 | 改不改 |
| --- | --- | --- | --- |
| **upstream**（上游 UI 区） | `src/upstream/**` | 只能 import 内核区 | **禁止手改**，由脚本生成 |
| **theme**（主题区） | `src/theme/**` | 只能 import 内核区 | 可改，这是我们的用户端 |
| **ext**（扩展区） | `src/upstream-ext/**` | upstream / theme / kernel 均可 | 可改，给上游页面做扩展 |
| **compose**（组装区） | `src/router/**`、`src/App.vue`、`src/main.ts` | 所有区 | 可改，只做装配 |
| **kernel**（内核区） | `src/{api,types,stores,i18n,utils,composables,constants}/**`、`src/style.css` | 谁都不能引用 upstream / theme | 谨慎，改动必须登记 |

### 禁止的 import 方向

```
theme    ✗→ upstream      主题区不得引用上游区
upstream ✗→ theme         上游区不得引用主题区
kernel   ✗→ upstream/theme 内核必须中立
```

ext 与 compose 不受此限制。守卫脚本按 `@/` 别名与相对路径解析真实文件，**有违规即 exit 1，没有白名单**。

### 路由分布（当前基线）

路由表里 38 条指向 `@/theme/**`（普通用户页）、25 条指向 `@/upstream/**`（管理端与 setup）、
1 条指向 `@/upstream-ext/**`（`AdminModelPlazaView`）。

## 3. 用户不能改的目录

| 路径 | 理由 | 违反后果 |
| --- | --- | --- |
| `src/api/**` | axios 实例、拦截器、token 刷新、错误分类与各资源接口 = 后端契约 | 请求行为/鉴权与线上不一致 |
| `src/types/**` | 后端契约的 TypeScript 映射 | 类型与实际返回脱节，编译"通过"但运行出错 |
| `src/upstream/**` | `scripts/sync-upstream.mjs` 生成，文件头带 `@generated` | 下次同步被覆盖，改动丢失 |
| `src/upstream/views/admin/**`、`components/layout/App*.vue` | 管理端界面冻结，要求与上游逐像素一致 | 管理端出现未授权的视觉变化 |
| `package.json` 依赖版本、`vite.config.ts` 的 proxy/outDir/注入行为 | 构建与联调约定 | 本地能跑、部署跑不起来 |
| `../sub2api/**` | 原版 sub2api 仓库（本地联调后端 + 上游 UI 同步源），只读 | 污染联调环境 |

**需要后端新字段时**：在 `docs/UI-REQUESTS.md` 追加一条（页面、期望字段、用途、现状替代方案、状态），
交给人去对齐。不要在视图里自己拼请求或猜字段。

## 4. 内核区补丁

内核区允许少量**登记过的**本地补丁。每改一次内核文件：

1. 改代码；
2. 在 `docs/KERNEL-PATCHES.md` 表格补一行：文件 / 改动摘要 / 原因；
3. 跑 `node scripts/check-kernel-drift.mjs`，必须 exit 0。

脚本默认在父目录里自动发现原版 sub2api 仓库（优先 `../sub2api`，否则找带 `frontend/src/main.ts`
的兄弟目录；本地克隆目录名不同也能用），也可用 `--source <dir>` 显式指定。
它会把内核区与 `<source>/frontend/src` 的同名目录逐文件比对：
改过但未登记 → exit 1；登记了但当前无差异（陈旧行）→ 也会提示清理。
上游没有、我们新增的内核文件不算补丁，但要在文档里列出。

## 5. 上游同步

```bash
node scripts/sync-upstream.mjs --dry-run          # 先看会变什么
node scripts/sync-upstream.mjs --ref <sha>        # 重新生成 src/upstream/** 并更新 lock
```

同步范围：上游 `frontend/src/{views/admin, views/setup, components, features, assets}` → `src/upstream/`。
生成规则：跳过 `__tests__` 与 `*.spec.ts`/`*.test.ts`；把 `@/components|views|features|assets/` 重写为
`@/upstream/...`；文件头插入 `@generated` 标记；删除上游已不存在的文件。

同步后必须：review 文件级 diff → `pnpm typecheck` → `node scripts/check-boundaries.mjs` →
`node scripts/check-kernel-drift.mjs` → 提交。**不要手工拷贝上游文件进 `src/upstream/**`。**

## 6. 底色与高度口径

用户端有**三层底色**：`html` / `body` / `.st-root`。三者必须是同一个颜色，否则移动端会出现"底部漏出一条颜色不对的横条"。

**已经踩过的坑（2026-11-30）**：`body` 继承 Tailwind 的 `dark:bg-dark-950`（#020617 深蓝），`.st-root` 用 `--st-canvas`（#0b0c10 近黑）。
移动端 `100vh ≠ 100dvh`（地址栏收放），`.st-root` 比 `body` 矮，底部就漏出那层蓝。

规则：

1. `simple-theme.css` 必须保留 `html:has(body .st-root)` 与 `body:has(.st-root)` 的 `background-color: var(--st-canvas)` 兜底，**不要删**。
2. 用户端样式里写 `100vh` 必须同时给出 `100dvh`（同规则覆盖，或 `@supports not (height: 1dvh)` 兜底）。
3. 用户端组件不用 Tailwind 的 `min-h-screen`（它写死 100vh），改用 `.st-root` 或 `100dvh`。
4. 全屏遮罩（`fixed inset-0`）不用 `bg-white` / `bg-gray-50~400` 且无 `dark:bg-*` 覆盖，改用 `--st-*` 令牌。

**组件底色的特殊约定**：`src/theme/components/common/DataTable.vue` 来自上游，内部写的是 Tailwind 调色板
（`dark-900` = `#0f172a` 蓝黑）。它同时被用户端和管理端使用，所以**不能在组件里直接改成 `--st-*`**，
而是在组件内用 `.st-root .dt-surface*` 选择器覆盖：管理端没有 `.st-root` 祖先，自动保持上游原样。
新增这类"两端共用组件"时照此办理。

**主题切换的毛玻璃约束**：切换期间 `freezeTransitions()` 会全局关掉 `backdrop-filter`（否则快照会把品牌光晕
采样放大成绿雾）。关掉后所有半透明面会直接透出背后内容，所以切换的 300ms 里要给它们换实底。
这一步**按 computed style 动态发现**（`data-st-vt-glass` 标记），**不要改回手写选择器清单**——
之前只列了 4 个类，抽屉内的胶囊/用户卡一漏就闪。

由 `scripts/check-theme-surface.mjs` 静态校验，有违规 exit 1。

## 7. 守卫脚本

```bash
node scripts/check-boundaries.mjs          # 人类可读；有越界 exit 1
node scripts/check-boundaries.mjs --json   # 机器可读
node scripts/check-kernel-drift.mjs        # 未登记的内核改动 exit 1
node scripts/check-kernel-drift.mjs --json
```

两个脚本都零依赖（Node 内置模块，Node >= 20），不需要安装依赖。
