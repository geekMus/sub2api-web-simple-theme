# 客服联系方式（contact_info）

用户端联系方式由后端公开设置 `contact_info` 提供，前端只解析并渲染，不在主题里写死。

## 格式

后台字段是单行输入框，格式为 `key: value; key: value; ...`：

- 分隔符：`;`、`；`、`|`、`｜` 或换行；
- 键值分隔：`:`、`：`、`=`；
- 参数顺序无关，也支持单行 JSON 对象；
- 未识别 key、纯文本片段、非法 URL、空值会让整份配置失效，联系方式不展示。

## 字段

| key | 含义 | 说明 |
| --- | --- | --- |
| `qq` | QQ 号 / 群号 | 纯号码，展示时带复制按钮 |
| `qq_name` | QQ 展示名 | 默认「官方 QQ 群」 |
| `qq_qr` | QQ 二维码 | `https://` 图片或站内 `/path.png` |
| `qq_url` | 加群链接 | 仅 `http(s)://` |
| `wechat` | 微信号 | 预留 |
| `wechat_name` | 微信展示名 | 预留 |
| `wechat_qr` | 微信二维码 | 预留 |
| `wechat_url` | 微信打开链接 | 预留 |

## 渲染

只展示实际配置的字段：号码可复制，二维码点击打开页面内浮层，加群链接显示为按钮；图片支持长按/右键保存，浮层提供「保存二维码」。

使用位置：

- 仪表盘公告横幅右侧；
- API 密钥页端点提示行；
- 兑换记录页右侧卡片（`stacked` 两行布局）；
- 充值中心账户信息下方。

未配置渠道时不渲染；个人资料和注册关闭页不显示。新增渠道只需扩展解析器并沿用同一行结构。

## 示例

```text
qq: 1130040804
```

```text
qq_name: 官方 QQ 群; qq: 1130040804; qq_qr: https://cdn.example.com/qq-group.png; qq_url: https://qm.qq.com/cgi-bin/qm/qr?k=xxx&group_code=1130040804
```

JSON：

```json
{"qq":"1130040804","qq_qr":"https://cdn.example.com/qq-group.png","qq_url":"https://qm.qq.com/cgi-bin/qm/qr?k=xxx&group_code=1130040804"}
```

## 非法示例

以下配置不会展示联系方式：

- `官方 QQ 群 1130040804，有问题加群`（纯文本）
- `qq: 1130040804; 备注: 有问题加群`（未识别 key）
- `qq: 1130040804; qq_url: not-a-url`（非法 URL）
- `{"qq":["1130040804"]}`（值类型错误）

## 代码

- 解析：`src/theme/utils/contactChannels.ts`
- 渲染：`src/theme/components/common/ContactChannels.vue`
- 使用方：仪表盘、API 密钥、兑换记录、充值中心。
