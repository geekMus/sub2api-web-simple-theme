# 结构、分区与边界

## 1. 目录

```text
.
├── index.html                  入口 HTML（Vite 注入公开配置）
├── vite.config.ts              别名、开发/预览代理、分包
├── tailwind.config.js          设计令牌的 Tailwind 映射
├── .env.example                环境变量样例
├── upstream.lock.json          上游同步锚点
├── public/                     静态资源
├── .devstack/                  自包含开发栈（gitignore）
├── scripts/                    开发栈、同步、守卫、截图
├── docs/ agents/               项目与协作文档
└── src/                        见第 2 节
```

## 2. 四区 + 组装区

| 区 | 目录 | 能 import 谁 | 可否改 |
| --- | --- | --- | --- |
| upstream | `src/upstream/**` | 只能 import 内核 | 禁止手改（脚本生成） |
| theme | `src/theme/**` | 只能 import 内核 | 可改，用户端 |
| ext | `src/upstream-ext/**` | upstream / theme / kernel | 可改 |
| compose | `src/router/**`、`App.vue`、`main.ts` | 所有区 | 可改，只做装配 |
| kernel | `src/{api,types,stores,i18n,utils,composables,constants}/**`、`src/style.css` | 不能引用 upstream / theme | 谨慎，改动必须登记 |

禁止方向：theme → upstream、upstream → theme、kernel → upstream/theme。守卫脚本按真实路径解析，有违规 exit 1。

## 3. 只读目录

| 路径 | 理由 |
| --- | --- |
| `src/api/**` | 后端契约 |
| `src/types/**` | 后端类型映射（补字段须先在 `docs/UI-REQUESTS.md` 登记并列入 KERNEL-PATCHES） |
| `src/upstream/**` | 脚本生成 |
| `src/upstream/views/admin/**`、`components/layout/App*.vue` | 管理端冻结 |
| `package.json` 依赖版本、`vite.config.ts` 的 proxy/outDir/注入 | 构建约定 |
| `../sub2api/**` | 原版后端，只读 |

需要后端新字段时先在 `docs/UI-REQUESTS.md` 登记（且该字段确由后端提供），再补 `src/types/**` 并在 `docs/KERNEL-PATCHES.md` 登记；不自行拼请求或猜字段。

## 4. 内核补丁

内核区允许登记过的本地改动。流程：改代码 → 在 `docs/KERNEL-PATCHES.md` 登记 → 运行 `bun run check:kernel`。

脚本默认使用 `.devstack/upstream` 快照，也可用 `--source <dir>` 指定；未登记改动和过期登记都会失败。上游没有、本地新增的内核文件不计入补丁，但需在内核文档中列出。

## 5. 上游同步

```bash
bun scripts/sync-upstream.ts --dry-run
bun scripts/sync-upstream.ts --ref <sha>
```

范围：上游 `frontend/src/{views/admin,views/setup,components,features,assets}` → `src/upstream/`。同步后检查 diff，再跑 typecheck、`check:boundaries`、`check:kernel`；不要手工复制上游文件。

## 6. 底色与高度

- 用户端 `html`、`body`、`.st-root` 必须同色，避免移动端底部露异色条。
- 全屏高度同时提供 `100vh` / `100dvh`（或 `100svh`）；用户端不用 `min-h-screen`。
- 需要「滚动时布局不跳动」的区块（如首页首屏）用 `100svh` 而不是 `100dvh`：`dvh` 随移动端地址栏收放变化，
  区块会跟着长高、把下方内容整体推下去，向下滚动时表现为「跳一下」；`svh` 取最小视口高度，恒定不变。
- 用户端组件使用 `--st-*`；两端共用组件在 `.st-root` 内覆盖样式，管理端保持原样。
- 不使用毛玻璃或 `backdrop-filter`。
- 规则由 `bun run check:surface` 校验。

## 7. 守卫脚本

```bash
bun run check:boundaries
bun run check:kernel
bun run check:surface
bun run check:scrollbars
bun run check:i18n
```

脚本支持 `--json`，违规时 exit 1。

`check:i18n -- --unused` 会以启发式列出源码里找不到的 key 候选（动态拼接的 key 可能误报），仅供清理参考，不影响退出码。

## 8. HTML 注入（`v-html`）规范

后台配置的富文本/首页内容/公告/自定义图标都会进 `v-html`，统一要求：

- Markdown → `marked.parse()` 后必须过 `DOMPurify.sanitize()`；公告统一走 `renderAnnouncementHtml()`。
- SVG 图标 → `sanitizeSvg()`（`src/utils/sanitize.ts`）。
- 后台可配的 URL（头像/文档/外链/嵌入）→ `sanitizeUrl()`，禁止 `javascript:` 等协议。
- 新增 `v-html` 时必须在本节登记出口，并说明净化方式；不允许直接注入原始 HTML 字符串。

当前出口：`HomeView`、`CustomPageView`、`LegalDocumentView`、`AnnouncementDetailDialog`/`AnnouncementPopup`、
`ModelPlazaContent`/`PlazaCatalog`、`ConsoleShell`（自定义图标）。
