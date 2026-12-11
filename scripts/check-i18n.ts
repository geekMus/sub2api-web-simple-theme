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
 *   4.（可选）--unused：启发式列出「源码里完全找不到 key / 叶子名」的条目，仅提示不失败。
 *      动态拼接 key（如 t('keys.status.' + status)）会被误判，需人工确认。
 *
 * 用法：
 *   bun scripts/check-i18n.ts
 *   bun scripts/check-i18n.ts --json
 *   bun scripts/check-i18n.ts --unused
 */

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import zh from '../src/i18n/locales/zh'
import en from '../src/i18n/locales/en'
import zhAdmin from '../src/i18n/locales/zh/admin'
import enAdmin from '../src/i18n/locales/en/admin'
import zhAdminBase from '../src/i18n/locales/zh/admin/base'
import enAdminBase from '../src/i18n/locales/en/admin/base'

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

/**
 * 首屏只带 admin 子集，全量 admin 在进入管理端时按需加载；
 * 这里把两边拼回完整命名空间再比对，避免管理端文案脱离守卫。
 */
const zhFull = { ...zh, admin: zhAdmin }
const enFull = { ...en, admin: enAdmin }

const zhKeys = flatten(zhFull, '', new Map())
const enKeys = flatten(enFull, '', new Map())

/** 首屏子集必须与全量 admin 同名同值，否则用户端会先显示过时文案。 */
function collectLeafValues(node: unknown, prefix = '', out = new Map<string, string>()): Map<string, string> {
  if (typeof node === 'string') {
    out.set(prefix, node)
    return out
  }
  if (node && typeof node === 'object' && !Array.isArray(node)) {
    for (const [key, value] of Object.entries(node as Messages)) {
      collectLeafValues(value, prefix ? prefix + '.' + key : key, out)
    }
  }
  return out
}

function staleBaseKeys(base: unknown, full: Map<string, Entry>): string[] {
  return [...collectLeafValues(base, 'admin')]
    .filter(([key, value]) => full.get(key)?.value !== value)
    .map(([key]) => key)
}

const staleZhBase = staleBaseKeys(zhAdminBase, zhKeys).sort()
const staleEnBase = staleBaseKeys(enAdminBase, enKeys).sort()
const missingInEn = [...zhKeys.keys()].filter((key) => !enKeys.has(key)).sort()
const missingInZh = [...enKeys.keys()].filter((key) => !zhKeys.has(key)).sort()
const typeMismatch = [...zhKeys.keys()]
  .filter((key) => enKeys.has(key) && zhKeys.get(key)?.type !== enKeys.get(key)?.type)
  .sort()
const cjkInEn = [...enKeys.entries()]
  .filter(([, entry]) => entry.type === 'string' && CJK.test(entry.value || ''))
  .map(([key]) => key)
  .sort()

function readSourceText(): string {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src')
  const chunks: string[] = []
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name === 'assets') continue
        walk(full)
        continue
      }
      if (!/\.(vue|ts|tsx|js|mjs|cjs)$/.test(entry.name)) continue
      chunks.push(readFileSync(full, 'utf8'))
    }
  }
  walk(root)
  return chunks.join('\n')
}

const sourceText = process.argv.includes('--unused') ? readSourceText() : ''
const unusedCandidates = process.argv.includes('--unused')
  ? [...zhKeys.entries()]
      .filter(([key, entry]) => {
        if (entry.type !== 'string') return false
        if (sourceText.includes(key)) return false
        const leaf = key.split('.').pop() || key
        return !sourceText.includes(leaf)
      })
      .map(([key]) => key)
      .sort()
  : []

const result = {
  tool: 'check-i18n',
  ok: missingInEn.length === 0 && missingInZh.length === 0 && typeMismatch.length === 0 && cjkInEn.length === 0 && staleZhBase.length === 0 && staleEnBase.length === 0,
  zhKeys: zhKeys.size,
  enKeys: enKeys.size,
  missingInEn,
  missingInZh,
  typeMismatch,
  cjkInEn,
  staleAdminBase: { zh: staleZhBase, en: staleEnBase },
  unusedCandidates,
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
  if (staleZhBase.length > 0) console.error('  zh 首屏 admin 子集与全量不一致 ' + staleZhBase.length + ' 处：' + staleZhBase.slice(0, 12).join(', '))
  if (staleEnBase.length > 0) console.error('  en 首屏 admin 子集与全量不一致 ' + staleEnBase.length + ' 处：' + staleEnBase.slice(0, 12).join(', '))
  console.error('')
  console.error('修法：补齐语言包；文案优先放 src/composables/copy/*，通用 key 放 src/i18n/locales/{zh,en}。')
}

if (result.ok && process.argv.includes('--unused')) {
  console.log('启发式未使用 key 候选：' + unusedCandidates.length + ' 个' + (unusedCandidates.length ? '（动态 key 可能误报）' : ''))
  for (const key of unusedCandidates.slice(0, 40)) console.log('  - ' + key)
  if (unusedCandidates.length > 40) console.log('  ... 以及其余 ' + (unusedCandidates.length - 40) + ' 个')
}

if (!result.ok) process.exit(1)
