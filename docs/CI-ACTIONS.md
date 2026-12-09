# GitHub Actions 维护规范

这份文档约束 `.github/workflows/**` 的写法，目标是**不出现弃用警告**、**不让 CI 因上游 action 停摆**。

---

## 1. 铁律：只用 Node 24 时代的 action 版本

GitHub 已弃用 Node 20 运行时。任何仍声明 `runs.using: node20` 的 action，
跑起来都会输出这样的警告：

```text
Node.js 20 is deprecated. The following actions target Node.js 20
but are being forced to run on Node.js 24: actions/xxx@vN.
```

**警告就是缺陷**，必须升级到已迁移 Node 24 的版本，不要留在日志里。

### 当前允许的版本

| Action | 用这个 | 不要用 | 说明 |
| --- | --- | --- | --- |
| `actions/checkout` | `v7` | `v3` / `v4` | |
| `actions/setup-node` | `v7` | `v4` | |
| `actions/upload-artifact` | `v7` | `v4` 及以下 | |
| `actions/download-artifact` | `v8` | `v4` 及以下 | |
| `actions/upload-pages-artifact` | `v5` | `v3` / `v4` | composite，内部调 `upload-artifact@v7` |
| `actions/deploy-pages` | `v5` | `v4` 及以下 | v5 起为 `node24` |
| `oven-sh/setup-bun` | `v2` | — | 目前最新 |

> 上表随上游发版变化。新增或升级 action 时按第 2 节的方法**实际核对**，不要凭印象填。

---

## 2. 怎么核对一个 action 用的什么运行时

### 普通 action（JavaScript 类型）

```bash
gh api repos/actions/deploy-pages/contents/action.yml?ref=v5 \
  --jq '.content' | base64 -d | grep -A2 '^runs:'
```

看输出里的 `using:`：

| 值 | 含义 |
| --- | --- |
| `node24` | ✅ 可用 |
| `node20` | ❌ 会告警，换版本 |
| `composite` | ⚠️ 是组合 action，**必须继续查它内部调用了哪些 action**（见下） |

### composite action（如 upload-pages-artifact）

composite 自身没有运行时，但会调用别的 action，所以要查嵌套：

```bash
gh api repos/actions/upload-pages-artifact/contents/action.yml?ref=v5 \
  --jq '.content' | base64 -d | grep -n 'uses:' | grep -i 'artifact'
```

输出形如 `uses: actions/upload-artifact@<sha> # v7.0.0` —— 注释里的版本号就是关键。
若内部引用的是 `upload-artifact@v4` 这类旧版，同样会告警，需要换更外层的 action 版本。

### 查某 action 有哪些版本

```bash
gh api repos/actions/deploy-pages/tags --jq '.[0:6][].name'
```

---

## 3. 升级后的验证

1. 本地看 YAML 语法没坏：

   ```bash
   python -c "import yaml;yaml.safe_load(open('.github/workflows/release.yml',encoding='utf-8'))"
   ```

2. 推上去跑一次，**确认 Annotations 里 0 warning**：

   ```bash
   gh run list --workflow=release.yml --limit 1
   gh run view <run-id> --log-failed
   ```

3. 用 REST 直接查该次运行的 annotation 数量：

   ```bash
   gh api repos/<owner>/<repo>/actions/runs/<run-id>/annotations --jq 'length'
   ```

   期望结果是 `0`。

---

## 4. 定期巡检

GitHub 大约每年弃用一代 Node 运行时。建议**每个上游版本同步时顺手做一次**：

```bash
# 列出所有工作流用到的 action 及版本，人工比对第 1 节表格
grep -rhn 'uses:' .github/workflows/ | sed -E 's/^[[:space:]]*//' | sort -u
```

也可以在仓库 Settings → Code security 里开启 **Dependabot version updates**
对 `github-actions` 生态的自动升级 PR。

---

## 5. 写工作流时的其它约定

| 约定 | 原因 |
| --- | --- |
| 固定 `runs-on: ubuntu-24.04` | 不写 `ubuntu-latest`，避免镜像静默切换导致行为漂移 |
| 每个 job 都设 `timeout-minutes` | 防止卡死占用额度 |
| 显式写 `permissions:` | 默认最小权限，部署 job 才申请 `pages: write` / `id-token: write` |
| 部署类工作流设 `concurrency` | 避免并发部署出现半套资源 |
| 不用 `@master` / `@main` 引用第三方 action | 必须用版本标签 |

---

## 6. 已知的历史问题

| 时间 | 问题 | 修复 |
| --- | --- | --- |
| 2026-12 | 演示站工作流用 `upload-pages-artifact@v3` + `deploy-pages@v4`，触发 Node 20 弃用警告 | 双双升到 `v5`；随后演示站并入 `release.yml` 的 `demo` job |

> 新增条目请追加在表末，写清「现象 + 根因 + 修复」。
