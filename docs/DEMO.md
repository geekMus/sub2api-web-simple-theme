# Live Demo（GitHub Pages 演示站）

把用户端主题发布成可点的在线演示：**不需要后端**，所有数据活在浏览器内存里，刷新即重置。

线上地址（首次部署后可用）：`https://geekmus.github.io/sub2api-web-simple-theme/`

---

## 1. 它是什么

| 项 | 说明 |
| --- | --- |
| 形态 | 纯静态 SPA，托管在 GitHub Pages 的**项目站点**（子路径 `/sub2api-web-simple-theme/`） |
| 数据 | 浏览器内存（`src/upstream-ext/demo/**`），不连任何真实后端 |
| 交互 | 可登录、可增删改 API 密钥、可兑换、可下单（都只改内存） |
| 更新节奏 | **与发版强绑定**：只在 `release.yml` 发布成功后部署，版本号直接取 release 算出的版本 |
| 演示账号 | `demo@local.com` / `demo123`；登录页**默认已填好**，点一下「登录」即可（任意邮箱+6 位以上密码也能进） |

演示站不挂底部常驻提示条：说明统一交给「演示站说明」公告，其中写明演示账号与
[源码仓库](https://github.com/geekMus/sub2api-web-simple-theme)地址。该公告**每个浏览器只弹一次**——
已读状态记在 `localStorage`（键 `sub2api-demo:read-announcements`），刷新不会重弹，
之后可在顶栏公告铃铛里随时回看。公告时间取打包时写入的 `buildTime`（开发环境回退当前时间），不写死相对日期。

### 登录页预填

演示站里登录页默认填好 `demo@local.com` / `demo123`，访客只需点「登录」。

- 数据流向：`bootstrap.ts` 写 `window.__DEMO_CREDENTIALS__` → `src/theme/utils/demoLogin.ts` 读取 →
  `LoginView.vue` 在 `onMounted` 里填表。主题区不能 import ext 区（四区规则），所以走 window 全局。
- 生产构建不会执行 `bootstrap.ts`，全局始终 undefined，登录页与原来完全一致（不预填）。
- 演示环境里**无条件覆盖**两个字段：退出登录后再进登录页、或之前勾过「记住账号」，看到的
  依然是填好的演示账号（不会出现「邮箱有值、密码为空」的半填状态）。
- 预填只写内存里的表单，不写 `localStorage`；密码也从不落盘。

### 首页页脚仓库入口

演示站首页页脚在版权下方挂一个 GitHub 仓库入口（GitHub 图标 + `owner/repo` + 「源码仓库」），
**只在演示构建出现**，开发环境与生产发布都没有：

| 构建 | 判断 | 产物里有没有 |
| --- | --- | --- |
| `bun run dev:demo` / GitHub Pages | `import.meta.env.VITE_DEMO === '1'` | 有 |
| `bun run dev` | 同上，为 `undefined` | 没有 |
| `bun run build`（发布） | 同上，为 `undefined` | 没有 |

实现：`HomeView.vue` 的 `showRepoLink` 在构建期就是常量，非演示构建里 `DemoRepoLink` 恒为 `null`，
`defineAsyncComponent` 的 `import()` 因此不会被引用 —— 组件、样式和 `GitHubMark` 图标都不会进普通产物
（已在产物里确认：生产包无 `home-foot__repo`、无 `DemoRepoLink-*`、无 `GitHubMark-*`）。

---

## 2. 为什么这么做（而不是改 src/api）

`src/api/**` 是后端契约，属于只读区（见 [AGENTS.md](../AGENTS.md)）。所以演示数据**不碰**任何 API 文件，而是换掉 axios 的传输层：

```text
src/main.ts（compose 区）
  └─ if (import.meta.env.VITE_DEMO === '1')
       └─ await import('@/upstream-ext/demo/bootstrap')
            ├─ apiClient.defaults.adapter = demoAdapter   // 已创建的实例
            ├─ axios.defaults.adapter = demoAdapter       // 全局默认（tokenRefresh 直接用 axios）
            ├─ axios.create 包装                          // 之后创建的实例
            ├─ window.__APP_CONFIG__ = 演示公开配置        // 首屏不请求、不闪
            ├─ window.__DEMO_CREDENTIALS__ = 演示账号      // 登录页据此预填
            └─ （不挂底部提示条，说明走「演示站说明」公告）
```

axios 的 `dispatchRequest` 会走 `config.adapter || defaults.adapter`，拦截器、`{code,data}` 拆包、401 刷新这些逻辑全部照常，所以**页面代码一行都不用改**。

> 关键坑：`axios.create()` 在创建那一刻就把 defaults 合并进实例，adapter 是快照。`src/api/client.ts` 的 `apiClient` 在模块加载阶段就创建了，**只改 `axios.defaults` 不够**，必须单独替换实例。

### 目录

| 文件 | 作用 |
| --- | --- |
| `src/upstream-ext/demo/bootstrap.ts` | 安装器：替换 adapter、注入公开配置与演示账号（`window.__DEMO_CREDENTIALS__`） |
| `src/upstream-ext/demo/adapter.ts` | 传输层：拼 URL、信封、错误与取消语义 |
| `src/upstream-ext/demo/handlers.ts` | 内存后端：约 40 个用户端端点 + 兜底 |
| `src/upstream-ext/demo/fetch-shim.ts` | 接管**绕过 axios 的原生 fetch**：`/v1/**` 与 `/api/v1/pages/**` |
| `src/upstream-ext/demo/data.ts` | 种子数据：用户、密钥、用量、订阅、公告、分组 |
| `src/theme/utils/demoLogin.ts` | 读取 `window.__DEMO_CREDENTIALS__`，供登录页预填 |

---

## 3. 覆盖范围

**已覆盖**（用户端）：

- 鉴权：登录、注册、`/auth/me`、刷新 token、登出
- 控制台：仪表盘（统计 / 趋势 / 模型分布 / 服务状态）、使用记录（列表 / 统计 / 图表 / 错误请求；错误请求带演示数据、详情与排序筛选）、个人资料、兑换、邀请返利
- 模型与渠道：API 密钥（增删改查、批量）、模型广场、可用渠道、渠道状态（v2 监控视图）
- 计费：充值中心、我的订单、订阅、套餐
- 其它：公告（含弹窗）、MCP 页面、批量生图说明页、自定义页面兜底

**不覆盖**：

- 管理端（`/admin/**`）—— 上游冻结区，演示它没有价值
- 真实支付、真实 OAuth、真实 Passkey、MFA 短信/邮件
- 任何需要真实后端的写操作（都只在内存里生效）

**兜底策略**：认不出的端点返回空壳（列表给分页壳、对象给 `{}`），保证漏网页面不白屏。

### 为什么还需要 fetch shim

有四个页面不走 axios，直接 `fetch`：密钥用量查询（`/v1/usage`）、模型清单（`/v1/models`）、
批量生图（`/v1/images/batches/**`）、自定义页 Markdown（`/api/v1/pages/<slug>`）。
`bootstrap` 里替换的是 axios 的 adapter，管不到这些请求，所以另加一层 `window.fetch` 接管：
只拦同源且以 `/v1/` 或 `/api/v1/` 开头的请求，其余（字体、图片、外部接口）原样放行。

> 两个容易被演示数据坑到的点：
> - 批量生图页要求密钥所属分组 **`platform === 'gemini'` 且 `allow_batch_image_generation === true`**；
> - `BatchImageJob.created_at` 等时间字段是**秒级数字时间戳**，不是 ISO 字符串，写错会显示 `Invalid Date`。
> - 自定义页按**菜单项 id** 匹配 `/custom/:id`，`custom_menu_items` 里没有对应条目就是「页面不存在」。

---

## 4. 本地怎么跑

```bash
# 一条命令起演示站（热更新，不需要后端）
bun run dev:demo

# 换端口
bun run dev:demo --port 3010

# 完全模拟 Pages（子路径 + 404 回退）
VITE_DEMO=1 bunx vite build --base /sub2api-web-simple-theme/ --outDir .tmp-demo-dist
cp .tmp-demo-dist/index.html .tmp-demo-dist/404.html
# 然后用任意静态服务器把 .tmp-demo-dist 挂在 /sub2api-web-simple-theme/ 下
```

演示环境**不需要** `bun run serve`（那会起真实后端、PostgreSQL、Redis）。

### 验收脚本

匿名页直接巡检（无需登录态）：

```bash
bun scripts/dev/verify.ts '/home,/login' --themes=light --sizes=1440x900
```

它会逐页报告横向溢出与 console 错误，空页面计入 `thin`。
需要登录态的页面，按 [agents/verify.md](../agents/verify.md) 注入会话后再巡检：
演示站接受任意 `auth_token`，注入 `auth_user` 后即可进入控制台。

---

## 5. 部署

工作流：[`.github/workflows/release.yml`](../.github/workflows/release.yml) 的 `demo` job

- 触发：**只有** `release.yml` 发布成功后（`needs: [prepare, publish]`）才执行，没有独立触发
- **为什么不单独建工作流**：演示站版本号来自 git tag，而 tag 由 release 的「建草稿」步骤创建。
  独立工作流与 release 并行启动时，`build-version.ts` 的 `git describe --tags` 读不到本次 tag，
  演示站会退化成 `<上游版本>-<日期>+dev`。放在 release 里用 `APP_VERSION` 显式传版本号，彻底消除竞态。
- 版本号三处一致：侧边栏底部、演示公告、`/version.json`，都等于本次 Release 的版本
- 构建：`VITE_DEMO=1` + `--base /<repo>/`（命令行传参，**不改** `vite.config.ts` 与 `package.json`）
- 产物：`dist/`，额外复制 `dist/404.html` 供 SPA 深链接回退
- 部署：`actions/upload-pages-artifact` → `actions/deploy-pages`

**首次启用**需要仓库管理员操作一次：Settings → Pages → Source 选「GitHub Actions」。

---

## 6. 已知限制

| 限制 | 说明 / 规避 |
| --- | --- |
| 401 会跳绝对路径 | `src/api/client.ts` 的 `window.location.href = '/login'` 在子路径下会跳丢；演示站**永不返回 401** |
| **深链接的 HTTP 状态码是 404** | Pages 没有服务端 rewrite，深链接靠 `404.html` 兜底渲染，**页面正常显示但状态码是 404**。这是 GitHub Pages 的固有行为，不是故障；真实部署用 Nginx 的 `try_files` 就没有这个问题 |
| 资源路径必须带 base 前缀 | 子路径部署时写死 `/xxx` 会解析到域名根而 404。站点图标这类运行时注入的地址要用 `${import.meta.env.BASE_URL}` 拼接（`site_logo` 已按此处理） |
| 生产包体积 | demo 代码单独成 chunk（`bootstrap-*.js`），生产构建不含它（已在产物里确认没有 `bootstrap-*.js`） |
| 数据不持久 | 刷新即重置，这是设计而非缺陷；只有公告「已读」落在 `localStorage`，否则说明公告每次刷新都会重弹 |
| 管理端不可用 | 演示只覆盖用户端 |

---

## 7. 改动边界

| 路径 | 状态 |
| --- | --- |
| `src/upstream-ext/demo/**` | 新增，可改（ext 区） |
| `src/main.ts` | 加了一段条件动态导入（compose 区，可改） |
| `src/vite-env.d.ts` | 补 `VITE_DEMO` 类型声明 |
| `.github/workflows/release.yml` | 新增 `demo` job（部署演示站） |
| `src/api/**`、`src/types/**`、`src/upstream/**`、`vite.config.ts`、`package.json` | **未改动** |
