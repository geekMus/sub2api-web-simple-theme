# 验收

本项目**不写单元测试**：不新增、不维护、不运行单测，也不引入任何测试框架或测试脚本。
验收靠三件事：静态闸门、边界守卫、真实渲染截图。

## 1. 静态闸门

```bash
pnpm lint:check     # eslint
pnpm typecheck      # vue-tsc --noEmit
```

## 2. 边界守卫

```bash
node scripts/check-boundaries.mjs            # 改了任何 import 路径后必跑；有越界 exit 1
node scripts/check-kernel-drift.mjs          # 动了内核区后必跑；有未登记补丁 exit 1
node scripts/check-theme-surface.mjs         # 改了用户端样式/高度后必跑；底色或高度口径不一致 exit 1
node scripts/check-boundaries.mjs --json     # 需要贴结果时用
node scripts/check-kernel-drift.mjs --json
```

## 3. 真实渲染截图

必须给出**真实渲染的截图**，不接受口头描述。矩阵至少覆盖：暗色（默认）/ 亮色 × 中文 / 英文，
桌面 1440 宽 + 移动 390 宽，重点页再补 360 宽（最小支持宽度，见 [../docs/DESIGN-SYSTEM.md](../docs/DESIGN-SYSTEM.md) 第 6 节）。
320px 及更窄属于不支持范围，页面会整页横向滚动，**不算 bug，不要报**。
截图全程用无头浏览器：**不要抢窗口焦点、不要置顶窗口、不要移动系统光标。**

### 前置：本地后端

```bash
pnpm dev            # 后端 127.0.0.1:8080 + 前端 http://localhost:3000，/api /v1 /setup 自动代理
```

首次启动会自动建好两个账号，截图验收直接用：

| 角色 | 账号 | 密码 | 用途 |
| --- | --- | --- | --- |
| 超级管理员 | `admin@local.test` | `admin123456` | 截管理端 `/admin/**` |
| 普通用户 | `user@local.test` | `{{SECRET_qn8s1x3v}}` | 截用户端页面（余额 $100） |

想拿 token 直接注入无头浏览器（不用走登录流程）：

```bash
curl -s -X POST http://127.0.0.1:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@local.test","password":"admin123456"}'
```

把返回的 `data.access_token` 与 `data.user` 写进 `.tmp-shots/session.json`，`shot-session.mjs` 会读它。

改了代码页面不变，通常是 3000 端口被旧进程占着（只杀 vite 会留孤儿进程）：

```bash
bash scripts/dev/dev-reset.sh    # 按端口整棵杀进程，确认释放后再起 dev
```

### 单页截图

```bash
node scripts/dev/shot.mjs --url http://localhost:3000/dashboard --out .tmp-shots/dashboard-dark.png \
  --theme dark --width 1440 --height 900 --wait 1200

node scripts/dev/shot.mjs --url http://localhost:3000/dashboard --out .tmp-shots/dashboard-m390.png \
  --theme light --width 390 --height 844
```

可选参数：`--theme dark|light`、`--width`、`--height`、`--wait`、`--token`、`--user`。
需要登录态时用 `bash scripts/dev/shot.sh`，它会从 `.tmp-shots/session.json` 读取 token 与用户信息。

### 全量巡检

```bash
node scripts/dev/verify.mjs "/dashboard,/keys,/usage" --themes=dark,light --sizes=1440x900,390x844
```

逐页测量横向溢出（`scrollWidth > innerWidth`）、正文长度、console 错误，并把截图写到
`.tmp-shots/verify/`；输出里 `bad` 必须为 0。

### 截图存放

截图只放 `.tmp-shots/`（已在 `.gitignore`），**不要提交**。交付时在回复里直接贴图。

## 4. 提交前自查

- [ ] 没有改 `src/api/**`、`src/types/**`、`src/upstream/**`
- [ ] 新增文案 zh / en 同步，key 结构一致
- [ ] `pnpm lint:check`、`pnpm typecheck` 全绿
- [ ] 改了 import → `check-boundaries` 退出码 0；动了内核 → `check-kernel-drift` 退出码 0
- [ ] 附暗色 + 亮色、中文 + 英文的真实截图
- [ ] 行为变化已同步到 `agents/**` / `docs/**`
- [ ] 没有提交 `dist/`、`*.tsbuildinfo`、`.tmp-shots/`
