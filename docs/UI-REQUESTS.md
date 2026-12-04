# UI 需求登记（界面 → 后端字段）

本仓库不修改 `src/api/**` 与 `src/types/**`。界面缺少后端字段时，在此登记并与后端对齐；在此之前优先用已有字段派生，不自行拼请求或猜类型。

## 模板

```md
## YYYY-MM-DD 一句话需求
- 页面/组件：
- 期望字段：列表新增 `foo_bar`（类型、可空、示例值）
- 用途：
- 现状替代方案：
- 状态：待确认 / 已支持 / 已接入
```

## 当前需求

## 2026-12-05 `PublicSettings` 购买订阅开关

- 页面/组件：充值中心、订阅入口（`src/utils/siteBillingMode.ts`、`src/upstream-ext/payment/PaymentView.vue`）
- 期望字段：`purchase_subscription_enabled?: boolean`（可空；缺省视为开启）
- 用途：控制「购买订阅」入口与订阅购买 tab 的显隐
- 现状替代方案：无，只能读 `subscription_enabled` 粗粒度判断
- 状态：已支持（后端已提供，前端已接入；类型补在 `src/types/index.ts`，内核登记见 `docs/KERNEL-PATCHES.md`）
