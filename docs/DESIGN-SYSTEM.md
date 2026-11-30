# 设计系统（simple-theme）

面向普通用户可见的界面。管理端不在范围内，保持上游原样。

## 1. 气质

C 端消费产品，不是管理后台：

- 大标题、少表格、多留白；信息靠**排版层级**区分，不靠边框和色块堆叠。
- 语气像在对人说话：「你的通行证」而不是「API 密钥管理」。
- 一屏一件事，每节只讲一个意思。
- 动效克制但顺滑：入场 600ms、悬停 280ms、按压缩放 0.985，缓动一律 `var(--st-ease)`。

## 2. 令牌与组件类

颜色 / 圆角 / 间距 / 阴影 / 缓动一律用 CSS 变量（`--st-*`，定义在 `src/theme/styles/simple-theme.css`）。
**禁止写死 hex**；需要新色时用 `color-mix(var(--st-accent) 12%, transparent)` 这类组合。

常用令牌分组：`--st-bg / --st-bg-elev / --st-bg-soft / --st-canvas`（画布）、
`--st-ink / --st-ink-2 / --st-ink-3 / --st-ink-faint`（文字）、`--st-line / --st-line-2`（描边）、
`--st-accent / --st-brand / --st-ok / --st-danger`（强调）、`--st-r-* / --st-radius-*`（圆角）、
`--st-ease / --st-dur*`（动效）、`--st-font-display / --st-font-body / --st-font-mono`（字体）。

可用组件类：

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

页面外壳统一用 `<UserShell>`（`src/theme/components/shell/UserShell.vue`），**不要**用 `AppLayout`（那是管理端的壳）。
图标用内联 SVG，`stroke="currentColor"`、1.6 线宽，不引新的图标库。

## 3. 页面骨架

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

## 4. 列表与表格

用户端**不许出现**传统数据表格：用 `.st-row` 行式列表（左标题+副信息，右数值/操作）或卡片网格。
确实需要多维对比时才用极简两列。管理端表格保持上游原样。

## 5. 文案

- 中文侧人话、动词开头、句子短；英文侧同义不逐字翻。
- 用户端文案放 `src/composables/copy/*.ts`；通用 key 才动 `src/i18n/locales/**`，且只增不改已有 key 的语义。
- 数字用 `.st-num`（等宽数字），金额/百分比带单位小字。

## 6. 支持范围（最小宽度）

**最小支持宽度 360px**（令牌 `--st-min-width`，定义在 `src/theme/styles/simple-theme.css`）。

- `.st-root` 与 `.cc`（控制台外壳）都带 `min-width: var(--st-min-width)`：视口窄于 360px 时布局**不再继续压缩**，
  改为整页横向滚动。这是有意为之——无限兼容会把卡片、指标、表格挤到不可读。
- 因此**不要**为 320px 及更窄的视口写专门断点，也不要为了"不滚动"去缩字号、缩间距或砍内容。
- 需要适配时只考虑 ≥360px：390 / 412 / 430 是主流手机宽度，也是验收基准。
- 装饰层（`hero__glow`、`auth__glow` 等出血光晕）超出视口属于设计效果，由 `.st-root { overflow-x: clip }` 裁掉，不算溢出。

## 7. 硬边界

1. 不改 `src/api/**`、`src/types/**`（接口契约）。
2. 不改 `src/upstream/**`（管理端与上游组件）。
3. 不改业务逻辑：请求参数、路由跳转目标、权限判断、表单校验、事件处理语义都保持原样。
   只允许改模板结构、class、scoped 样式、展示用 computed、import 外壳组件。
4. 不新增 npm 依赖；不改已有 i18n key 的语义。

## 8. 参考实现

`src/theme/views/HomeView.vue` 与 `src/theme/components/shell/UserTopNav.vue` 是本套设计语言的样板，
照它们的语气、间距、卡片处理方式来写。验收方式见 [../agents/verify.md](../agents/verify.md)。
