## 这个 PR 做了什么

<!-- 一句话说明目的，再补充必要的背景 -->

## 改动范围

- [ ] 只改了用户端（`src/theme/**`、`src/upstream-ext/**`）
- [ ] 涉及内核区（`src/api/**`、`src/types/**`、`src/stores/**`、`src/i18n/**` 等）
- [ ] 涉及上游同步（`src/upstream/**` 由脚本生成）

> 内核区改动必须在 `docs/KERNEL-PATCHES.md` 登记；
> 新增后端字段必须在 `docs/UI-REQUESTS.md` 登记。

## 自检

- [ ] `bun run lint:check` 通过
- [ ] `bun run typecheck` 通过
- [ ] 按改动类型跑了对应闸门（boundaries / kernel / surface / scrollbars / i18n / deps）
- [ ] 视觉改动附了真实渲染截图（暗/亮 × 中/英）
- [ ] 没有提交构建产物或临时文件

## 截图

<!-- 视觉改动请贴图；非视觉改动可删除本节 -->
