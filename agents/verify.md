# 验收

本项目**不写单元测试**。验收靠三件事：静态闸门、边界守卫、真实渲染截图。

## 1. 静态闸门

```bash
bun run lint:check     # eslint（含 scripts/）
bun run typecheck      # vue-tsc + scripts + vite.config
bun run check:i18n     # zh / en 语言包键集
bun run attribution:check
```

## 2. 边界守卫

```bash
bun scripts/check-boundaries.ts            # 改 import 后必跑
bun scripts/check-kernel-drift.ts          # 动内核后必跑（未登记 / 过期登记都失败）
bun scripts/check-theme-surface.ts         # 改用户端样式/高度后必跑（含 upstream-ext）
bun scripts/check-scrollbars.ts            # 改滚动条后必跑
```

四个脚本都支持 `--json`，有违规 exit 1。

## 3. 真实渲染证据

**原则：能用脚本等非视觉手段验证的，就不要看图；确实必须看的，不设上限；
修复完成后不需要截图给用户看结果。**

一张 1920×1080 截图约 2700 视觉 token，一次断言只有几十 token。
所以「证据」默认是数字，不是截图。

### 3.1 断言优先（默认做法）

```bash
bun scripts/dev/assert-layout.ts --url=/usage --theme=light --width=1920 \
  --assert="no-h-overflow" \
  --assert=".chart--endpoint .distribution-layout@cols=2" \
  --assert=".chart--endpoint .distribution-table-head@height<=48"
```

输出一行 JSON，失败时带 `expected` / `actual`，退出码 1。支持 `cols`、`count`、
`visible`、`width`、`height`、`scrollLeft`、`scrollTop`，以及特殊断言 `no-h-overflow`。

以下问题**一律先用断言**，不要截图：

| 问题 | 断言 |
| --- | --- |
| 有没有横向溢出 | `no-h-overflow` |
| 分布图是并排还是堆叠 | `...@cols=2` |
| 元素是否存在 / 是否可见 | `...@count=1` / `@visible=true` |
| 高度、宽度是否超阈值 | `...@height<=48` |
| 表格是否回到了起点 | `...@scrollLeft=0` |

### 3.2 回归比对与省 token 的看图方式

**视觉基线比对**（回归检查的首选，输出只有变化项）：

```bash
bun scripts/dev/visual-diff.ts --pages=/usage,/keys --themes=light,dark
# 首次建立基线：
bun scripts/dev/visual-diff.ts --pages=/usage --update
```

输出 `{same, changed, added}`；只有 `changed` 才需要进一步确认。

**确实要看图时，先把图变小：**

```bash
# 只截变更区域
bun scripts/dev/shot.ts --url http://localhost:3000/usage --out .tmp-shots/crop.png --clip 1180,200,700,400
# 等比缩小输出（布局不变）
bun scripts/dev/shot.ts --url http://localhost:3000/usage --out .tmp-shots/small.png --max-width 960
# 多组合拼一张：4 张 1080p ≈ 10.8k token，拼图后 ≈ 2.7k
bun scripts/dev/montage.ts --out .tmp-shots/grid.png --cols 2 a.png b.png c.png d.png
```

### 3.3 什么时候才真的要看图

只有**主观观感**类问题需要读图：配色、字重、留白是否舒服、图标是否协调。

- 该看就看，**不设张数上限**——为了确认效果看多少张都行；
- **顽固的视觉问题允许用截图辅助定位与迭代修复**，同样不做限制（反复对不齐、渲染异常这类）；
- 同一张图不要反复读，第一次读到的结论写成文字；
- **不需要为了给用户看专门截图**：验证时顺手截的图可以一并给出，没有就不必补；
  改完直接说明改了什么、怎么验证的、结论是什么。

完整的成本测算与优化方案见 [../docs/AI-VERIFY-COST.md](../docs/AI-VERIFY-COST.md)。

### 3.4 视觉矩阵（仅在必须看观感时，自检用）

矩阵：暗色（默认）/ 亮色 × 中文 / 英文，桌面 1440 + 移动 390，重点页补 360（最小支持宽度）。
320px 及更窄不支持，整页横向滚动不算 bug。

全程无头浏览器：**不要抢窗口焦点、不要置顶窗口、不要移动系统光标。**

### 前置

前后端各开一个终端：

```bash
bun run server   # 后端 127.0.0.1:8891（含 PostgreSQL / Redis）
bun run dev      # 前端 http://localhost:3000
```

`server` 首次启动自动建三个账号：

| 角色 | 账号 | 密码 |
| --- | --- | --- |
| 超级管理员 | `admin@local.com` | `pw000000` |
| 普通用户 | `user@local.com` | `pw000000` |
| USD 演示用户 | `usd@local.com` | `pw000000`（每个页面都有预置数据，验收页面效果优先用它） |

要验证**首次安装向导**本身（不建任何账号）：`.env` 设 `STACK_SETUP=1`，然后
`bun run devstack:reset && bun run server`，到 http://127.0.0.1:8891/setup 自己填管理员。
见 [../docs/DEVSTACK.md](../docs/DEVSTACK.md)。

要 token 直接注入无头浏览器：

```bash
curl -s -X POST http://127.0.0.1:8891/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@local.com","password":"pw000000"}'
```

把返回的 `data.access_token` 与 `data.user` 写进 `.tmp-shots/session.json`，`shot-session.ts` 会读。

如果浏览器还停在旧前端，先核对当前启动输出里的地址。后端栈用 Ctrl+C 结束原会话，再运行 `bun run server`；
前端直接重启 `bun run dev` 即可。

### 单页截图

```bash
bun scripts/dev/shot.ts --url http://localhost:3000/dashboard --out .tmp-shots/dark.png \
  --theme dark --width 1440 --height 900 --wait 1200

bun scripts/dev/shot-session.ts --url http://localhost:3000/dashboard --out .tmp-shots/authed.png
```

`shot.ts` 参数：`--theme dark|light`、`--width`、`--height`、`--wait`、`--token`、`--user`。
需要登录态时用 `shot-session.ts`，它从 `.tmp-shots/session.json` 读 token 与用户信息。 Edge 安装在其他位置时，可通过 `EDGE_PATH` 覆盖截图脚本使用的可执行文件。

### 全量巡检

```bash
bun scripts/dev/verify.ts "/dashboard,/keys,/usage" --themes=dark,light --sizes=1440x900,390x844
```

逐页测横向溢出（`scrollWidth > innerWidth`）、正文长度、console 错误，截图写到 `.tmp-shots/verify/`。
输出里 `bad` 必须为 0。

### 冒烟（登录态关键页）

```bash
SMOKE_EMAIL=user@example.com SMOKE_PASSWORD=*** bun scripts/dev/smoke.ts
```

无头浏览器注入登录态后依次访问 `/dashboard`、`/keys`、`/batch-image`，断言关键选择器并截图到 `.tmp-shots/smoke/`；失败退出码 1。
可用 `--base/--api/--out/--browser` 覆盖默认值。

### 无障碍扫描

```bash
SMOKE_EMAIL=user@example.com SMOKE_PASSWORD=*** bun run a11y
```

用 axe-core 在暗/亮主题下扫描 `/dashboard`、`/keys`、`/batch-image`，输出违规摘要到 `.tmp-shots/a11y/report.json`。
可用 `--paths/--themes/--fail-on serious` 自定义范围；默认只报告不失败。

### 存放

截图只放 `.tmp-shots/`（已 gitignore），**不要提交**。交付时在回复里直接贴图。

## 4. 提交前自查

- [ ] 没改 `src/api/**`、`src/types/**`、`src/upstream/**`
- [ ] 新增文案 zh / en 同步，key 结构一致
- [ ] `bun run lint:check`、`bun run typecheck` 全绿
- [ ] 按改动跑过对应守卫脚本，退出码 0
- [ ] 界面改动已用断言或截图完成自检（**不必附截图给用户**）
- [ ] 行为变化已同步到 `agents/**` / `docs/**`
- [ ] 没提交 `dist/`、`*.tsbuildinfo`、`.tmp-shots/`
