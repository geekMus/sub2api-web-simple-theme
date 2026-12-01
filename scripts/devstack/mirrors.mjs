/**
 * scripts/devstack/mirrors.mjs —— 下载镜像源
 * ==========================================
 *
 * 首次 `pnpm dev` 要拉三样东西：PostgreSQL（Maven Central 的 zonky 包）、
 * Redis（GitHub Release）、后端二进制（GitHub Release）。
 * 上游源码按需拉取（codeload 归档，走 githubUrls），不在 `pnpm dev` 里。
 * 国内网络直连这几处经常很慢，所以默认**加速站优先、直连兜底**：
 * 某个源连不上、卡死或速度太慢都会自动换下一个。
 *
 * 覆盖方式（写在 .env / .env.local 或环境变量里）：
 *   STACK_MIRROR_GITHUB   GitHub 加速前缀，逗号分隔；给 off 表示只用直连
 *   STACK_MIRROR_MAVEN    Maven 仓库地址，逗号分隔；给 off 表示只用 Maven Central
 *   STACK_MIRROR_GIT      git ls-remote（解析 ref 用）的加速前缀，逗号分隔；给 off 表示只用直连
 */

/**
 * 默认 GitHub 文件加速前缀（顺序即优先级）。
 *
 * 第一个是自建的 github.geekmus.com：Cloudflare 边缘直接给字节，实测比公共加速站快，
 * 支持 releases/download、archive、raw、blob。注意它**不支持 git 协议**
 * （/info/refs 会返回 400），所以 clone 上游仓库另有一组 DEFAULT_GIT_PROXIES。
 */
const DEFAULT_GITHUB_PROXIES = ['https://github.geekmus.com/', 'https://gh-proxy.com/', 'https://ghfast.top/']

/**
 * 默认 git 加速前缀（只在解析 ref 的 `git ls-remote` 里用到）。
 *
 * github.geekmus.com 只代理单文件，不支持 git-upload-pack，所以这里不含它；
 * 只放实测支持 git 协议的公共加速站。
 * 上游源码本身走 codeload 归档，用的是 githubUrls（含自建站），不经过这里。
 */
const DEFAULT_GIT_PROXIES = ['https://gh-proxy.com/', 'https://ghfast.top/']

/** 默认 Maven 镜像（阿里云最快；华为云作为备用） */
const DEFAULT_MAVEN_MIRRORS = [
  'https://maven.aliyun.com/repository/public',
  'https://repo.huaweicloud.com/repository/maven',
]

/** 表示「不要镜像」的取值 */
const OFF_VALUES = new Set(['off', 'none', 'direct', '0', 'false'])

function splitList(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

function isOff(value) {
  return OFF_VALUES.has(value.toLowerCase())
}

/** 把加速前缀拼到完整 URL 前面，例如 https://gh-proxy.com/ + https://github.com/a/b */
function joinProxy(prefix, url) {
  return prefix.replace(/\/+$/, '') + '/' + url
}

function dedupe(list) {
  return [...new Set(list.filter(Boolean))]
}

/**
 * GitHub 资源的候选地址。
 *
 * **加速站优先，直连兜底**：国内直连 GitHub 常见「连得上但几十 KB/s」，
 * 把直连排在最前面会一直用最慢的那个源（下载逻辑只有失败/太慢才换源，
 * 而慢速判定要等一段时间，体验上就是「很慢」）。所以默认先走加速站。
 *
 * STACK_MIRROR_GITHUB 有值时只用自定义加速站（顺序即优先级），直连垫底。
 */
export function githubUrls(url) {
  const custom = splitList(process.env.STACK_MIRROR_GITHUB)
  if (custom.length) {
    const proxies = custom.filter((item) => !isOff(item))
    if (!proxies.length) return [url]
    return dedupe([...proxies.map((prefix) => joinProxy(prefix, url)), url])
  }
  return dedupe([...DEFAULT_GITHUB_PROXIES.map((prefix) => joinProxy(prefix, url)), url])
}

/**
 * Maven Central 构件的候选地址（PostgreSQL 的 zonky 便携包）。
 * 镜像仓库的路径结构与 Maven Central 相同，直接替换前缀即可。
 */
export function mavenUrls(url) {
  const custom = splitList(process.env.STACK_MIRROR_MAVEN)
  const mirrors = custom.length
    ? custom.filter((item) => !isOff(item))
    : DEFAULT_MAVEN_MIRRORS
  const remapped = mirrors.map((base) =>
    url.replace(/^https:\/\/repo1\.maven\.org\/maven2/, base.replace(/\/+$/, '')),
  )
  return dedupe([...remapped, url])
}

/**
 * 上游 git 仓库的候选地址。
 * 同样是加速站优先、直连兜底（理由见 githubUrls）。
 * STACK_MIRROR_GIT 有值时只用自定义加速站，直连垫底。
 */
export function gitUrls(url) {
  const custom = splitList(process.env.STACK_MIRROR_GIT)
  if (custom.length) {
    const proxies = custom.filter((item) => !isOff(item))
    if (!proxies.length) return [url]
    return dedupe([...proxies.map((prefix) => joinProxy(prefix, url)), url])
  }
  return dedupe([...DEFAULT_GIT_PROXIES.map((prefix) => joinProxy(prefix, url)), url])
}

/** 供日志/doctor 展示当前生效的镜像配置 */
export function describeMirrors() {
  const lines = []
  const gh = splitList(process.env.STACK_MIRROR_GITHUB)
  lines.push(
    'GitHub 加速：' +
      (gh.length ? (gh.every(isOff) ? '仅直连（已关闭）' : gh.join(' , ')) : DEFAULT_GITHUB_PROXIES.join(' → ') + ' → 直连'),
  )
  const mv = splitList(process.env.STACK_MIRROR_MAVEN)
  lines.push(
    'Maven 镜像：' +
      (mv.length ? (mv.every(isOff) ? '仅 Maven Central（已关闭）' : mv.join(' , ')) : DEFAULT_MAVEN_MIRRORS.join(' → ')),
  )
  const git = splitList(process.env.STACK_MIRROR_GIT)
  lines.push(
    'Git 加速：' +
      (git.length ? (git.every(isOff) ? '仅直连（已关闭）' : git.join(' , ')) : DEFAULT_GIT_PROXIES.join(' → ') + ' → 直连'),
  )
  return lines
}
