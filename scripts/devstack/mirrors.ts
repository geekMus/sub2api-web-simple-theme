/**
 * scripts/devstack/mirrors.ts —— 下载源
 * ======================================
 *
 * 默认只连官方源（Maven Central / github.com）。第三方加速站的可用性与
 * 内容完整性不受我们控制，想加速就自己配，且每项只能配 1 个：
 *   STACK_MIRROR_GITHUB   GitHub 加速前缀
 *   STACK_MIRROR_MAVEN    Maven 仓库地址
 *   STACK_MIRROR_GIT      git ls-remote 加速前缀
 * 留空或写 off 表示官方源；配多个（逗号分隔）视为配置错误直接报错。
 * 镜像前缀只接受 https://：镜像内容会被解压并执行，不接受明文 http。
 */

function readMirror(name: string, validate?: (value: string) => string): string | null {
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

function asUrlPrefix(value: string): string {
  const trimmed = value.replace(/\/+$/, '')
  // 只允许 https：镜像内容随后会被解压执行，明文 http 允许中间人替换
  if (!/^https:\/\//i.test(trimmed)) {
    throw new Error('镜像地址必须使用 https://（不接受 http），当前为：' + value)
  }
  return trimmed
}

function joinProxy(prefix: string, url: string): string {
  return prefix + '/' + url
}

/** GitHub 资源候选地址：配置了镜像则镜像优先、官方兜底 */
export function githubUrls(url: string): string[] {
  const proxy = readMirror('STACK_MIRROR_GITHUB', asUrlPrefix)
  return proxy ? [joinProxy(proxy, url), url] : [url]
}

/** Maven Central 构件候选地址（镜像仓库路径结构与 Central 相同） */
export function mavenUrls(url: string): string[] {
  const mirror = readMirror('STACK_MIRROR_MAVEN', asUrlPrefix)
  if (!mirror) return [url]
  return [url.replace(/^https:\/\/repo1\.maven\.org\/maven2/, mirror), url]
}

/** 上游 git 仓库候选地址 */
export function gitUrls(url: string): string[] {
  const proxy = readMirror('STACK_MIRROR_GIT', asUrlPrefix)
  return proxy ? [joinProxy(proxy, url), url] : [url]
}

function describeOne(name: string, directLabel: string): string {
  try {
    const value = readMirror(name, asUrlPrefix)
    return value ? value + ' → ' + directLabel : directLabel
  } catch (error) {
    return '配置错误（' + (error instanceof Error ? error.message : String(error)).split('\n')[0] + '）'
  }
}

/** 供 status 展示当前生效的下载源配置 */
export function describeMirrors(): string[] {
  return [
    'GitHub：' + describeOne('STACK_MIRROR_GITHUB', '官方直连'),
    'Maven ：' + describeOne('STACK_MIRROR_MAVEN', 'Maven Central'),
    'Git   ：' + describeOne('STACK_MIRROR_GIT', '官方直连'),
  ]
}
