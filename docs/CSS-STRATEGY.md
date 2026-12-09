# CSS 与 Tailwind 分工

本文回答一个问题：**哪些样式该用 Tailwind，哪些必须留在 CSS，为什么。**
迁移审计数据来自 2026-12 的全量扫描，不是凭感觉定的。

## 一、结论速览

| 类别 | 处理方式 | 规模 |
| --- | --- | --- |
| 设计令牌（颜色/圆角/阴影/动效） | 映射为 Tailwind 工具类，跟随主题 | 25 个工具类 |
| 单用途纯布局类 | **已迁移**为模板内 Tailwind 工具类 | 129 个类 / 49 个文件 |
| 语义化组件类（`.st-btn` 等） | 保留原生 CSS | 63 个类 |
| 伪元素 / keyframes / `color-mix` / `:deep` / 媒体查询 | **无法迁移**，保留原生 CSS | 见下表 |
| 需要任意值的布局 | **不迁移**（见第四节） | 58 个类 |

迁移后 CSS 总量约 15.3k 行；其中独立 CSS 5.1k 行、组件 scoped 块 10.2k 行。

## 二、已迁移：单用途纯布局类

**判定条件（四条全满足才会迁移）**：

1. 选择器是单一类选择器，且该类在 CSS 中只出现一次（没有 `hover`、媒体查询等附加规则）
2. 全部声明都是布局属性（`display`/`flex`/`grid`/`gap`/`padding`/`margin`/`width` 等），不含颜色、边框、阴影
3. 该类在模板中只用一次，且位于**静态** `class="..."` 或引号字符串内
4. 所有 px 值都能映射到 Tailwind 的 4px 栅格（无需任意值语法）

**为什么这类值得迁移**：它只为一个元素存在、只做布局，留着就是一层无意义的间接。迁移后模板自解释，CSS 文件少一段。

**验证方式**：迁移前后对比 `getComputedStyle`，逐项核对 `display`/`flex-direction`/`gap`/`min-width` 等实际值。抽查 `.redeem__balance`、`.redeem__form` 等，结果与原 CSS 完全一致。

## 三、不迁移：确实无法用 Tailwind 表达

| 特性 | 数量 | 为什么 Tailwind 表达不了 |
| --- | --- | --- |
| `:deep()` 深选择器 | 191 | 需要穿透 scoped 边界，工具类作用不到子组件内部 |
| 复杂伪类（`:has` / `:nth-child` / `:not`） | 212 | 工具类只能表达自身状态，表达不了"第 n 个""有某后代" |
| `!important` 覆盖 | 390 | 用于压制上游管理端样式，工具类优先级不够 |
| 媒体查询 | 189 | 响应式断点可用，但容器查询、组合条件无法用工具类表达 |
| `color-mix()` | 143 | Tailwind 3 无对应能力；这是亮暗混色的核心手段 |
| `@keyframes` | 84 | 复杂多段动画，工具类只能覆盖内置的少数几个 |
| 伪元素 `::before/::after` | 58 | 需要 `content` 与结构性定位，工具类只能用 `before:` 前缀拼很长的组合 |

另有 63 个 `.st-*` 语义化组件类（`.st-btn`、`.st-card`、`.st-pill` 等）。它们**不是待清理的遗留**，而是设计系统的公开接口：一个类承载十几个属性、跨页面复用、且需要被 `@apply` 或组合类覆盖。改成内联工具类会让模板膨胀数倍且更难维护 —— 这与 Tailwind 社区对"可复用组件类"的共识一致。

## 四、不迁移：需要任意值的布局

58 个布局类的 px 值不在 4px 栅格上（如 `gap: 18px`、`padding: 22px`）。

迁移它们必须写 `gap-x-[18px]` 这类任意值。**任意值越多，说明设计与 Tailwind 的标尺越不匹配**，此时继续用 CSS 反而更清晰。这类样式保留在 CSS 里，等设计规范收敛到 4px 栅格再迁。

## 五、为什么没有引入 Less / Sass

评估过，结论是**不引入**。依据：

1. **主题必须运行时切换**。项目支持亮色、暗色和三套强调色，靠 `--st-*` CSS 变量在运行时改。Less/Sass 的变量是**编译期**替换，做不到运行时换主题——引入它们等于把已经解决的主题问题重新弄坏。
2. **重复量没有想象中大**。全量扫描：3843 个规则块、2660 个唯一声明组合，跨文件重复 370 个，但其中绝大多数是 **1–2 条声明**（`min-height: 44px`、`color: var(--st-ink-3)`）。3 条以上声明的重复模式 139 个，而它们几乎都是 Tailwind 已内置的原子组合：
   - `overflow:hidden; text-overflow:ellipsis; white-space:nowrap` → `truncate`
   - `height:100%; object-fit:cover; width:100%` → `h-full w-full object-cover`
   - `display:flex; flex-direction:column; gap:14px; min-width:0` → `flex flex-col gap-3.5 min-w-0`
   
   用 Less mixin 封装这些，等于给 Tailwind 已经做好的事再套一层自定义名字。
3. **构建链已足够**。Tailwind 本身就是 PostCSS 插件，已经在做预处理；再加 Less 会多一个编译器、一套文件扩展名约定和一份语法，收益为负。
4. **原生 CSS 已支持嵌套**。现代浏览器与 Vite 7 都不需要预处理器提供嵌套能力。

如果将来出现「必须参数化生成大量样式」的需求（例如按主题色批量生成 50 组渐变），优先用 Tailwind 的 `theme()` 函数或 `@layer components` + `@apply`，仍不需要 Less。

## 六、写新代码时的选择顺序

1. **布局** → 直接用 Tailwind 工具类（`flex`、`grid`、`gap-*`、`p-*`）
2. **颜色/圆角/阴影** → 用令牌工具类（`text-ui-2`、`bg-ui-soft`、`border-line`、`rounded-st-md`），**不要用 `gray-*` / `dark-*` / `blue-*`**
3. **需要 `color-mix`、多层渐变、`@keyframes`、伪元素、复杂选择器** → 写在组件的 `<style scoped>` 里
4. **跨组件复用的完整视觉单元** → 提成 `.st-*` 组件类，放 `simple-theme.css`

第 2 条的工具类由 `tailwind.config.js` 的 `colors.ui` / `colors.brand` / `colors.ok|warn|danger` 提供，值全部指向 `--st-*` 变量。
