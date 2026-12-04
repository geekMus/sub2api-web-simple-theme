# 客服联系方式（contact_info）

用户端的客服联系方式不再写死在主题里，统一由后端的**公开设置字段 `contact_info`** 提供。
后台这个字段是**单行输入框**，所以参数写在一行里、用分号隔开；前端解析后按配置逐项渲染。

## 1. 填写格式（单行）

`key: value; key: value; ...`

- **用分号分隔参数**：`;`、`；` 都行；
- 也接受 `|`、`｜` 作为分隔符；
- key 与 value 之间用 `:`、`：`、`=` 都可以；
- 顺序无关；
- 也支持直接粘贴**单行 JSON 对象**（见第 4 节）；
- 保留换行分隔（以后输入框支持多行时不用改格式）。

### 支持的参数

| key | 含义 | 是否必填 | 说明 |
| --- | --- | --- | --- |
| `qq` | QQ 号 / QQ 群号 | 与其它 QQ 字段至少填一个 | 纯号即可，展示时会带复制按钮 |
| `qq_name` | QQ 渠道展示名 | 可选 | 不填默认「官方 QQ 群 / QQ group」 |
| `qq_qr` | 群二维码图片地址 | 可选 | `https://` 图片，或站内 `/path/to.png` |
| `qq_url` | 加群链接 | 可选 | 仅接受 `http(s)://`，例如 qm.qq.com 的加群链接 |
| `wechat` | 微信号（预留） | 可选 | 后续适配微信时使用 |
| `wechat_name` | 微信展示名（预留） | 可选 | 不填默认「微信 / WeChat」 |
| `wechat_qr` | 微信二维码地址（预留） | 可选 | 同 `qq_qr` 规则 |
| `wechat_url` | 微信打开链接（预留） | 可选 | 同 `qq_url` 规则 |

> 当前展示层先适配 QQ；微信的解析已支持，后续补展示即可。

## 2. 渲染规则（严格按已配置项）

前端只渲染实际配置了的字段，不补默认内容：

| 配置 | 展示 |
| --- | --- |
| 只填 `qq` | 只显示 QQ 号（可复制） |
| 只填 `qq_qr` | 只显示二维码（点击可放大） |
| 只填 `qq_url` | 只显示「加入 QQ 群」按钮 |
| `qq` + `qq_qr` | QQ 号 + 二维码 |
| `qq` + `qq_qr` + `qq_url` | QQ 号 + 二维码 + 加群按钮 |

渲染位置（统一为同一行，后续新增微信群等渠道复用）：图标 + 渠道名 + **可点击复制的号码**（复制后号码旁显示「已复制」）+ 带文字的「二维码」「加群」按钮（二维码点开页面内浮层，不打断当前页面）：

- **仪表盘**：公告横幅右侧，没有配置渠道时不出现；
- **API 密钥页**：与「端点提示」同一行；
- **兑换码页**：右侧独立卡片，和兑换码卡片分开；
- **充值中心**：右列充值账户卡片下方。

个人资料与注册关闭页不再展示联系方式。

新增渠道时只需在解析器里识别新的 key（如 `wechat` / `wechat_qr`）并补一个渠道名，渲染层沿用同一行结构，无需再改各页面布局。

## 3. 示例（直接填进单行输入框）

只配 QQ 号：

```text
qq: 1130040804
```

QQ 号 + 群二维码：

```text
qq: 1130040804; qq_qr: https://cdn.example.com/qq-group.png
```

QQ 号 + 二维码 + 加群链接（推荐）：

```text
qq_name: 官方 QQ 群; qq: 1130040804; qq_qr: https://cdn.example.com/qq-group.png; qq_url: https://qm.qq.com/cgi-bin/qm/qr?k=xxx&authKey=xxx&group_code=1130040804
```

## 4. JSON 写法（可选）

单行粘贴也可以识别：

```text
{"qq":"1130040804","qq_qr":"https://cdn.example.com/qq-group.png","qq_url":"https://qm.qq.com/cgi-bin/qm/qr?k=xxx&group_code=1130040804"}
```

JSON 里无法识别的 key 会被忽略（建议只用上表字段）。

## 5. 兼容旧配置

- 没有可识别的结构化 key 时，按原始的纯文本展示（旧版自由文本配置继续可用）；
- 无法识别的 `key: value` 片段不会被丢弃，会原样作为文本展示，避免配置内容被静默吞掉；
- 结构化渠道与纯文本可以同时存在：先渲染渠道，再展示文本备注。

## 6. 代码位置

- 解析：`src/theme/utils/contactChannels.ts`（`parseContactInfo` / `formatContactSummary`）；
- 渲染：`src/theme/components/common/ContactChannels.vue`（`card` / `inline` / `compact` 三种形态）；
- 使用方：`ProfileView`、`KeysView`、`DashboardView`、`RegisterView`、`RedeemView`。
