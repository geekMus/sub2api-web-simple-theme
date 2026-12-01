# 架构

## 技术栈

Vue 3.5（`<script setup>` + TypeScript）、Vite 7、Pinia、vue-router 4（`createWebHistory`）、
vue-i18n 11（runtime-only，无 `unsafe-eval`）、Tailwind 3 + CSS 变量。

## 启动链路

```
index.html                      Vite 注入 window.__APP_CONFIG__（公开配置）与开发登录态
└─ src/main.ts                  initThemeClass → createApp → pinia → 注入配置 → i18n → router → mount
   └─ src/App.vue               全局壳：ConsoleShell、Toast、公告弹窗、合规弹窗
      └─ src/router/index.ts    路由 → theme 视图 / upstream 视图
         └─ src/theme/views/**  用户端页面（多数套 UserShell）
```

路由是 **HTML5 history 模式**，独立部署必须配 SPA 回退，否则刷新子路由 404。

## 四区

| 区 | 目录 | 可否改 |
| --- | --- | --- |
| upstream | `src/upstream/**` | 禁止手改（脚本生成） |
| theme | `src/theme/**` | 可改，我们的用户端 |
| ext | `src/upstream-ext/**` | 可改 |
| compose | `src/router/**`、`App.vue`、`main.ts` | 可改，只做装配 |
| kernel | `src/{api,types,stores,i18n,utils,composables,constants}/**`、`src/style.css` | 谨慎，改动必须登记 |

规则见 [../agents/structure.md](../agents/structure.md)。

## 数据流

```
后端 REST /api/v1/**  ←→  src/api/*.ts（请求 + 类型，冻结）
                          ↑
                    src/stores/*（缓存与跨组件状态）  ←→  src/theme/views/*（页面）
                                                          ↓
                                                    src/theme/components/*（展示）
```

新增调用优先放进 store 或 composables，不要为了重构而重构。

## 外壳装配

- 用户端的 `App.vue` 在路由之外渲染 `ConsoleShell`。页面内 `UserShell` 检测到外层已提供外壳时只输出内容，避免导航重挂载。
- 控制台导航按工作台、模型与渠道、账户分组。模型广场位于「模型与渠道」下，排在 API 密钥和可用渠道之间。桌面侧栏固定在视口左侧，主内容随文档滚动，侧栏导航溢出时可独立滚动。侧栏默认展开，底部提供主题切换与折叠控制，浏览器保存折叠状态。窄屏抽屉共用同一菜单，并提供主题和语言切换。充值可从账户卡片或仪表盘进入。
- 控制台顶栏采用单行布局。桌面依次显示页面标题、余额、语言、公告和账户入口，语言与公告各自独立。点击余额可查看可用、冻结和总额。窄屏左侧显示菜单和标题，右侧显示公告和头像，语言在菜单抽屉切换，余额在账户卡片查看。
- 管理端：页面自带 `AppLayout`，**绝不**套 `ConsoleShell` / `UserShell`，
  否则 `.st-root` 的令牌与 compat 样式会污染管理端。判断在 `App.vue` 的 `consoleChrome`。
- 共享组件通过 `useUserShell()` 判断是否在用户端外壳内，不用 DOM 选择器猜。

## 模型广场

- 登录后从侧栏或手机菜单进入。目录按厂商和计费方式筛选，模型卡片支持复制模型 ID 和查看分组价目。站点关闭广场时，入口保留，页面提示未启用。公开访问仍遵循站点的启用与登录配置。

## 用户仪表盘

- 页面依次显示公告与客服入口、账户和用量概览与快捷入口、模型分布与 Token 趋势、最近调用与渠道状态。客服联系方式和文档入口取自站点公开配置，渠道状态随监控开关显示。
- 每行的两个区块在空间充足时并排，窄内容区依次纵向排列。模型分布提供用量环图和明细表，日期及粒度筛选同时用于两张图表，默认选中「今天」和「按天」。最近调用展示过去 7 天内的最新记录，超出面板高度的记录在列表内滚动。
- 概览显示可用余额、今日和累计的实付及标准费用、今日和累计 Token，以及请求、密钥、RPM、TPM 和平均响应。Token 的总数、占比及输入、输出、缓存小计合在紧凑的两段中。
- 一代渠道监控显示渠道分类、近期探测和七天可用率。二代显示近 90 分钟的成功率、首 Token P50 和缓存率。

## API 密钥

- 搜索、筛选、排序、创建和批量操作集中在同一区域。卡片列表宽屏双列，每列不超过 420px。窄屏单列，卡片内部的指标和限额窗口最多两列。API 端点在桌面同行展示，手机将地址与操作放到下一行，保留完整地址和触控面积。卡片头部、密钥与底部操作固定在卡片内，中间的消耗、限额、时间和速率详情可独立滚动。

## 使用记录

- 日期预设、当前区间和统计粒度共用顶部工具栏。下方依次显示统计摘要、Token 趋势、模型与分组分布。
- 明细直接显示筛选，刷新、重置、列设置和 CSV 导出位于同一工具区。使用记录按时间列排序，手机端从记录卡片上方切换排序。分页位于记录列表底部。错误记录按站点配置显示。

## 可用渠道与渠道状态

- 可用渠道桌面端使用渠道名、描述、平台、可访问分组和支持模型五列。每个平台占一行，同一渠道共用名称和描述。窄屏按渠道纵向堆叠；平台图标和分组图标帮助辨识。搜索、复制模型名和模型价格提示使用同一份数据。
- 渠道状态按站点配置选择 V1 或 V2。V1 在工具栏显示更新时间、状态图例和刷新控件，卡片显示延迟、可用率及探测历史，点击可查看详情。V2 使用独立的筛选、矩阵和明细。

## 个人资料

- 资料页顶部由用户概览、头像设置和编辑个人资料三块组成。桌面宽度足够时三块同排，窄屏按阅读顺序排列。账号绑定、安全和余额提醒在资料区下方。

## 活动与新手教程

- 控制台「其他」分组和仪表盘快捷入口均可打开活动中心及新手教程。活动中心当前显示「暂无活动」。站点公告和已读状态由顶栏公告入口提供。
- 新手教程以卡片直接展示创建 API 密钥、查用量和兑换额度三条指引，各自提供页面入口。宽内容区三列并排，窄内容区纵向排列。公开设置提供文档地址时，教程一并显示文档入口。

## i18n

- `src/i18n/index.ts` 按需加载 `locales/{zh,en}`，每个领域一个文件。
- 用户端文案优先放 `src/composables/copy/{auth,billing,misc,userCore}.ts`；通用 key 才动 `locales/**`，只增不改。
- zh / en 必须一一对应（不写单测，人工核对）。

## 样式

- `src/theme/styles/simple-theme.css` 提供 `--st-*` 令牌与 `.st-*` 组件类；
  `simple-theme-compat.css` 把旧 Tailwind 类在 `.st-root` 作用域内映射到新设计；暗色靠根节点 `class="dark"`。
- `tailwind.config.js` 定义色板与扫描范围。禁止组件里写死十六进制颜色。
- 规范见 [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md)。

## 构建

| 形态 | 命令 | 说明 |
| --- | --- | --- |
| 静态站点 | `bun run build` → `dist/` | Nginx 需 `/api`、`/v1`、`/setup` 反代 + SPA 回退 |
| 本地预览 | `bun run preview` | 用 `dist/` 起服务并代理 API |

`vite.config.ts` 负责：`@` → `src` 别名、dev/preview 代理、开发态注入公开配置与本地登录态、
按库分包（vue / ui / chart / i18n / stripe / misc）、首屏预热。
