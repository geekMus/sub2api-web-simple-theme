# 性能基线（构建产物体积）

> 记录时间：2026-12（dev 分支）。用 `bun run build` 后执行 `bun run size:report` 可复现。

## 1. 构建产物 top chunk

| chunk | 原始 | gzip | 说明 |
| --- | ---: | ---: | --- |
| `AccountsView-*.js` | 844 KB | 177 KB | 上游管理端账户页；**路由懒加载**，只在管理端访问时下载 |
| `vendor-xlsx-*.js` | 488 KB | 160 KB | 报表导出库；只在导出时加载 |
| `index-BDCCHGPS.js` | 435 KB | 146 KB | **用户端入口 chunk**（kernel + App + 外壳 + 路由表） |
| `SettingsView-*.js` | 443 KB | 89 KB | 上游管理端设置页；懒加载 |
| `index-*.js`（另外两个） | 434/455 KB | 148/139 KB | 管理端/安装向导入口相关 |
| `vendor-calendar` / `vendor-chart` / `vendor-vue` | 176 / 176 / 119 KB | 51 / 60 / 46 KB | 已按依赖拆分 |

`vite.config.ts` 已配置 `manualChunks`（vue / vueuse / chart / xlsx / i18n / reka-ui）与
`chunkSizeWarningLimit: 900`，vendor 侧没有明显可再拆的空间。

## 2. 结论

- **用户端首屏**：入口 chunk 435 KB（gzip 146 KB）+ vendor-vue（gzip 46 KB）+ 首屏视图/样式，
  无阻塞式大依赖；i18n 语言包走 `vendor-i18n`，未整包进入口。
- **管理端大 chunk**：`AccountsView` / `SettingsView` 的体积来自上游页面自身的静态导入，
  `src/upstream/**` 是生成目录、管理端冻结，**不能在本仓库手工拆分**；如需优化要在上游
  把大表格/弹窗改成异步组件。
- **长列表**：密钥页是无限滚动（分页拉取），使用记录/渠道监控是分页表格；当前没有需要
  虚拟滚动的证据。若单页渲染超过 ~200 行再评估虚拟列表或 `content-visibility`。

## 3. 后续可选优化（需要单独排期）

1. 用 `rollup-plugin-visualizer` 生成 treemap，确认入口 chunk 435 KB 的具体构成
   （估计主要是 kernel + 外壳 + 路由表；需引入 devDependency）。
2. 管理端页面拆包（上游改动）：`AccountsView` 里的大弹窗/图表改为异步组件。
3. 若首屏仍偏大，再评估按语言懒加载 i18n（当前语言包已在独立 vendor chunk，收益有限）。

## 4. 基线命令

```bash
bun run build
bun run size:report --top 20
# 任一 chunk 超过阈值时返回 1（用于以后接 CI）
bun run size:report --threshold 900
```
