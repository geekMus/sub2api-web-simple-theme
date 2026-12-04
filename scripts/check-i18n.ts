#!/usr/bin/env bun
/**
 * scripts/check-i18n.ts —— zh / en 语言包键集守卫
 * =====================================================
 *
 * 背景：语言包拆成多个命名空间、用 spread 拼装，单边加 key 不会报错，
 * 只有切到另一种语言才会露馅。项目不写单元测试，这里用脚本守住三条：
 *
 *   1. zh 与 en 的键集必须完全一致（缺键 / 多键都失败）；
 *   2. 同一 key 在两侧的类型必须一致（字符串 vs 嵌套对象）；
 *   3. en 的字符串值里不允许出现中文（语言包串行）。
 *
 * 用法：
 *   bun scripts/check-i18n.ts
 *   bun scripts/check-i18n.ts --json
 */

import zh from '../src/i18n/locales/zh'
import en from '../src/i18n/locales/en'

type Messages = Record<string, unknown>

interface Entry {
  type: 'string' | 'object' | 'other'
  value?: string
}

const CJK = /[\u4e00-\u9fff]/

function flatten(node: unknown, prefix = '', out = new Map<string, Entry>()): Map<string, Entry> {
  if (typeof node === 'string') {
    out.set(prefix, { type: 'string', value: node })
    return out
  }
  if (node && typeof node === 'object' && !Array.isArray(node)) {
    if (prefix) out.set(prefix, { type: 'object' })
    for (const [key, value] of Object.entries(node as Messages)) {
      flatten(value, prefix ? prefix + '.' + key : key, out)
    }
    return out
  }
  out.set(prefix, { type: 'other' })
  return out
}

const zhKeys = flatten(zh, '', new Map())
const enKeys = flatten(en, '', new Map())
const missingInEn = [...zhKeys.keys()].filter((key) => !enKeys.has(key)).sort()
const missingInZh = [...enKeys.keys()].filter((key) => !zhKeys.has(key)).sort()
const typeMismatch = [...zhKeys.keys()]
  .filter((key) => enKeys.has(key) && zhKeys.get(key)?.type !== enKeys.get(key)?.type)
  .sort()
const cjkInEn = [...enKeys.entries()]
  .filter(([, entry]) => entry.type === 'string' && CJK.test(entry.value || ''))
  .map(([key]) => key)
  .sort()

const result = {
  tool: 'check-i18n',
  ok: missingInEn.length === 0 && missingInZh.length === 0 && typeMismatch.length === 0 && cjkInEn.length === 0,
  zhKeys: zhKeys.size,
  enKeys: enKeys.size,
  missingInEn,
  missingInZh,
  typeMismatch,
  cjkInEn,
}

const json = process.argv.includes('--json')
if (json) {
  console.log(JSON.stringify(result, null, 2))
} else if (result.ok) {
  console.log('✓ i18n 键集一致：zh / en 各 ' + zhKeys.size + ' 个键，en 无中文残留')
} else {
  console.error('✗ i18n 键集不一致：')
  if (missingInEn.length > 0) console.error('  en 缺少 ' + missingInEn.length + ' 个键：' + missingInEn.slice(0, 12).join(', '))
  if (missingInZh.length > 0) console.error('  zh 缺少 ' + missingInZh.length + ' 个键：' + missingInZh.slice(0, 12).join(', '))
  if (typeMismatch.length > 0) console.error('  类型不一致 ' + typeMismatch.length + ' 个：' + typeMismatch.slice(0, 12).join(', '))
  if (cjkInEn.length > 0) console.error('  en 里出现中文 ' + cjkInEn.length + ' 处：' + cjkInEn.slice(0, 12).join(', '))
  console.error('')
  console.error('修法：补齐语言包；文案优先放 src/composables/copy/*，通用 key 放 src/i18n/locales/{zh,en}。')
}

if (!result.ok) process.exit(1)
