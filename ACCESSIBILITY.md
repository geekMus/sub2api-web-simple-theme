# 无障碍声明

本项目是纯前端主题，无障碍取决于我们实现的用户端界面。本文说明**目标、已验证的范围、
已知限制**，以及**如何报告障碍**。

## 目标

以 [WCAG 2.1](https://www.w3.org/TR/WCAG21/) **AA** 级为努力方向，覆盖用户端（`src/theme/**` 与
`src/upstream-ext/**`）。管理端是上游原版页面，无障碍由
[sub2api](https://github.com/Wei-Shaw/sub2api) 上游负责，不在本仓库范围内。

## 我们做了什么

| 方面 | 做法 |
| --- | --- |
| 主题 | 亮 / 暗两套主题各自定义前景与背景，不靠透明度叠加凑对比度 |
| 键盘 | 交互元素使用原生 `button` / `a` / `input`；自定义组件保留可见的 `:focus-visible` 焦点环 |
| 语义 | 图表带 `aria-label` 文本摘要，弹窗使用对话框语义并管理焦点 |
| 动效 | 主题切换等动画遵循 `prefers-reduced-motion`，开启后取消非必要动画 |
| 布局 | 移动端与窄屏可完整操作，不依赖悬停才能访问的功能 |
| 文案 | 中英双语完整覆盖，不依赖图标单独表意 |

## 自动化检查

仓库自带 axe-core 扫描脚本，在亮 / 暗两套主题下检查 WCAG A / AA 违规：

```bash
# 需要本地开发栈已启动（bun run dev）
SMOKE_EMAIL=user@local.com SMOKE_PASSWORD='<开发账号密码>' bun run a11y

# 指定页面、主题与失败阈值
SMOKE_EMAIL=... SMOKE_PASSWORD=... bun run a11y -- --paths /dashboard,/keys --themes dark,light --fail-on serious
```

默认扫描 `/dashboard`、`/keys`、`/batch-image`。报告写到 `.tmp-shots/a11y/`（已 gitignore）。

> 自动化只能覆盖约三分之一的无障碍问题。键盘走查与屏幕阅读器实测仍需人工完成。

## 已知限制

| 限制 | 说明 |
| --- | --- |
| 管理端页面 | 上游原版，本项目不做无障碍改动；如需修复请反馈给上游 |
| 图表可视化 | 以文本摘要与数据表格提供等价信息，但复杂图表对屏幕阅读器仍不友好 |
| 第三方组件 | Reka UI、ECharts 等依赖自身提供的无障碍能力，升级后可能变化 |
| 屏幕阅读器实测 | 目前只做过自动化扫描与键盘走查，**尚未**在 NVDA / JAWS / VoiceOver 上系统性测试 |

## 报告无障碍问题

发现问题请开 issue，使用 [Bug 报告模板](.github/ISSUE_TEMPLATE/bug_report.md)，
并在描述里补充：

- 使用的辅助技术（屏幕阅读器 / 语音输入 / 键盘only 等）与版本；
- 浏览器与操作系统；
- 页面路径、主题（亮 / 暗）、视口宽度；
- 期望行为与实际行为；
- 如涉及对比度，附上具体元素与测得的对比度值。

如果问题同时构成安全风险，请改用 [SECURITY.md](SECURITY.md) 的私密渠道。
