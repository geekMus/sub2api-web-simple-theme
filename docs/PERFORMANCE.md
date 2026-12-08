# 性能基线与约定

这份文档记录两件事：**当前构建体积**，以及**写代码时必须守住的性能约定**。
滚动卡顿、首屏掉帧几乎都来自违反下面约定的改动。

## 一、构建体积基线

> 记录时间：2026-12（dev 分支）。复现方式：`bun run build` 后执行 `bun run size:report`。

| chunk | 原始 | gzip | 说明 |
| --- | ---: | ---: | --- |
| `AccountsView-*.js` | 855 KB | 178 KB | 上游管理端账户页；**路由懒加载** |
| `index-*.js`（用户端入口） | 749 KB | 252 KB | kernel + App + 外壳 + 路由表 |
| `vendor-xlsx-*.js` | 488 KB | 159 KB | 报表导出库；只在导出时加载 |
| `SettingsView-*.js` | 443 KB | 89 KB | 上游管理端设置页；懒加载 |
| `index-*.js`（管理端入口） | 437 KB | 149 KB | 管理端相关 |
| `vendor-calendar` / `vendor-chart` / `vendor-vue` | 176 / 176 / 160 KB | 51 / 60 / 54 KB | 已按依赖拆分 |

`vite.config.ts` 已配置 `manualChunks`：`vendor-vue`、`vendor-ui`（@vueuse）、`vendor-chart`、
`vendor-xlsx`、`vendor-i18n`、`vendor-stripe`、`vendor-calendar`（reka-ui + @internationalized/date）、
`vendor-dompurify`，并设置 `chunkSizeWarningLimit: 900`。

### 结论

- **用户端首屏**：入口 chunk 约 252 KB（gzip）+ vendor-vue 54 KB + 首屏视图与样式，
  无阻塞式大依赖；i18n 语言包独立成块，未整包进入口。
- **管理端大 chunk**：体积来自上游页面自身的静态导入。`src/upstream/**` 是生成目录、
  管理端冻结，**不能在本仓库手工拆分**；要优化得在上游把大表格 / 弹窗改成异步组件。
- **长列表**：密钥页是无限滚动，使用记录 / 渠道监控是分页表格；当前没有需要虚拟滚动的证据。

## 二、首屏与滚动性能约定

下面是硬约束，改首页或任何长页面时逐条对照。

### 1. 只动 `transform` 和 `opacity`

这两个属性可以交给合成器，不触发重绘。其它属性的动画基本都会逐帧重绘。

```css
/* ✗ 每帧重绘 4 层渐变 */
@keyframes drift { to { background-position: 32px 32px; } }

/* ✓ 整层平移，可合成 */
@keyframes drift { to { transform: translate3d(32px, 32px, 0); } }
```

### 2. 不要用大面积 `filter: blur()`

实时模糊每帧都要重新栅格化，全屏尺寸下会直接拖垮滚动帧率。
需要柔边就用径向 / 多段渐变，视觉接近但零运行时成本。

```css
/* ✗ */
.beam { filter: blur(42px); }
/* ✓ */
.beam { background: radial-gradient(ellipse 50% 50% at 50% 50%, var(--st-brand), transparent 72%); }
```

### 3. 不要动画 `conic-gradient` 的角度

渐变角度动画无法合成，会重算整个渐变。要旋转就让元素带着静态渐变做 `transform: rotate()`。

### 4. 不要给动画元素加 `scale`

缩放会让栅格缓存失效，等价于每帧重绘。用 `opacity` 做呼吸感。

### 5. 高频事件必须合帧

`scroll` / `pointermove` / `resize` 的处理函数里如果要做 DOM 查询，必须走 `requestAnimationFrame`，
并在没有目标元素时提前返回。参考 `src/theme/composables/useChartFeedbackSync.ts`。

### 6. 表格滚动区的结构

分布类表格（模型 / 分组 / 端点）采用「表头独立 + 表体滚动」：

- 表头容器 `overflow: hidden`，**没有纵向滚动条**；
- 表体容器是唯一滚动区；
- 表头列宽由 JS 按表体实测宽度写入，保证逐列对齐。

不要改回「单表 + `position: sticky` 表头」——那样纵向滚动条会贯穿表头区域。

## 三、当前实测

首页首屏连续滚动 1.6 秒（1440×900，无 CPU 降速）：

| 指标 | 数值 |
| --- | ---: |
| 帧数 | 294 |
| 平均帧耗时 | 5.4 ms |
| p95 | 6.1 ms |
| 超过 32 ms 的帧 | 0 |

## 四、后续可选优化

1. 用 `rollup-plugin-visualizer` 生成 treemap，确认用户端入口 chunk 的具体构成（需引入 devDependency）。
2. 管理端页面拆包需要上游改动：把大弹窗 / 图表改成异步组件。
3. 若首屏仍偏大，再评估按语言懒加载 i18n（当前语言包已独立成块，收益有限）。

## 五、基线命令

```bash
bun run build
bun run size:report --top 20
# 任一 chunk 超过阈值时返回 1（可用于 CI）
bun run size:report --threshold 900
```
