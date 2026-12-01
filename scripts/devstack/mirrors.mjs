/**
 * scripts/devstack/mirrors.mjs —— 下载源
 * ======================================
 *
 * 首次 `pnpm dev` 要拉三样东西：PostgreSQL（Maven Central 的 zonky 包）、
 * Redis（GitHub Release）、后端二进制（GitHub Release）。
 * 上游源码按需拉取（codeload 归档，走 githubUrls），不在 `pnpm dev` 里。
 *
 * **默认只连官方源**：第三方加速站的可用性、带宽和内容完整性都不受我们控制，
 * 默认依赖它们等于把构建前提交给别人的服务器。想加速时自己配，且只配一个。
 *
 * 配置方式（写在根目录 .env 或环境变量里，三项互相独立）：
 *   STACK_MIRROR_GITHUB   GitHub 加速前缀，**只能填 1 个**
 *   STACK_MIRROR_MAVEN    Maven 仓库地址，**只能填 1 个**
 *   STACK_MIRROR_GIT      git ls-remote（解析 ref 用）的加速前缀，**只能填 1 个**
 *
 * 三项都可以留空或写 off 表示「用官方源」（与不配置等价）。
 * 填了多个（用逗号分隔）会被当作配置错误直接报错——列表式的多镜像回退
 * 既难排查又会让每次下载都先去撞已知不通的站点，不如明确要求只配一个。
 */

/**
 * 单个镜像配置项。
 * 返回 null 表示该来源没有配置（走官方源）；配置非法时抛错。
 *
 * @param {string} name 环境变量名，用于错误提示
 * @param {(value: string) => string} [validate] 额外校验，返回规整后的值
 */
function readMirror(name, validate) {
  const raw = String(process.env[name] || '').trim()
  if (!raw) return null
  const items = raw.split(',').map((item) => item.trim()).filter(Boolean)
  if (!items.length) return null
  if (items.length > 1) {
    throw new Error(
      name + ' 只能配置 1 个镜像，当前配置了 ' + items.length + ' 个：' + items.join(' , ') +
      '\n请只保留一个，或留空 / 写 off 以使用官方源。',
    )
  }
  const value = items[0]
  if (['off', 'none', 'direct', '0', 'false'].includes(value.toLowerCase())) return null
  return validate ? validate(value) : value
}

/** 校验并规整一个 URL 前缀（去掉末尾斜杠） */
function asUrlPrefix(value) {
  const trimmed = value.replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error('镜像地址必须以 http:// 或 https:// 开头，当前为：' + value)
  }
  return trimmed
}

/** 把加速前缀拼到完整 URL 前面，例如 https://gh-proxy.com/ + https://github.com/a/b */
function joinProxy(prefix, url) {
  return prefix + '/' + url
}

/**
 * GitHub 资源的候选地址。
 *
 * 默认只有官方地址；配置了 STACK_MIRROR_GITHUB 时镜像优先、官方兜底
 * （镜像挂了还能继续下载，不至于整个启动失败）。
 */
export function githubUrls(url) {
  const proxy = readMirror('STACK_MIRROR_GITHUB', asUrlPrefix)
  return proxy ? [joinProxy(proxy, url), url] : [url]
}

/**
 * Maven Central 构件的候选地址（PostgreSQL 的 zonky 便携包）。
 * 镜像仓库的路径结构与 Maven Central 相同，直接替换前缀即可。
 */
export function mavenUrls(url) {
  const mirror = readMirror('STACK_MIRROR_MAVEN', asUrlPrefix)
  if (!mirror) return [url]
  return [url.replace(/^https:\/\/repo1\.maven\.org\/maven2/, mirror), url]
}

/**
 * 上游 git 仓库的候选地址。
 * 与 githubUrls 同样的策略：默认官方，配置后镜像优先、官方兜底。
 */
export function gitUrls(url) {
  const proxy = readMirror('STACK_MIRROR_GIT', asUrlPrefix)
  return proxy ? [joinProxy(proxy, url), url] : [url]
}

/** 描述单个来源当前生效的配置 */
function describeOne(name, directLabel) {
  try {
    const value = readMirror(name, asUrlPrefix)
    return value ? value + ' → ' + directLabel : directLabel
  } catch (error) {
    return '配置错误（' + error.message.split('\n')[0] + '）'
  }
}

/** 供日志/doctor 展示当前生效的下载源配置 */
export function describeMirrors() {
  return [
    'GitHub：' + describeOne('STACK_MIRROR_GITHUB', '官方直连'),
    'Maven ：' + describeOne('STACK_MIRROR_MAVEN', 'Maven Central'),
    'Git   ：' + describeOne('STACK_MIRROR_GIT', '官方直连'),
  ]
}
