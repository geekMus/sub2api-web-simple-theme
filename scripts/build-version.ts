#!/usr/bin/env bun
/**
 * scripts/build-version.ts —— 构建后写入可查询的版本信息
 * =====================================================
 *
 * 在 `vite build` 之后运行，只写 `dist/`，不改源码、不影响页面视觉：
 *   - dist/version.json                         部署版本快照（前端/上游版本、commit、构建时间）
 *   - dist/index.html 追加构建 meta / 内联 JSON   供查看源码或脚本读取
 *
 * 字段：frontendVersion、upstreamVersion、upstreamRef、upstreamSyncedAt、
 *       license、repository、commit、branch、buildTime。
 *
 * 用法：bun scripts/build-version.ts（已接在 bun run build 末尾）
 */

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'dist')
const INDEX = join(DIST, 'index.html')
const BLOCK_START = '<!-- @build-version:start -->'
const BLOCK_END = '<!-- @build-version:end -->'

interface PackageJson {
  name: string
  version: string
  license?: string
  repository?: string | { url?: string }
}
interface UpstreamLock {
  version: string
  ref: string
  syncedAt?: string
}

function fail(message: string): never {
  console.error('[build-version] ' + message)
  process.exit(1)
}

function git(args: string[]): string {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}

function repoUrlOf(pkg: PackageJson): string {
  const raw = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url ?? ''
  return raw.replace(/^git\+/, '').replace(/^git@github\.com:/, 'https://github.com/').replace(/\.git$/, '')
}

function main(): void {
  if (!existsSync(INDEX)) fail('找不到 dist/index.html，请先运行 vite build')
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as PackageJson
  const lock = JSON.parse(readFileSync(join(ROOT, 'upstream.lock.json'), 'utf8')) as UpstreamLock

  const info = {
    name: pkg.name,
    frontendVersion: pkg.version,
    upstreamVersion: lock.version,
    upstreamRef: lock.ref,
    upstreamSyncedAt: lock.syncedAt ?? null,
    license: pkg.license ?? null,
    repository: repoUrlOf(pkg),
    commit: git(['rev-parse', 'HEAD']) || null,
    branch: git(['rev-parse', '--abbrev-ref', 'HEAD']) || null,
    buildTime: new Date().toISOString(),
  }

  writeFileSync(join(DIST, 'version.json'), JSON.stringify(info, null, 2) + '\n', 'utf8')

  // version / upstream-version 已在源码 index.html 的 @attribution 块里，构建时只补构建级字段
  const meta = [
    '    <meta name="build-commit" content="' + (info.commit ?? 'unknown') + '" />',
    '    <meta name="build-time" content="' + info.buildTime + '" />',
    '    <script type="application/json" id="app-version-info">' + JSON.stringify(info) + '</script>',
  ].join('\n')
  const block = BLOCK_START + '\n' + meta + '\n    ' + BLOCK_END

  let html = readFileSync(INDEX, 'utf8')
  const start = html.indexOf(BLOCK_START)
  const end = html.indexOf(BLOCK_END)
  if (start >= 0 && end > start) {
    html = html.slice(0, start) + block + html.slice(end + BLOCK_END.length)
  } else {
    html = html.replace('</head>', block + '\n  </head>')
  }
  writeFileSync(INDEX, html, 'utf8')
  console.log('[build-version] 已写入 dist/version.json 与构建 meta（' + info.frontendVersion + ' / 上游 ' + info.upstreamVersion + '）')
}

main()
