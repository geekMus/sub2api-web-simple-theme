# CSS 与 Tailwind 分工

规定哪些样式用 Tailwind 工具类、哪些用原生 CSS。

## 一、分工总览

| 样式类型 | 实现方式 | 位置 |
| --- | --- | --- |
| 布局（display / flex / grid / gap / padding / margin / 尺寸） | Tailwind 工具类 | 模板 `class` |
| 颜色、圆角、阴影、动效 | 令牌工具类（见第二节） | 模板 `class` |
| 伪元素、`@keyframes`、`color-mix()`、`:deep()`、复杂伪类、容器查询 | 原生 CSS | 组件 `<style scoped>` |
| 跨组件复用的完整视觉单元 | `.st-*` 组件类 | `simple-theme.css` |

## 二、令牌工具类

由 `tailwind.config.js` 定义，值全部指向 `--st-*` CSS 变量，自动跟随亮/暗主题与强调色。

| 用途 | 类名 | 使用量 |
| --- | --- | --- |
| 正文色 / 次级 / 三级 | `text-ui` / `text-ui-2` / `text-ui-3` | 285 / 168 / 50 |
| 页面底 / 柔和底 / 下沉底 | `bg-ui-bg` / `bg-ui-soft` / `bg-ui-sink` | 40 / 61 / 16 |
| 描边 | `border-line` / `border-line-2` | 73 / 20 |
| 品牌色 | `text-brand-text` / `bg-brand` / `bg-brand-soft` | 68 / 44 / 36 |
| 语义色 | `text-ok` / `text-warn` / `text-danger` | 31 / 28 / 25 |
| 语义底色 | `bg-ok-soft` / `bg-warn-soft` / `bg-danger-soft` | 21 / 17 / 16 |

以下令牌已在 `tailwind.config.js` 定义，但源码中尚未使用（Tailwind 按需生成，因此产物里没有这些类）：
`text-ui-faint`、`bg-ui-elev`、`rounded-st-xs` … `rounded-st-xl`、`shadow-st-1` … `shadow-st-3`、
`duration-st`、`duration-st-fast`、`ease-st-ease`、`border-brand-line`。

圆角与阴影目前仍写在原生 CSS 里（`--st-r-*` / `--st-shadow-*` 直接取值），因此对应工具类暂无调用方。

**禁止使用 Tailwind 默认色板**（`gray-*`、`slate-*`、`blue-*`、`dark-*`、`primary-*` 等）。它们不跟随主题，切换强调色时会明显错色。

## 三、什么时候保留一个 CSS 类

以下四条**同时**满足时，把布局写进模板的 Tailwind 工具类，不单独建类：

1. 选择器是单一类选择器，且该类在整个样式块中只出现一次（没有 `hover`、媒体查询等附加规则）
2. 全部声明都是布局属性，不含颜色、边框、阴影
3. 该类在模板中只用于一处静态 `class="..."`
4. 所有 px 值都落在 Tailwind 的 4px 栅格上（不需要任意值语法）

任一条不满足就保留 CSS 类。典型保留原因：

- **语义化组件类**：`.st-btn`、`.st-card`、`.st-pill` 等承载十几条属性、跨页面复用，是设计系统的公开接口。内联成工具类会让模板膨胀数倍。
- **需要任意值**：`gap: 18px` 这类不在 4px 栅格上的值，迁移要写 `gap-x-[18px]`。任意值越多说明设计与标尺越不匹配，保留 CSS 更清晰。

## 四、Tailwind 表达不了的部分

| 特性 | 原因 |
| --- | --- |
| `:deep()` | 需要穿透 scoped 边界，工具类作用不到子组件内部 |
| `:has` / `:nth-child` / `:not` | 表达的是元素间关系，工具类只能表达元素自身状态 |
| `!important` | 用于压制上游管理端样式，工具类优先级不够 |
| 容器查询 / 组合媒体条件 | 工具类的断点语法表达不了 |
| `color-mix()` | Tailwind 3 无对应能力，是亮暗混色的主要手段 |
| `@keyframes` | 多段动画，工具类只能覆盖内置的少数几个 |
| `::before` / `::after` | 需要 `content` 与结构性定位 |

## 五、不引入 Less / Sass

1. **主题要运行时切换**。亮/暗与三套强调色靠 `--st-*` 变量在运行时改；Less/Sass 变量是编译期替换，做不到。
2. **重复以原子组合为主**。跨文件重复的声明块绝大多数是 1–2 条，3 条以上的模式基本是 Tailwind 内置组合：`truncate`、`h-full w-full object-cover`、`flex flex-col gap-3.5 min-w-0`。用 mixin 封装等于给 Tailwind 已做好的事再套一层名字。
3. **构建链已足够**。Tailwind 本身是 PostCSS 插件，已在做预处理。
4. **原生 CSS 支持嵌套**，现代浏览器与 Vite 7 不需要预处理器提供该能力。

需要参数化生成大量样式时，用 Tailwind 的 `theme()` 函数或 `@layer components` + `@apply`。

## 六、写新代码的顺序

1. 布局 → Tailwind 工具类
2. 颜色 / 圆角 / 阴影 → 令牌工具类
3. `color-mix`、渐变、`@keyframes`、伪元素、复杂选择器 → 组件 `<style scoped>`
4. 跨组件复用的完整视觉单元 → `.st-*` 组件类
