# 客服联系方式（contact_info）

用户端的客服联系方式不再写死在主题里，统一由后端的**公开设置字段 `contact_info`** 提供。
该字段是纯文本，后端按下面的结构化约定填写，前端解析后按配置逐项渲染。

## 1. 填写格式

一行一个参数，格式为 `key: value`：

- 顺序无关；
- 分隔符支持 `:`、`：`、`=`（半角冒号 / 全角冒号 / 等号）；
- 以 `#` 开头的行不特殊处理（会被当作普通文本），请勿用注释语法；
- 空行会被忽略。

### 支持的参数

| key | 含义 | 是否必填 | 说明 |
| --- | --- | --- | --- |
| `qq` | QQ 号 / QQ 群号 | 与其它 QQ 字段至少填一个 | 纯号即可，展示时会带复制按钮 |
| `qq_name` | QQ 渠道展示名 | 可选 | 不填默认「官方 QQ 群 / QQ group」 |
| `qq_qr` | 群二维码图片地址 | 可选 | `https://` 图片，或站内 `/path/to.png` |
| `qq_url` | 加群链接 | 可选 | 仅接受 `http(s)://`，例如 qm.qq.com 的加群链接 |
| `wechat` | 微信号（预留） | 可选 | 后续适配微信时使用 |
| `wechat_name` | 微信展示名（预留） | 可选 | 不填默认「微信 / WeChat」 |
| `wechat_qr` | 微信二维码图片地址（预留） | 可选 | 同 `qq_qr` 规则 |

> 暂未适配微信的页面渲染（解析已支持，展示层预留），当前先适配 QQ。

## 2. 渲染规则（严格按已配置项）

前端只渲染实际配置了的字段，不补默认内容：

| 配置 | 展示 |
| --- | --- |
| 只填 `qq` | 只显示 QQ 号（可复制） |
| 只填 `qq_qr` | 只显示二维码（点击可放大） |
| 只填 `qq_url` | 只显示「加入 QQ 群」按钮 |
| `qq` + `qq_qr` | QQ 号 + 二维码 |
| `qq` + `qq_qr` + `qq_url` | QQ 号 + 二维码 + 加群按钮 |

渲染位置与形态：

- **个人资料 → 联系方式**：完整卡片，二维码直接可见、点击放大；
- **API 密钥页**：与「端点提示」同一行的紧凑条，二维码收起为按钮；
- **仪表盘**：公告横幅右侧的分组条（有结构化渠道时才出现）；
- **注册关闭页 / 兑换页**：一行文字摘要（优先展示号码）。

## 3. 示例

只配 QQ 号：

```text
qq: 1130040804
```

QQ 号 + 群二维码：

```text
qq: 1130040804
qq_qr: https://cdn.example.com/qq-group.png
```

QQ 号 + 二维码 + 加群链接（推荐）：

```text
qq_name: 官方 QQ 群
qq: 1130040804
qq_qr: https://cdn.example.com/qq-group.png
qq_url: https://qm.qq.com/cgi-bin/qm/qr?k=xxx&authKey=xxx&group_code=1130040804
```

## 4. 兼容旧配置

- 没有可识别的结构化 key 时，按原始的纯文本展示（旧版自由文本配置继续可用）；
- 无法识别的 `key: value` 行不会被丢弃，会原样作为文本展示，避免配置内容被静默吞掉；
- 结构化渠道与纯文本可以同时存在：先渲染渠道，再展示文本备注。

## 5. 代码位置

- 解析：`src/theme/utils/contactChannels.ts`（`parseContactInfo` / `formatContactSummary`）；
- 渲染：`src/theme/components/common/ContactChannels.vue`（`card` / `inline` / `compact` 三种形态）；
- 使用方：`ProfileView`、`KeysView`、`DashboardView`、`RegisterView`、`RedeemView`。
