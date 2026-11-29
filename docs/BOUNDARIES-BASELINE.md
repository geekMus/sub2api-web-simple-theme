# 四区边界基线

> 生成方式：`node scripts/check-boundaries.mjs --json`（**以脚本实际输出为准**）
> 最近更新：2026-11-30（upstream / theme 双区拆分完成后）
> 关联：[UPSTREAM-FRONTEND-PROPOSAL.md](./UPSTREAM-FRONTEND-PROPOSAL.md)、AGENTS.md 第 2 节「四区边界规则」

## 0. 结论

**四区边界 0 违规。**

| 检查项 | 条数 |
|---|---:|
| theme → upstream | 0 |
| upstream → theme | 0 |
| kernel → upstream | 0 |
| kernel → theme | 0 |
| **合计** | **0** |

扫描 699 个 `.vue/.ts` 文件、2768 条 `src` 内 import（upstream 324 / theme 172 / upstream-ext 1 / compose 6 / kernel 195）。

## 1. 分区

| 区 | 目录 | 允许的 import |
|---|---|---|
| **upstream** | `src/upstream/**` | 只能 import 内核区。**禁止手改**，由 `scripts/sync-upstream.mjs` 生成 |
| **theme** | `src/theme/**` | 只能 import 内核区（不得 import upstream） |
| **upstream-ext** | `src/upstream-ext/**` | 可 import upstream / theme / kernel |
| **compose** | `src/router/**`、`src/App.vue`、`src/main.ts` | 可 import 所有区（只做装配） |
| **kernel** | `src/{api,types,stores,i18n,utils,composables,constants}/**`、`src/style.css` | 必须中立，不得 import upstream / theme |

## 2. 为什么这样切

一个 Vue SPA 只有一套运行时（一个 `main.ts`、一个 router、一个 Pinia、一个 i18n、一个 axios 实例）。
"把上游整个 frontend 拷进来当第二棵源码树"会让这些单例各出两份：登录态不同步、切语言只变一半、401 刷新跑两遍。
所以切分点必须落在 **UI 层**，数据层共用一份。

另一个硬约束是 `@/` 别名只能指向一个根：上游代码里 `@/components/…` 有 884 处、`@/api/…` 有 337 处。
把上游放进 `src/upstream/` 后，必须把 `@/components|views|features|assets` 改写成 `@/upstream/…`，
否则它解析到的是我们的组件——等于没隔离。

## 3. 迁移前的状态（对比用）

拆分前是单树，靠 import 路径区分两端，实测有 27 条历史越界（用户→管理 19、管理→用户 8），
且管理端渲染的 10 个共享组件被用户端主题改过（`ModelDistributionChart` 38 处 `.st-*` 令牌、
`GroupDistributionChart` 37 处、`TokenUsageTrend` 37 处、`AnnouncementPopup` 28 处、
`OrderStatusBadge` 12 处），这是管理端"看着不对"的直接原因。

拆分后这些组件在 `src/upstream/components/**` 里是上游原版，主题区在 `src/theme/components/**` 里是改造版，互不影响。

## 4. 手动复跑

```bash
node scripts/check-boundaries.mjs          # 人类可读；有违规 exit 1
node scripts/check-boundaries.mjs --json   # 机器可读（CI / 报告）
```

## 5. 相关守卫

| 脚本 | 作用 | 失败条件 |
|---|---|---|
| `scripts/check-boundaries.mjs` | 四区 import 方向 | 有任何跨区违规 |
| `scripts/check-kernel-drift.mjs` | 内核区与上游的差异是否都登记在 `docs/KERNEL-PATCHES.md` | 有未登记的内核改动 |
| `scripts/sync-upstream.mjs --dry-run` | 上游区是否与 lock 中的 commit 一致 | 有未同步的差异（可选接入 CI） |
