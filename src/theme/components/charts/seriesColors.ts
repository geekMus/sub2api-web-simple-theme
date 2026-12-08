export interface SeriesColorTokens {
  brand: string
  ok: string
  warn: string
  danger: string
  ink2: string
  ink3: string
  brandText: string
}

function hashName(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0
  }
  return hash
}

/**
 * 以名称为 key 分配系列颜色：
 * - 同一张图内颜色不重复（冲突时线性探测下一个槽位）；
 * - 同名在不同渲染之间尽量稳定（先按名称排序再分配，哈希决定首选槽位）；
 * - 基础色不够时用固定色相序列补齐，仍然互不相同。
 */
export function createSeriesColorMap(names: string[], tokens: SeriesColorTokens): Map<string, string> {
  // 数据系列只用有色彩倾向的语义色；ink2 / ink3 是文字灰，
  // 一旦某个名称哈希到灰色槽位，整张环形图会发灰、看起来像没加载出来。
  const palette = [
    tokens.brand,
    tokens.ok,
    tokens.warn,
    tokens.danger,
  ]
  const unique = Array.from(new Set(names))
  let step = 0
  while (palette.length < unique.length) {
    const hue = (step * 47 + 200) % 360
    // 必须用逗号语法：zrender 解析 hsl 时会先去掉空格再按逗号拆分，空格写法会被判为非法色（渲染成黑）
    palette.push(`hsl(${hue}, 62%, 52%)`)
    step += 1
  }

  const map = new Map<string, string>()
  const used = new Set<number>()
  for (const name of [...unique].sort()) {
    let slot = hashName(name) % palette.length
    while (used.has(slot)) slot = (slot + 1) % palette.length
    used.add(slot)
    map.set(name, palette[slot])
  }
  return map
}
