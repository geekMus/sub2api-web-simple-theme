# 设计系统（simple-theme）

面向普通用户可见的界面。管理端不在范围内，保持上游原样。

## 1. 气质

C 端消费产品，不是管理后台：

- 大标题、少表格、多留白；靠**排版层级**区分信息，不靠边框和色块堆叠。
- 语气像对人说话：「你的通行证」而不是「API 密钥管理」。
- 一屏一件事。动效克制：入场 600ms、悬停 280ms、按压缩放 0.985，缓动一律 `var(--st-ease)`。

## 2. 令牌与组件类

颜色 / 圆角 / 间距 / 阴影 / 缓动一律用 CSS 变量（`--st-*`，定义在 `src/theme/styles/simple-theme.css`）。
**禁止写死 hex**；需要新色用 `color-mix(var(--st-accent) 12%, transparent)` 这类组合。

常用分组：`--st-bg / --st-bg-elev / --st-bg-soft / --st-canvas`（画布）、
`--st-ink / --st-ink-2 / --st-ink-3 / --st-ink-faint`（文字）、`--st-line / --st-line-2`（描边）、
`--st-accent / --st-brand / --st-ok / --st-danger`（强调）、`--st-r-*`（圆角）、
`--st-ease / --st-dur*`（动效）、`--st-font-display / --st-font-body / --st-font-mono`（字体）。

| 类别 | 类名 |
| --- | --- |
| 按钮 | `.st-btn` + `--primary / --brand / --quiet / --ghost / --danger / --sm / --lg`、`.st-icon-btn` |
| 卡片 | `.st-card` + `--pad / --lift / --glass / --halo / --soft` |
| 表单 | `.st-input`（`--error`）、`.st-textarea`、`.st-select`、`.st-label` |
| 标签 | `.st-pill` + `--accent / --ok / --warn / --danger / --dot`、`.st-eyebrow` |
| 分段 / 统计 | `.st-seg` / `__item`、`.st-stat` / `__label` / `__value` |
| 列表行 | `.st-row` / `__title` / `__meta`、`.st-list` |
| 排版 | `.st-display-1|2|3|4`、`.st-lede`、`.st-body`、`.st-muted`、`.st-num`、`.st-code` |
| 布局 | `.st-root`、`.st-shell`、`.st-section`（`--tight`）、`.st-hr`、`.st-rule-title` |
| 状态 | `.st-skeleton`、`.st-fade-in`、`.st-reveal`、`.st-hover-zoom`、`.st-marquee` |

暗色分段控件的选中背景和文字统一读取 `--st-seg-active-bg` / `--st-seg-active-text`，分别复用侧栏菜单的 `--st-brand-soft` / `--st-brand-text`。默认蓝色预设显示蓝色高亮，其他预设随菜单同步；亮色继续使用各控件原有的选中表面。

分段互斥选择统一使用 `src/theme/components/common/SegmentedControl.vue`，以 `modelValue` / `update:modelValue` 和 `options`（稳定的 `value`、`label`、可选 `disabled`）传值，`label` 提供组名；`option` 插槽只定制标签。数值、字符串和布尔值保持原类型。默认自动换行，`layout="scroll"` 用于外层横向滚动轨道，`layout="mobile-stack"` 用于手机端纵向排列；`size="compact"` 用于图表与监控筛选。

选中背景是独立滑块，按真实按钮位置和尺寸定位。首次显示、隐藏后重新出现和布局变化直接对齐；选择变化通过 `--st-seg-duration: 260ms` 与 `--st-ease` 平滑移动，快速连点从当前视觉位置继续。`ResizeObserver` 跟随容器与标签尺寸，卸载时清理。暗亮颜色沿用上述选中变量；减少动态效果时关闭过渡。组件使用 Reka UI ToggleGroup 管理单选、焦点和原生按钮语义；方向键／Home／End 只移动焦点，Enter／Space 才确认，避免键盘浏览时触发筛选请求。

使用范围包括充值中心、订阅视图、使用记录筛选、模型／分组指标、仪表盘筛选、密钥排序与用量范围、模型广场旧版筛选、V2 渠道范围与展示方式。组件不持有请求、路由、图表数据或 iframe 生命周期；选中后立即通知页面。登录路由、真正的 `tablist`／`tabpanel`、不连续筛选标签、多选列设置不套用分段选择。

用户端全屏弹窗遮罩使用半透明底色，避免浏览器标签页预览与全屏背景模糊叠加时出现合成黑块。用户端通用 `BaseDialog`（含确认弹窗）由 Reka Dialog 管理焦点限制、恢复、Escape、遮罩关闭、滚动锁和嵌套层。关闭请求到达时 `BaseDialog` 会冻结当前标题、正文和底部栏的视觉快照，直到离场动画结束；父组件可以在关闭事件里立即清空选中数据，不会在退场过程中闪回默认标题或空内容。`Select` 组合 Reka Popover、Listbox 和筛选输入，保留现有值类型、搜索、远程搜索、插槽与宽度策略。`Pagination` 由 Reka Pagination 管理页码导航和禁用语义，沿用已有页码窗口；语言、配色、右键快捷菜单和公告浮层由 Reka 的菜单、焦点组或 Popover 提供交互。所有控件使用原有 Simple Theme 样式和调用契约，上游管理端组件独立。

使用记录的日期按钮直接打开单月日历。选择起止日期后点「应用」，图表和明细一起更新。开始和结束可选同一天。取消、按 Escape 或点浮层外收起选择器。日历和浮层使用 Reka UI 的无样式组件处理日期网格、键盘与焦点，外观沿用 Simple Theme 令牌；`@internationalized/date` 提供日历所用的日期值。

`VITE_USAGE_LOOKBACK_DAYS` 设置使用记录的可选历史窗口，按浏览器本地日期计算，含今天。默认 `7`，填写正整数，例如 `14`。空值、无效值或超出四位年份日期范围的值使用默认值。默认选中「24 小时」（昨天到今天），窗口只有一天时选中「今天」。「近 7 天」固定选今天和前六天，窗口不足七天时隐藏。扩大窗口后，可以在日历中手动选择更早日期。

在 `.env` 或构建环境中设置该值。开发服务需重启，生产产物需重新构建。该设置同时用于选择器和使用记录请求日期的边界，后端数据保留与单次查询限制由部署决定。

API 密钥和渠道状态 V1 共用 `src/theme/components/common/CardListViewSwitch.vue`，用图标与文字标明卡片和列表视图。

外壳统一用 `<UserShell>`（`src/theme/components/shell/UserShell.vue`），**不要**用 `AppLayout`（管理端的壳）。
图标用内联 SVG，`stroke="currentColor"`、1.6 线宽，不引新图标库。

普通卡片用实色表面、细描边和轻外阴影建立层级。用户端页面的暗色画布、卡片、浮层和边框随当前预设色调整，右上角叠加同色的径向光晕。表面保留由深到浅的层级，正文用高对比度浅色。

用户端共用浏览器保存的默认蓝、柠檬绿和鸢尾紫三种预设。首页、登录注册和其他公开页的顶栏显示当前色样，窄屏只留色样。独立支付窗口也提供同一色样入口。控制台个人卡片通过「配色」二级菜单切换。桌面在触发项旁浮出菜单，窄屏在触发项下方展开。选色后收起二级菜单，个人卡片保持打开。默认蓝沿用北辰控制台的亮蓝和暗色天蓝，柠檬绿沿用原有强调色。配色切换在同一帧更新控制台控件、弹窗和图表主色，以及暗色画布与光晕；切换帧暂时禁止 CSS 颜色过渡，绘制后恢复，亮暗模式、配色各自保存在本地浏览器。成功、警告和错误继续使用各自的状态色。

仪表盘和使用记录共用 `TokenUsageTrend.vue`。缓存读取使用 `--st-chart-cache-read`（青色 `#06b6d4`），命中率使用 `--st-chart-cache-hit-rate`（紫色 `#8b5cf6`），统一定义在 `src/theme/styles/simple-theme.css`，两种主题及强调色预设共用这组语义颜色。读取曲线使用与 Sub2API 原版 `20` 十六进制透明度相同的填充（32/255），命中率使用无填充的虚线及右侧百分比轴。透明度处理同时支持十六进制和 CSS 颜色表达式，不能把文字灰度作为缓存系列颜色。

明暗切换保留圆形过渡，并按顺序处理连续切换。圆点始终从点击位置长出目标主题：旧快照作静态底图铺满整屏，新快照实时渲染并裁成圆点盖在上面，明暗两个方向一致，切到亮色不会再先整屏变暗再收拢。捕获快照期间动态发现毛玻璃元素与伪元素，临时关闭背景采样并使用实底，过渡结束立即恢复。发现结果按元素缓存，class 或视口宽度变化时才重新判定，空闲时预热一次，避免每次切换都整页读计算样式。快速连点时以最后一次选择为准。浏览器不支持过渡或系统启用了减少动态效果时，主题直接切换。

主题档位控件用 reka-ui 的 ToggleGroup：单选语义、方向键漫游焦点由组件负责，按下已选中的档位不会清空选择。圆点揭示动效不由组件提供，仍由切换层接管，控件只把点击坐标传下去。
## 3. 页面骨架

控制台正文左右边线对齐。桌面正文到侧栏和页面右边使用同一内距，侧栏到屏幕左边留较小的外距。视口超过 1200px 时顶栏每侧逐渐比正文多出最多 8px，窄屏顶栏与正文等宽。顶栏控件保留各自的圆角表面。滚动时，控件背后的毛玻璃底板贴住视口顶部，仅左下和右下使用圆角。底板保持固定尺寸，离开页首时按 `--st-t`（200ms）淡入，回到页首时按 `--st-t-fast`（120ms）淡出，缓动统一使用 `--st-ease`；快速反向滚动时从当前透明度继续，减少动态效果模式下直接切换。正文离顶栏和页面主要区块之间使用 `--st-console-gap`，桌面 16px，手机 12px。卡片内的字段、说明和按钮保留较小间距。聚焦的支付页面可用 `--cc-panel-max` 居中限宽。

桌面端公告列表宽 560px，最高为 440px、视口高度的 56% 与浮层可用高度三者中的最小值。每条公告摘要按可用宽度排版，最多两行，点击条目查看完整正文。用户端自动公告弹窗在桌面端最大宽度为 720px，高度不超过 610px 和视口高度的 72%，正文区域可独立滚动。移动端列表沿用单行摘要。

卡片内的数据表格固定最大高度，表头留在滚动区外，只有数据行区域滚动：滚动条从第一行数据（如模型名）开始，卡片和页面不随行数无效长高，也不额外画表格边框。最近调用等行式列表使用固定高度内滚动；普通卡片正文仍由页面右侧滚动条滚动，只有侧栏、筛选面板、下拉/弹层、对话框正文等独立区域保留内部滚动；数据表格的横向滚动保留。

所有用户端页面统一 `html { scrollbar-gutter: stable; }`：无论当前页面有没有纵向滚动条，导航栏、顶栏和正文的内容宽度都保持一致，不会相差 6px。预留槽位前的氛围光在最后约 180px 内淡出到画布色，暗色模式下右侧不会出现一条纯色竖带。

用户端所有滚动条只有一个实现：`src/theme/styles/scrollbar.css`。页面右侧、侧栏、卡片详情、表格、下拉与弹层统一为 6px 宽、透明轨道的圆角滑块，颜色跟随主题与用户配色：默认 `--st-scrollbar-thumb`（chart 色 50% 与画布色不透明混合）、hover 80%、active 与 hover 一致（即页面右侧原生表现）；不透明混合保证卡片/侧栏/弹层等不同底色上的像素颜色与页面右侧完全一致，全部通过 `--st-*` 令牌取色。

文本选区：用户端默认保持浏览器可选行为，正文段落、表格数据、日志、代码和输入框都能正常复制；导航、顶栏、侧栏、按钮、表单标签、卡片标题、表头、统计标签等纯界面文本统一 `user-select: none`，避免拖拽/双击选中整片 UI。需要让某块界面文本可复制时，在其元素上显式加 `st-selectable`（样式集中在 `simple-theme.css` 的「文本选区策略」段）。组件里禁止再写 `::-webkit-scrollbar` / `scrollbar-color` / `scrollbar-width`；需要视觉隐藏滚动条时统一加 `.st-scrollbar-none` 类。Firefox 只有单一 `scrollbar-color`，没有 hover/active 分态（浏览器限制）。`bun run check:scrollbars`（CI 强制）会阻止新的组件级私自定义；管理端保持原样。侧栏独立滚动，滚动条放在右侧留白内，并预留宽度以避免菜单出现或消失溢出时横向跳动。

```vue
<template>
  <UserShell>
    <section class="st-section">
      <div class="st-shell">
        <p class="st-eyebrow">小标签</p>
        <h1 class="st-display-2">一句话说明这页在干什么</h1>
        <p class="st-lede">一到两句人话。</p>
        <!-- 内容 -->
      </div>
    </section>
  </UserShell>
</template>
```

## 4. 列表

用户端**不许出现**传统数据表格：用 `.st-row` 行式列表或卡片网格。需要多维对比时才用极简两列。
管理端表格保持上游原样。

## 5. 文案

- 中文侧人话、动词开头、句子短；英文侧同义不逐字翻。
- 用户端文案放 `src/composables/copy/*.ts`；通用 key 才动 `locales/**`，只增不改语义。
- 数字用 `.st-num`（等宽），金额/百分比带单位小字。

## 6. 支持范围

**最小支持宽度 360px**（`--st-min-width`）。

- `.st-root` 与 `.cc` 都带 `min-width: var(--st-min-width)`：窄于 360px 时布局不再压缩，改为整页横向滚动。
- **不要**为 320px 及更窄写断点，也不要缩字号/间距去「不滚动」。
- 390 / 412 / 430 是主流手机宽度，也是验收基准。
- 装饰光晕超出视口由 `.st-root { overflow-x: clip }` 裁掉，不算溢出。

## 7. 硬边界

1. 不改 `src/api/**`、`src/types/**`（接口契约）。
2. 不改 `src/upstream/**`。
3. 不改业务逻辑：请求参数、路由跳转、权限判断、表单校验、事件语义保持原样。
   只允许改模板结构、class、scoped 样式、展示用 computed、import 外壳组件。
4. 不新增 npm 依赖；不改已有 i18n key 的语义。

## 8. 参考实现

`src/theme/views/HomeView.vue` 与 `src/theme/components/shell/UserTopNav.vue` 是样板，
照它们的语气、间距、卡片处理方式写。验收见 [../agents/verify.md](../agents/verify.md)。
