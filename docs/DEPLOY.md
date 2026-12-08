# 部署

构建产物是**纯静态文件**，部署只有两件事：**SPA 回退** + **接口反向代理**。
**部署与运行时不需要 Node**（Node 只在构建阶段用），也不需要在本项目里跑任何服务端进程。

---

## 1. 构建

```bash
bun install
bun run build      # 产物在 dist/
```

`bun run build` 依次执行：归属信息同步 → `vue-tsc` 类型检查 → `vite build` → 写入版本文件。
任何一步失败都会中断，不会产出半成品。

产物结构：

```text
dist/
├── index.html          入口（已注入版本与归属 meta）
├── assets/             JS / CSS / 字体，文件名带内容哈希
├── version.json        版本、commit、上游版本、构建时间
└── favicon 等静态资源
```

**同一次构建的 `index.html` 与 `assets/` 必须一起发布**：资源文件名带哈希，混用会出现白屏。

---

## 2. 静态托管 + SPA 回退

路由用的是 HTML5 history 模式，用户直接访问或刷新 `/dashboard` 这类深链接时，
服务器必须回退到 `index.html`，否则 404。

Nginx：

```nginx
server {
  listen 80;
  root /var/www/sub2api-theme/dist;

  # 深链接回退到入口
  location /      { try_files $uri $uri/ /index.html; }

  # 接口反向代理到 sub2api 后端
  location /api   { proxy_pass http://127.0.0.1:8891; }
  location /v1    { proxy_pass http://127.0.0.1:8891; }
  location /setup { proxy_pass http://127.0.0.1:8891; }
}
```

其它静态服务器等价配置：回退规则指向 `index.html`，并把 `/api`、`/v1`、`/setup` 转发到后端。
Caddy 可用 `try_files {path} /index.html`；对象存储（OSS / COS / S3）把 404 错误页指向 `index.html`。

> **子路径部署**（例如 `https://example.com/theme/`）需要在构建时指定 base，
> 且 `--base` 必须直接传给 vite（`bun run build` 是命令链，接不住这个参数）：
>
> ```bash
> bun scripts/sync-attribution.ts
> bunx vue-tsc --noEmit
> bunx vite build --base /theme/ --outDir dist --emptyOutDir
> bun scripts/build-version.ts
> ```

---

## 3. 接口地址

默认走**同源** `/api/v1`，配合上面的反向代理即可，无需额外配置。

需要跨域时，在构建前用环境变量指定：

| 变量 | 默认 | 作用 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | 同源 `/api/v1` | 浏览器业务请求前缀 |
| `VITE_WS_BASE_URL` | 从 API 地址推导 | 运维实时 QPS 的 WebSocket 主机 |
| `VITE_USAGE_LOOKBACK_DAYS` | `7` | 使用记录可选历史窗口（自然日，含今天） |

这些值在**构建时**写入前端产物，改完必须重新构建；运行期改无效。
完整变量说明见 [DEVSTACK.md](./DEVSTACK.md#环境配置)。

跨域部署时后端要放行对应 Origin 与凭据，否则登录态 Cookie / Authorization 会被浏览器拦下。

---

## 4. 验证部署

构建会写出 `dist/version.json`，并在 `index.html` 的 meta 里注入同样信息。

```bash
curl https://your-domain/version.json
```

```json
{
  "name": "sub2api-web-simple-theme",
  "versionScheme": "upstream-date",
  "frontendVersion": "0.2.28-2026.12.08",
  "release": true,
  "commit": "66878c8",
  "branch": "main",
  "buildTime": "2026-12-08T10:00:00.000Z",
  "upstreamVersion": "0.2.28",
  "upstreamRef": "aa5d53fe",
  "license": "LGPL-3.0-or-later"
}
```

字段含义：`frontendVersion` 是本项目版本，`upstreamVersion` / `upstreamRef` 是所基于的上游版本与 commit，
`release: false` 表示这是带 `+dev` 后缀的开发构建。

上线后按顺序确认：

1. `/version.json` 是本次构建的版本；
2. 直接打开并刷新一个深链接（如 `/dashboard`）能正常渲染，说明回退规则生效；
3. 登录一次，说明反代与接口地址正确；
4. 打开浏览器控制台看有无 404 资源，确认 `index.html` 与 `assets/` 同批次。

---

## 5. 升级与回滚

升级：重新构建 → 覆盖 `dist/`（建议先备份旧目录或按版本保留多份）→ 刷新 CDN。

```bash
bun install
bun run build
rsync -a --delete dist/ /var/www/sub2api-theme/dist/
```

回滚：把上一份 `dist/` 目录换回来即可。因为是纯静态产物，回滚没有数据库或运行时状态需要处理。

> 版本号规则、发版流程与产物说明见 [DEVELOPMENT.md](./DEVELOPMENT.md#7-构建与发版)。

---

## 6. 演示站

想在 GitHub Pages 上跑一个不需要后端的在线演示，见 [DEMO.md](./DEMO.md)。
演示站的数据全部在浏览器内存里，与生产部署互不影响。
