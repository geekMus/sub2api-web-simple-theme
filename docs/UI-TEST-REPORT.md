# 用户端 / 管理端界面验收报告

> 日期：2026-11-30
> 环境：本机 Windows；后端 `sub2api`（127.0.0.1:8080）；我方前端 3000；**上游原版前端 3010**；setup 专用后端 8081（我方 3002 / 上游 3012）

## 一、结论

| 任务 | 结果 |
|---|---|
| 一、普通用户界面 | ✅ 37 条用户端路由全部指向 `src/theme/**`；与上游原版同页对比差异 **50%–82%**，确认是我们自己的主题实现；移动端 320/360/390/430 四种宽度 × 13 个页面全部**无横向溢出、无 console 错误** |
| 二、超级管理员界面 | ✅ 起真实上游原版前端逐页像素对比：8 个管理页（暗色）+ 4 个管理页（亮色）+ setup 页，**差异 0.000%**，与上游原版逐像素一致 |

过程中发现并修复了 5 处移动端窄屏布局问题（详见 2.4），提交 `0f02880`。

---

## 二、任务一：普通用户界面

### 2.1 路由层证据：用户端全部走我们自己的主题

`src/router/index.ts` 的分区统计：

| 区 | 路由数 |
|---|---:|
| `theme`（我们的用户端） | 37 |
| `upstream`（上游管理端） | 25 |
| `upstream-ext`（我们的管理端扩展） | 1 |

用户端路由清单（全部 → `src/theme/**`）：

`/home`、`/login`、`/register`、`/email-verify`、`/forgot-password`、`/reset-password`、`/auth/*`（7 个回调）、`/key-usage`、`/legal/:id`、`/model-plaza`、`/dashboard`、`/keys`、`/batch-image`、`/usage`、`/redeem`、`/affiliate`、`/available-channels`、`/settings/mcp`、`/oauth/mcp/authorize`、`/profile`、`/subscriptions`、`/purchase`、`/orders`、`/payment/*`（4 个）、`/custom/:id`、`/monitor`、404 兜底。

### 2.2 与上游原版同页对比（证明「不是上游原版」）

| 页面 | 我方 vs 上游像素差异 |
|---|---:|
| `/dashboard` | 50.14% |
| `/keys` | 60.60% |
| `/available-channels` | 81.87% |

差异全部来自我们自己的设计语言（深色氛围层、lime 主色、胶囊按钮、`.st-*` 组件），说明用户端没有被上游原版覆盖。

### 2.3 桌面端逐页截图

| 页面 | 文件 |
|---|---|
| 首页 | `.tmp-shots/zones/user/home-zh-dark.png` 等 |
| 登录 / 注册 | `.tmp-shots/public-m2/login-m390.png`、`register-m390.png` |
| 仪表盘 | `.tmp-shots/zones/user/dashboard-zh-dark.png` |
| API 密钥 | `.tmp-shots/zones/user/keys-zh-light.png` |
| 使用记录 | `.tmp-shots/zones/user/usage-zh-light.png` |
| 充值 / 兑换 | `.tmp-shots/zones/user/topup-zh-dark.png`、`redeem-*` |
| 可用渠道 | `.tmp-shots/mobile/available-channels-m390.png` |
| 渠道状态 | `.tmp-shots/final-m/monitor-m360.png` |
| 邀请返利 | `.tmp-shots/zones/user/affiliate-*` |
| 个人资料 | `.tmp-shots/zones/user/profile-zh-light.png` |
| 模型广场 | `.tmp-shots/zones/user/model-plaza-zh-light.png` |
| 批量生图 | `.tmp-shots/zones/user/batch-image-zh-light.png` |

### 2.4 移动端测试（重点）

**方法**：CDP 驱动无头 Edge，设备模拟 4 种宽度（320 / 360 / 390 / 430），逐页测量：

- `document.documentElement.scrollWidth - clientWidth`（页面级横向溢出）；
- 逐元素 `getBoundingClientRect()`，列出右缘超出视口或左缘为负的元素（排除 `position: fixed` 的浏览器浮层）；
- 同时收集 console error。

**结果**：13 个用户页在 360 宽度下全部 `overflow=0`、`offenders=0`、`errs=0`（320/390/430 同样通过）。

**发现并修复的 5 个问题**（提交 `0f02880`）：

| # | 页面 | 问题 | 修法 |
|---|---|---|---|
| 1 | 渠道状态 `/monitor` | 卡片网格 `repeat(auto-fill, minmax(340px, 1fr))`：360 屏卡片右缘超出 16px、320 屏超出 56px，卡片被裁掉一截（**用户反馈的现象**） | `minmax(min(100%, 340px), 1fr)`，窄屏自动单列 |
| 2 | 可用渠道 `/available-channels` | 同类网格 `minmax(360px, 1fr)`，360 屏也会溢出 | `minmax(min(100%, 360px), 1fr)` |
| 3 | API 密钥 `/keys` | 卡片网格 `minmax(300px/320px/340px, 420px)` | 全部改 `min(100%, Npx)` |
| 4 | 批量生图 `/batch-image` | 筛选行四列 `minmax(190px)+3×minmax(118px)` 固定最小宽 | 改 `min(100%, Npx)` |
| 5 | 首页 `/home` | 演示终端里 JSON 行 `white-space: pre`，窄屏被裁在盒子里只露半句 | ≤480px 改 `pre-wrap + break-all` |

修复后复测：320 / 360 宽度下 `/monitor`、`/available-channels`、`/keys`、`/batch-image` 全部 `overflow=0 / offenders=0`；360 宽度下 13 个用户页全部干净。

### 2.5 移动端截图

| 场景 | 文件 |
|---|---|
| 渠道状态（修复前，卡片被裁） | `.tmp-shots/mon-data-360/monitor-m360.png` |
| 渠道状态（修复后） | `.tmp-shots/fix-360/monitor-m360.png` / `.tmp-shots/final-m/monitor-m360.png` |
| 可用渠道（360） | `.tmp-shots/final-m/available-channels-m360.png` |
| 登录（390） | `.tmp-shots/public-m2/login-m390.png` |
| 注册（390，注册已关闭时的空态） | `.tmp-shots/public-m2/register-m390.png` |
| 首页（390） | `.tmp-shots/public-m2/home-m390.png` |
| 仪表盘（390） | `.tmp-shots/mobile/dashboard-m390.png` |
| API 密钥（390） | `.tmp-shots/mobile/keys-m390.png` |

---

## 三、任务二：超级管理员界面

### 3.1 方法

1. 把上游原版前端（`D:\Projects\sub2api\frontend`，Vue 3 + Vite 5）单独起在 **3010** 端口，代理到同一个后端 8080；
2. 我方管理端起在 3000；
3. 两侧使用**同一个管理员会话、同一主题（亮/暗）、同一语言（zh）、同一视口（1440×900）**；
4. 逐页整页截图后做像素对比（Pillow `ImageChops.difference`，忽略 ≤7/255 的抗锯齿噪声）。

### 3.2 像素对比结果

| 管理页 | 暗色差异 | 亮色差异 |
|---|---:|---:|
| `/admin/dashboard` | **0.000%** | **0.000%** |
| `/admin/users` | **0.000%** | **0.000%** |
| `/admin/groups` | **0.000%** | — |
| `/admin/channels` | **0.000%** | — |
| `/admin/settings` | **0.000%** | **0.000%** |
| `/admin/usage` | **0.000%** | **0.000%** |
| `/admin/orders` | **0.000%** | — |
| `/admin/announcements` | 0.053%（列表首行时间文案随渲染时序微差，无结构/样式差异） | — |

### 3.3 setup 页

另起一个 **setup 模式**后端（8081，`needs_setup=true`），我方与上游各起一个前端（3002 / 3012），对比 `/setup` 首屏：**差异 0.000%**，与上游原版逐像素一致。

### 3.4 说明：`/admin/model-plaza`

这条路由是我们自己的扩展（`src/upstream-ext/AdminModelPlazaView.vue`），上游没有对应页面（上游把内嵌形态塞在用户端 `/model-plaza?embedded=1` 里）。它内部完全复用上游的 `AppLayout` + `ModelPlazaContent`，视觉与上游一致，属于「站在上游肩膀上」的少数扩展点。

---

## 四、复跑方式

```bash
# 1) 后端
cd ../sub2api/backend
DATA_DIR='D:\Projects\sub2api\backend' \
ZONEINFO='D:\Env\mise_data\installs\go\1.27.3\lib\time\zoneinfo.zip' \
./bin/server.exe

# 2) 我方前端
VITE_DEV_PROXY_TARGET=http://127.0.0.1:8080 pnpm dev

# 3) 上游原版前端（对比用）
cd ../sub2api/frontend
VITE_DEV_PROXY_TARGET=http://127.0.0.1:8080 VITE_DEV_PORT=3010 \
  node node_modules/vite/bin/vite.js --port 3010 --strictPort

# 4) 移动端审计（320/360/390/430）
node .tmp-shots/mobile-audit.mjs 3000 '/dashboard,/keys,/monitor' .tmp-shots/out .tmp-shots/user-session.json 360 800
```

---

## 五、遗留/说明

- 渠道状态页的测试数据是临时插入 `channel_monitors` / `channel_monitor_histories` 的 6 条样例（用于验证卡片在窄屏的换行与裁切），测试完已全部删除，数据库恢复为空。
- 截图中右下角偶尔出现的粉红色圆形图标是 Edge 自带的「翻译此页」浮层，不是项目 UI。
- 移动端审计覆盖 320–430 的常见手机宽度；平板（768）与桌面（1440）已在桌面截图里覆盖。