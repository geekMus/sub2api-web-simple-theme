# 部署与反向代理

本页只写**实测验证过**的部署结论。开发栈见 [DEVSTACK.md](./DEVSTACK.md)，启动链路见 [ARCHITECTURE.md](./ARCHITECTURE.md)。

## 两种部署形态

| 形态 | 谁提供页面 | 适用 |
| --- | --- | --- |
| 独立静态站点 | Nginx / 任意静态服务器托管 `dist/` | 本仓库的标准部署方式 |
| 后端内嵌前端 | 后端自己发（`web.HasEmbeddedFrontend()`） | 用上游官方镜像时；此时**不需要**本仓库的 dist |

两种形态的 API 契约相同：`/api/v1/**`、`/v1/**`、`/setup/**`。

## 前端需要被转发的路径

前端只发这三类请求，反代必须把它们送到后端：

| 路径 | 用途 | 是否必须 |
| --- | --- | --- |
| `/api/v1/**` | 全部业务接口 | 必须 |
| `/v1/**` | OpenAI 兼容网关（模型调用） | 必须 |
| `/setup/**` | 安装向导（首次部署时） | 首次部署必须，之后可不配 |

其余路径（`/assets/**`、`/dashboard` 等）都由静态服务器自己处理。

## 必须配的两件事

### 1. SPA 回退

路由是 HTML5 history 模式。**只配静态文件、不配回退时，直接访问或刷新子路由会 404**——
实测裸静态服务器下 `/` 返回 200 而 `/dashboard` 返回 404。

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

### 2. API 反代

```nginx
location /api   { proxy_pass http://127.0.0.1:8080; }
location /v1    { proxy_pass http://127.0.0.1:8080; }
location /setup { proxy_pass http://127.0.0.1:8080; }
```

> `location` 与 `proxy_pass` **都不要带尾部斜杠**。带斜杠会改写 URI 前缀
> （`/api/v1/x` → `/v1/x`），后端直接 404。

## WebSocket（容易漏）

管理端「实时 QPS / 指标推送」走 WebSocket：

```
/api/v1/admin/ops/ws/qps
```

浏览器无法给 WebSocket 设 `Authorization` 头，所以 token 通过 `Sec-WebSocket-Protocol`
传（`["sub2api-admin", "jwt.<token>"]`）。

**Nginx 必须显式转发 Upgrade 头**，否则握手失败、实时面板一直显示未连接：

```nginx
location /api/v1/admin/ops/ws/ {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 3600s;   # 长连接，别让 60s 默认值掐断
}
```

也可以直接在 `/api` 那一层统一加 `proxy_http_version 1.1` + 两个 `proxy_set_header`，
对普通 HTTP 请求无害。

> **开发态同样需要**：`vite.config.ts` 的 `server.proxy['/api']` 必须带 `ws: true`。
> 不加时升级请求会被 dev server 当普通 HTTP 处理，实测经反代的 WebSocket 握手
> 直接连不上（curl 返回 000），而直连后端是 401（说明端点本身正常）。

## 跨域与 Host 白名单

| 场景 | 配置 |
| --- | --- |
| 前端与后端同域（推荐，Nginx 反代） | 不用配任何 CORS |
| 前端独立域名、直连后端 | 后端配 `CORS allowed_origins`；或前端设 `VITE_API_BASE_URL` 指向后端 |
| 通过反代域名访问 dev server | `VITE_ALLOWED_HOSTS=<域名>`，逗号分隔 |

`VITE_ALLOWED_HOSTS` 实测行为：未配置时自定义 Host 返回 **403**
（`Blocked request. This host is not allowed.`）；加入白名单后同一 Host 返回 200，
未列出的 Host 仍 403。

## 环境变量

| 变量 | 作用 | 默认 |
| --- | --- | --- |
| `VITE_DEV_PROXY_TARGET` | dev / preview 反代目标 | `http://localhost:8080` |
| `VITE_API_BASE_URL` | API 基地址（绝对 URL 或路径） | `/api/v1` |
| `VITE_WS_BASE_URL` | WebSocket 基地址（跨域部署时用） | 同源 |
| `VITE_ALLOWED_HOSTS` | dev server Host 白名单 | 空 |
| `VITE_DEV_PORT` | dev 端口 | `3000` |
| `VITE_PREVIEW_PORT` | preview 端口 | `4173` |
| `VITE_OUT_DIR` | 构建产物目录 | `dist` |

**同域部署（Nginx 反代）时上面这些都不用设**，前端默认走相对路径。

## 后端侧相关配置

以下在后端 `config.yaml` / 管理端设置里，不在本仓库：

| 项 | 说明 |
| --- | --- |
| `CORS allowed_origins` | 前后端不同域时必须配，否则跨域请求被拒 |
| `server.trusted_proxies` | 信任的反代地址，用于取真实客户端 IP |
| 信任反代传递的客户端 IP | 管理端「设置」里；开启后按 `X-Forwarded-For` 等头解析 |
| 自定义请求头名称 | CDN / 反代用了非标准头时在这里加 |

登录后接口按**用户账号**维度限流，与来源 IP 无关；公开接口按真实客户端 IP 计数，
回环与内网地址（反代内部转发地址）会自动跳过。所以正常反代不会把用户误限流。

## 依赖安全审查

`pnpm audit` 默认走 npmmirror，那个镜像没有 audit 端点会直接报错，必须指定官方源：

```bash
pnpm audit --registry=https://registry.npmjs.org
```

**判断标准**：只看**直接依赖**（`dependencies` 里的 24 个）是否干净。传递依赖里的漏洞
如果全部落在 dev 依赖（eslint / @typescript-eslint / tailwindcss / vite）就不影响发布——
它们只在构建期存在，不进 `dist/`。

许可证同理：本项目是 LGPL-3.0-or-later，不允许强 copyleft（GPL / AGPL / SSPL）混入生产依赖，
也不接受没有 license 声明的包。

### 已做的覆盖（`pnpm-workspace.yaml`）

pnpm 10 起**不再读 package.json 的 `pnpm` 字段**，overrides 必须写在 `pnpm-workspace.yaml`。

| 包 | 处理 | 原因 |
| --- | --- | --- |
| `xlsx` | alias 到 `@e965/xlsx@0.20.3` | npm 上官方包停在 0.18.5，含 2 个 high 漏洞且不再更新；该镜像是官方 CDN tarball 的原样拷贝 |

`xlsx` 用 alias 而不是改 import，是因为唯一使用点
`src/upstream/views/admin/UsageView.vue` 在只读区（脚本生成，手改会被覆盖）。

## 自检清单

部署完逐条打一遍：

```bash
# 1. 页面与 SPA 回退
curl -I https://你的域名/            # 200
curl -I https://你的域名/dashboard    # 200（不是 404）

# 2. 三条反代路径（/v1 未带 key 时 401 属正常）
curl -I https://你的域名/api/v1/settings/public   # 200
curl -I https://你的域名/v1/models                # 401
curl -I https://你的域名/setup/status             # 200

# 3. WebSocket（未认证返回 401 即说明能到后端；000/502 说明 Upgrade 没转发）
curl -i -m 5 -H "Connection: Upgrade" -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
  https://你的域名/api/v1/admin/ops/ws/qps
```

第 3 条实测基准：直连后端返回 `401 {"code":"UNAUTHORIZED"}` 表示链路通；
经反代返回 `000`（连不上）或 `502` 表示 Upgrade 头没配对。
