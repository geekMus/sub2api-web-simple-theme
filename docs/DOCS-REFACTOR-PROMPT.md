# 文档重构提示词（交给其他 AI 用）

本文件是一份**可直接复制**的提示词，用来让另一个 AI 按热门开源仓库的文档标准重构本仓库的全部文档。
文末附截图脱敏规范。

---

## 一、推荐参考的仓库

不要泛泛地说「参考热门仓库」，要指明每个仓库学什么。推荐这 6 个：

| 仓库 | 学它的什么 | 为什么适合我们 |
| --- | --- | --- |
| `calcom/cal.com` | README 的整体骨架：一句话定位 → 功能列表 → 截图 → 自托管部署 → 本地开发 → 贡献 → 许可证 | 同为「自托管 Web 应用」，形态最接近 |
| `element-plus/element-plus` | Vue 生态的文档站组织、组件文档结构、`CONTRIBUTING.md` 与 issue 模板 | 我们用 Vue 3 + Vite，可对齐生态惯例 |
| `ant-design/ant-design` | README 的克制写法：徽章、安装、最小示例、API 概览、参与贡献 | 说明「不堆砌、信息密度高」该怎么写 |
| `supabase/supabase` | 「Architecture」与「Local development」两章的写法：图 + 短句 + 可执行命令 | 我们的 `docs/ARCHITECTURE.md`、`docs/DEVSTACK.md` 可以直接对标 |
| `n8n-io/n8n` | 自托管产品的部署文档：前置条件、环境变量、反向代理、升级与回滚 | 我们的部署章节偏薄，可补齐 |
| `github/opensource.guide` + `keepachangelog.com` | `CONTRIBUTING.md`、`SECURITY.md`、`CHANGELOG.md` 的标准结构 | 我们目前这几个文件缺失 |

> 只学结构与表达，**不要抄内容**，也不要引入与我们技术栈不符的做法。

---

## 二、可直接复制的提示词

```text
你是一名开源项目文档工程师。请重构仓库 sub2api-web-simple-theme 的全部文档，
目标是把它提升到「热门开源仓库」的文档水准。

【项目背景】
- 这是一个纯前端项目：在 sub2api 后端契约之上做的一层用户端主题（Simple Theme）。
- 技术栈：Vue 3 + TypeScript + Vite 7 + Pinia + Tailwind CSS + Reka UI + Bun 1.3。
- 管理端页面保持上游原版，只有用户端是我们自己实现的。
- 仓库是中文项目，文档一律用中文（代码块、命令、路径保持原文）。

【参考仓库与学习点】
- calcom/cal.com：README 骨架（定位 → 功能 → 截图 → 部署 → 开发 → 贡献 → 许可）
- element-plus/element-plus：Vue 生态的文档组织、CONTRIBUTING、issue 模板
- ant-design/ant-design：README 的克制写法与信息密度
- supabase/supabase：Architecture 与 Local development 章节的表达
- n8n-io/n8n：自托管部署章节（前置条件、环境变量、反向代理、升级回滚）
- github/opensource.guide 与 keepachangelog.com：CONTRIBUTING / SECURITY / CHANGELOG 的标准结构

【必须遵守的事实约束】
1. 只改文档，不改任何代码、配置、依赖。
2. 不得删改或弱化 AGENTS.md 的既有规则；它是对协作者的硬约束。
3. 文档里出现的每一条命令，必须能在 package.json 的 scripts 中找到，
   或在 scripts/ 下有对应文件；不确定的不要写。
4. 不得编造功能。功能列表只能来自 src/theme 下真实存在的页面与组件。
5. 保留现有文档里正确且独有的内容（例如内核补丁登记、UI 字段需求登记），
   它们是本仓库的特色，不要为了「看起来像热门仓库」而删掉。
6. 所有相对链接必须真实可达，改完后逐条检查。

【产出文件】
必做（当前缺失）：
- CONTRIBUTING.md：开发环境准备、分支模型、提交信息规范、PR 流程、
  需要跑哪些校验、代码分区与只读目录说明
- SECURITY.md：支持版本、如何私下报告漏洞、不鼓励公开 issue
- CHANGELOG.md：按 Keep a Changelog 组织，首条对应最新版本
- .github/PULL_REQUEST_TEMPLATE.md
- .github/ISSUE_TEMPLATE/bug_report.md
- .github/ISSUE_TEMPLATE/feature_request.md

重写或补齐：
- README.md：定位一句话 → 特性列表 → 界面截图 → 快速开始 → 常用命令 →
  项目结构 → 文档索引 → 部署 → 版本与许可
- docs/ARCHITECTURE.md：补一张分层示意（用 Mermaid 或 ASCII），讲清
  upstream / theme / upstream-ext / kernel / 组装层 五个区的边界与依赖方向
- docs/DEVSTACK.md：补前置条件表、常见故障排查（端口占用、首次下载失败、重置）
- docs/PERFORMANCE.md：补当前构建体积、首屏加载指标、已知的性能约定
- docs/DEPENDENCIES.md：补「为什么选它」一列（一句话即可）

【写作要求】
- 每段先给结论，再给细节；不写「众所周知」「非常简单」这类空话。
- 命令一律放在可复制的代码块里，并标注在哪个目录执行。
- 表格用于并列信息（命令表、环境变量表、目录职责表），不要用表格写长句。
- 标题层级不超过三级；一级标题只在文件开头出现一次。
- 每份文档开头用两三句话说明「这份文档解决什么问题、读者是谁」。

【截图要求】
文档里至少包含 5 张真实界面截图：首页、登录页、仪表盘、API 密钥、使用记录。
截图必须按《截图脱敏规范》处理，所有真实联系方式、域名、密钥、账号
一律替换为虚拟值。不要用后期涂抹的方式，而是先改本地开发环境的数据再截图，
保证图与真实渲染一致、可复现。

【交付前自检】
1. 所有命令都能在 package.json 或 scripts/ 中找到。
2. 所有相对链接可达。
3. 没有编造的功能或参数。
4. 截图不含任何真实联系方式 / 域名 / 密钥 / 邮箱 / 手机号。
5. 文档之间没有互相矛盾的说法（尤其是版本规则、分支模型、校验命令）。
6. 列出「改动清单 + 每处改动的理由」，并说明哪些内容你判断不该改。
```

---

## 三、截图脱敏规范

要求给另一个 AI 时，把这一节一并附上。

### 原则

**先改数据，再截图。** 不要用马赛克或涂抹——那既不美观，也无法复现。
正确做法是改本地 devstack 的设置或种子数据，让界面本身就显示虚拟值。

### 必须替换成虚拟值的字段

| 类型 | 示例（真实） | 替换为 |
| --- | --- | --- |
| QQ 号 / 群号 | 1130040804 | `100000000` |
| QQ 群名 | 官方 QQ 群 | `示例交流群` |
| 微信号 / 手机号 | 138xxxxxxxx | `13800000000` |
| 邮箱 | user@real.com | `user@example.com` |
| 域名 / 站点地址 | gateway.company.com | `gateway.example.com` |
| API 端点 | https://api.real.com | `https://api.example.com` |
| API 密钥 | sk-abc123... | `sk-xxxx…xxxx`（只留前后 4 位形式） |
| 邀请链接 / 加群链接 | https://qm.qq.com/... | `https://example.com/join` |
| 用户名 / 昵称 | 真实姓名 | `示例用户` |
| 余额 / 金额 | 887.94 | 整数，如 `888.00` |
| IP 地址 | 真实公网 IP | `192.0.2.10`（TEST-NET-1，专用于文档） |

### 可以保留的

- 模型名（`gpt-4o`、`claude-sonnet-4-5` 等公开名称）
- 图表形状、颜色、布局、UI 文案
- 统计数字的量级（把 `887.94` 改成 `888.00` 即可，不必清零）

### 操作步骤（本地 devstack）

1. 用管理员账号登录，调 `PUT /api/v1/admin/settings`，把 `contact_info` 改成虚拟值：
   ```text
   qq_name: 示例交流群; qq: 100000000; qq_qr: https://cdn.example.com/qq-group.png; qq_url: https://example.com/join
   ```
2. 截图完成后把 `contact_info` 改回原值。
3. 截图统一用无头浏览器 + CDP `Page.captureScreenshot`，**不要抢窗口焦点**。
4. 视口固定 `1440×900`，暗色主题，输出 PNG 到 `docs/screenshots/`。
5. 同一批截图使用同一套虚拟数据，保证图与图之间数字自洽。

### 命名约定

```text
docs/screenshots/home.png        首页
docs/screenshots/login.png       登录页
docs/screenshots/dashboard.png   仪表盘
docs/screenshots/keys.png        API 密钥
docs/screenshots/usage.png       使用记录
```

### 收尾检查

截图提交前，逐张确认：

- [ ] 没有真实 QQ / 微信 / 手机号 / 邮箱
- [ ] 没有真实域名或内网地址
- [ ] 没有完整 API 密钥
- [ ] 没有真实头像或姓名
- [ ] 虚拟值在各张图之间一致
