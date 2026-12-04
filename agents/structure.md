# 结构、分区与边界

## 1. 目录

```
.
├── index.html                  入口 HTML（Vite 注入公开配置）
├── vite.config.ts              别名 @ → src、dev/preview 代理、分包
├── tailwind.config.js          设计令牌的 Tailwind 映射
├── .env.example                环境变量样例（复制为 .env）
├── upstream.lock.json          上游同步锚点
├── public/                     静态资源
├── .devstack/                  自包含开发栈（gitignore）
│                               bun run dev 自动建号；.env 设 STACK_SETUP=1 走安装向导、不建号
├── scripts/
│   ├── devstack/               开发栈：安装、启停、进度、日志、上游源码快照
│   ├── sync-upstream.ts       生成 src/upstream/**
│   ├── check-boundaries.ts    四区 import 守卫
│   ├── check-kernel-drift.ts  内核补丁登记守卫
│   ├── check-theme-surface.ts 底色与高度口径守卫
│   └── dev/                    截图、巡检、端口清理
├── docs/ agents/               文档
└── src/                        见第 2 节
```

## 2. 四区 + 组装区

一个 Vue SPA 只有一套运行时，切分点落在 **UI 层**，数据层共用。

| 区 | 目录 | 能 import 谁 | 可否改 |
| --- | --- | --- | --- |
| upstream | `src/upstream/**` | 只能 import 内核 | 禁止手改（脚本生成） |
| theme | `src/theme/**` | 只能 import 内核 | 可改，我们的用户端 |
| ext | `src/upstream-ext/**` | upstream / theme / kernel | 可改（管理端模型广场、充值中心支付页面等） |
| compose | `src/router/**`、`App.vue`、`main.ts` | 所有区 | 可改，只做装配 |
| kernel | `src/{api,types,stores,i18n,utils,composables,constants}/**`、`src/style.css` | 不能引用 upstream / theme | 谨慎，改动必须登记 |

禁止方向：

```
theme    ✗→ upstream
upstream ✗→ theme
kernel   ✗→ upstream / theme
```

ext 与 compose 不受限。守卫脚本按 `@/` 别名与相对路径解析真实文件，有违规即 exit 1，无白名单。

## 3. 只读目录

| 路径 | 理由 |
| --- | --- |
| `src/api/**` | 后端契约：请求层与错误分类 |
| `src/types/**` | 后端契约的类型映射 |
| `src/upstream/**` | 脚本生成，手改会被覆盖 |
| `src/upstream/views/admin/**`、`components/layout/App*.vue` | 管理端冻结 |
| `package.json` 依赖版本、`vite.config.ts` 的 proxy/outDir/注入 | 构建与联调约定 |
| `../sub2api/**` | 原版后端，只读 |

需要后端新字段：在 `docs/UI-REQUESTS.md` 追加一条，不要自己拼请求或猜字段。

## 4. 内核补丁

内核区允许**登记过的**本地改动。每改一次：

1. 改代码；
2. 在 `docs/KERNEL-PATCHES.md` 补一行（文件 / 改动摘要 / 原因）；
3. 跑 `bun scripts/check-kernel-drift.ts`，必须 exit 0。

脚本自动发现父目录里的原版 sub2api 仓库（优先 `../sub2api`），也可用 `--source <dir>` 指定。
未登记的改动 → exit 1；登记了但无差异的陈旧行也会提示清理。上游没有、我们新增的内核文件不算补丁，
但要在文档里列出。

## 5. 上游同步

```bash
bun scripts/sync-upstream.ts --dry-run     # 先看会变什么
bun scripts/sync-upstream.ts --ref <sha>   # 重新生成并更新 lock
```

范围：上游 `frontend/src/{views/admin, views/setup, components, features, assets}` → `src/upstream/`。
规则：跳过 `__tests__` 与 `*.spec.ts`/`*.test.ts`；把 `@/components|views|features|assets/` 重写为
`@/upstream/...`；文件头插入 `@generated`；删除上游已不存在的文件。

同步后必须：review diff → `bun run typecheck` → `check-boundaries` → `check-kernel-drift` → 提交。
**不要手工拷贝上游文件进 `src/upstream/**`。**

## 6. 底色与高度口径

用户端有三层底色：`html` / `body` / `.st-root`，三者必须同色，否则移动端底部会漏出一条异色横条。

规则：

1. `simple-theme.css` 必须保留 `html:has(body .st-root)` 与 `body:has(.st-root)` 的
   `background-color: var(--st-canvas)` 兜底，**不要删**。
2. 写 `100vh` 必须同时给 `100dvh`（同规则覆盖或 `@supports not (height: 1dvh)` 兜底）。
3. 用户端组件不用 Tailwind 的 `min-h-screen`（写死 100vh），改用 `.st-root` 或 `100dvh`。
4. 全屏遮罩（`fixed inset-0`）不用无 `dark:bg-*` 覆盖的 `bg-white`/`bg-gray-*`，改用 `--st-*`。

**两端共用组件**（如 `DataTable.vue`）：内部用 Tailwind 调色板，不能在组件里改成 `--st-*`；
在组件内用 `.st-root .dt-surface*` 选择器覆盖——管理端没有 `.st-root` 祖先，自动保持上游原样。

**主题切换的毛玻璃**：明暗快照捕获期间 `freezeGlass()` 按 computed style 动态发现带 `backdrop-filter` 的元素和伪元素（`data-st-vt-glass` 及其 before/after 标记），临时用实底替代模糊，结束后清理标记。
**不要改回手写选择器清单**。

由 `scripts/check-theme-surface.ts` 静态校验，有违规 exit 1。

## 7. 守卫脚本

```bash
bun scripts/check-boundaries.ts          # 越界 exit 1；加 --json 出机器可读
bun scripts/check-kernel-drift.ts        # 未登记内核改动 exit 1；加 --json
bun scripts/check-theme-surface.ts       # 底色/高度不一致 exit 1
```

零依赖（Bun 内置的 Node 兼容模块，Bun >= 1.3）。
