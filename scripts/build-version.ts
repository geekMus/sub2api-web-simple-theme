#!/usr/bin/env bun
/**
 * scripts/build-version.ts —— 构建后写入可查询的版本信息
 * =====================================================
 *
 * 版本规则：上游版本 + 日期（与 geekMus/MarkPic 的 CalVer 思路一致）
 *   发布：<上游版本>-YYYY.MM.DD / <上游版本>-YYYY.MM.DD.N（来自 git tag）
 *   开发：<上游版本>-YYYY.MM.DD+dev（没有 tag 时自动生成）
 *
 * 带上游版本是为了让人一眼看出这一版基于哪个 sub2api 上游：
 * 想要某个上游版本的最新修复、或最新上游的最新提交，都能直接挑。
 *
 * 在 `vite build` 之后运行，只写 `dist/`，不改源码、不影响页面视觉：
 *   - dist/version.json                         部署版本快照（前端 CalVer + commit + 构建时间 + 上游版本）
 *   - dist/index.html 追加构建 meta / 内联 JSON   供查看源码或脚本读取
 *
 * 用法：APP_VERSION=0.2.28-2026.12.08 bun scripts/build-version.ts（已接在 bun run build 末尾）
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveBranch, resolveBuildVersion, resolveCommit } from './lib/version.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'dist')
const INDEX = join(DIST, 'index.html')
const BLOCK_START = '<!-- @build-version:start -->'
const BLOCK_END = '<!-- @build-version:end -->'

interface PackageJson {
  name: string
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

function repoUrlOf(pkg: PackageJson): string {
  const raw = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url ?? ''
  return raw.replace(/^git\+/, '').replace(/^git@github\.com:/, 'https://github.com/').replace(/\.git$/, '')
}

function main(): void {
  if (!existsSync(INDEX)) fail('找不到 dist/index.html，请先运行 vite build')
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as PackageJson
  const lock = JSON.parse(readFileSync(join(ROOT, 'upstream.lock.json'), 'utf8')) as UpstreamLock

  const frontendVersion = resolveBuildVersion(process.env.APP_VERSION ?? '')
  const commit = resolveCommit()
  const branch = resolveBranch()
  const info = {
    name: pkg.name,
    versionScheme: 'upstream-date',
    frontendVersion,
    release: !frontendVersion.endsWith('+dev'),
    commit,
    branch,
    buildTime: new Date().toISOString(),
    upstreamVersion: lock.version,
    upstreamRef: lock.ref,
    upstreamSyncedAt: lock.syncedAt ?? null,
    license: pkg.license ?? null,
    repository: repoUrlOf(pkg),
  }

  writeFileSync(join(DIST, 'version.json'), JSON.stringify(info, null, 2) + '\n', 'utf8')

  // version / upstream-version 里的上游部分已在源码 index.html 的 @attribution 块里，这里补构建级字段
  const meta = [
    '    <meta name="version" content="' + info.frontendVersion + '" />',
    '    <meta name="build-commit" content="' + info.commit + '" />',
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
  const suffix = info.release ? '' : ' (dev)'
  console.log(
    '[build-version] ' + frontendVersion + suffix + ' · commit ' + commit + ' · 上游 ' + info.upstreamVersion +
      ' → dist/version.json 与构建 meta',
  )
}

main()
