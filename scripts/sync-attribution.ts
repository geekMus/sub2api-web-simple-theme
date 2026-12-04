#!/usr/bin/env bun
/**
 * scripts/sync-attribution.ts —— 生成「页面不展示、但可查」的归属信息
 * =====================================================
 *
 * 单一数据来源：
 *   - package.json       名称 / 版本 / 描述 / 许可证 / 作者 / 仓库地址
 *   - NOTICE             项目与上游的版权年份、版权持有人
 *   - upstream.lock.json 上游仓库、版本、commit ref
 *
 * 生成三类产物（页面视觉零影响）：
 *   - src/utils/attribution.generated.ts  运行时 banner / window 对象的常量
 *   - public/humans.txt                   人类可读的 credits（humanstxt.org 约定）
 *   - index.html 中 @attribution 标记块     注释 / meta / JSON-LD / body data 属性
 *
 * 用法（仓库根目录）：
 *   bun scripts/sync-attribution.ts            # 生成/更新
 *   bun scripts/sync-attribution.ts --check    # 只校验是否过期（CI 用），过期 exit 1
 *   bun scripts/sync-attribution.ts --help
 *
 * 退出码：0 成功 / 1 校验失败（--check）/ 2 脚本自身错误
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CHECK = process.argv.includes('--check')
const HELP = process.argv.includes('--help')

const HEAD_START = '<!-- @attribution:start -->'
const HEAD_END = '<!-- @attribution:end -->'
const BODY_START = '<!-- @attribution:body-start -->'
const BODY_END = '<!-- @attribution:body-end -->'
/** 页面标题里的产品名；品牌名不在 package.json 里，单独维护。 */
const TITLE = 'Sub2API 用户端 simple-theme'
/** 版权起始年份缺失时的兜底（正常从 NOTICE 解析）。 */
const FALLBACK_START_YEAR = 2026

interface PackageJson {
  name: string
  description?: string
  license?: string
  author?: string | { name?: string }
  repository?: string | { url?: string }
}

interface UpstreamLock {
  repo: string
  ref: string
  version: string
}

function readText(file: string): string {
  return readFileSync(join(ROOT, file), 'utf8')
}

function readJson<T>(file: string): T {
  return JSON.parse(readText(file)) as T
}

function fail(message: string): never {
  console.error('[attribution] ' + message)
  process.exit(2)
}

function repoUrlOf(pkg: PackageJson): string {
  const raw = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url ?? ''
  return raw
    .replace(/^git\+/, '')
    .replace(/^git@github\.com:/, 'https://github.com/')
    .replace(/\.git$/, '')
    .trim()
}

function authorNameOf(pkg: PackageJson): string {
  const raw = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name ?? ''
  return raw.replace(/\s*\(.*\)\s*$/, '').trim()
}

function licenseUrlOf(license: string): string {
  const urls: Record<string, string> = {
    'LGPL-3.0-or-later': 'https://www.gnu.org/licenses/lgpl-3.0.html',
    'LGPL-3.0-only': 'https://www.gnu.org/licenses/lgpl-3.0.html',
    'GPL-3.0-or-later': 'https://www.gnu.org/licenses/gpl-3.0.html',
    MIT: 'https://opensource.org/licenses/MIT',
    'Apache-2.0': 'https://www.apache.org/licenses/LICENSE-2.0',
  }
  return urls[license] ?? license
}

/** 从 NOTICE 解析项目与上游的版权信息（NOTICE 是版权持有人/起始年份的唯一来源）。 */
function parseNotice(): {
  project: { startYear: number; holder: string }
  upstream: { year: number; holder: string }
} {
  const text = readText('NOTICE')
  const projectMatch = text.match(/Copyright \(c\) (\d{4}) (.+)/i)
  const upstreamIndex = text.indexOf('sub2api -')
  const upstreamMatch = upstreamIndex >= 0
    ? text.slice(upstreamIndex).match(/Copyright \(c\) (\d{4}) (.+)/i)
    : null
  if (!projectMatch || !upstreamMatch) {
    fail('无法从 NOTICE 解析出版权信息（需要 "Copyright (c) <year> <holder>" 行）')
  }
  return {
    project: { startYear: Number(projectMatch[1]), holder: projectMatch[2].trim() },
    upstream: { year: Number(upstreamMatch[1]), holder: upstreamMatch[2].trim() },
  }
}

/** 版权年份区间：起始年 == 当前年时只写一个年份，跨年后自动变成 "2026-2027"。 */
function copyrightOf(startYear: number, holder: string, currentYear: number): string {
  const range = startYear >= currentYear ? String(startYear) : startYear + '-' + currentYear
  return 'Copyright (c) ' + range + ' ' + holder
}

function replaceBetween(source: string, startMarker: string, endMarker: string, content: string): string {
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker)
  if (start < 0 || end < 0 || end < start) {
    fail('index.html 缺少归属标记：' + startMarker + ' / ' + endMarker)
  }
  // 保留结束标记所在行的缩进，避免生成后标记跑到行首
  const endLineStart = source.lastIndexOf('\n', end) + 1
  const endIndent = source.slice(endLineStart, end)
  return source.slice(0, start + startMarker.length) + '\n' + content + '\n' + endIndent + source.slice(end)
}

function indent(text: string, spaces: number): string {
  const pad = ' '.repeat(spaces)
  return text
    .split('\n')
    .map((line) => (line.length ? pad + line : ''))
    .join('\n')
}

function tsString(value: string): string {
  return "'" + value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'"
}

const changes: string[] = []

function writeGenerated(file: string, content: string): void {
  let current: string | null = null
  try {
    current = readText(file)
  } catch {
    current = null
  }
  const same = current !== null && current.replace(/\r\n/g, '\n') === content
  if (same) return
  if (CHECK) {
    changes.push(file)
    return
  }
  const output = current && current.includes('\r\n') ? content.replace(/\n/g, '\r\n') : content
  writeFileSync(join(ROOT, file), output, 'utf8')
  changes.push(file)
}

function main(): void {
  if (HELP) {
    console.log(
      [
        '用法：bun scripts/sync-attribution.ts [--check|--help]',
        '',
        '生成/校验隐形归属信息：src/utils/attribution.generated.ts、public/humans.txt、index.html 的 @attribution 块。',
        '--check 只校验不改文件，过期时 exit 1。',
      ].join('\n'),
    )
    return
  }

  const pkg = readJson<PackageJson>('package.json')
  const lock = readJson<UpstreamLock>('upstream.lock.json')
  const notice = parseNotice()
  const currentYear = new Date().getFullYear()
  const repo = repoUrlOf(pkg)
  if (!repo) fail('package.json 缺少 repository.url')
  const author = authorNameOf(pkg) || notice.project.holder
  const license = pkg.license ?? 'LGPL-3.0-or-later'
  const licenseUrl = licenseUrlOf(license)
  const projectCopyright = copyrightOf(
    notice.project.startYear || FALLBACK_START_YEAR,
    notice.project.holder,
    currentYear,
  )
  const upstreamCopyright = copyrightOf(notice.upstream.year, notice.upstream.holder, notice.upstream.year)
  const upstreamName = lock.repo.split('/').pop()?.replace(/\.git$/, '') ?? 'sub2api'
  const upstreamRepo = lock.repo.replace(/\.git$/, '')

  // 1) 运行时常量
  const generatedTs = [
    '// 该文件由 scripts/sync-attribution.ts 自动生成，请勿手工修改。',
    '// 更新：bun run attribution:sync；校验：bun run attribution:check',
    '// 数据来源：package.json、NOTICE、upstream.lock.json',
    '// 前端版本号属于构建产物（CalVer），由 scripts/build-version.ts 写入 /version.json，不固化在这里。',
    '',
    'export const ATTRIBUTION = {',
    '  name: ' + tsString(pkg.name) + ',',
    '  title: ' + tsString(TITLE) + ',',
    '  description: ' + tsString(pkg.description ?? '') + ',',
    '  repository: ' + tsString(repo) + ',',
    '  license: ' + tsString(license) + ',',
    '  licenseUrl: ' + tsString(licenseUrl) + ',',
    '  copyright: ' + tsString(projectCopyright) + ',',
    '  upstreamName: ' + tsString(upstreamName) + ',',
    '  upstreamRepository: ' + tsString(upstreamRepo) + ',',
    '  upstreamVersion: ' + tsString(lock.version) + ',',
    '  upstreamRef: ' + tsString(lock.ref) + ',',
    '  upstreamCopyright: ' + tsString(upstreamCopyright) + ',',
    '  generatedYear: ' + currentYear + ',',
    '} as const',
    '',
  ].join('\n')

  // 2) humans.txt
  const humans = [
    // 加 UTF-8 BOM：静态托管常把 .txt 作为 text/plain（不带 charset），
    // 浏览器会按系统区域编码（如 GBK）猜测，中文会乱码；BOM 可强制按 UTF-8 解码。
    '\uFEFF/* TEAM */',
    '  维护者: ' + author,
    '  仓库: ' + repo,
    '',
    '/* THANKS */',
    '  ' + upstreamName + ' 上游作者: ' + notice.upstream.holder,
    '  上游仓库: ' + upstreamRepo,
    '  上游版本: ' + lock.version + ' (' + lock.ref.slice(0, 12) + ')',
    '',
    '/* SITE */',
    '  项目: ' + pkg.name + '（' + TITLE + '）',
    '  前端版本: 由构建写入 /version.json（CalVer）',
    '  上游版本: ' + lock.version,
    '  上游 ref: ' + lock.ref,
    '  版权: ' + projectCopyright,
    '  许可证: ' + license,
    '  技术栈: Vue 3 / Vite 7 / TypeScript / Pinia / Tailwind',
    '',
  ].join('\n')

  // 3) index.html head + body
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: pkg.name,
    description: pkg.description ?? '',
    applicationCategory: 'WebApplication',
    license: licenseUrl,
    codeRepository: repo,
    author: { '@type': 'Person', name: author },
    isBasedOn: {
      '@type': 'SoftwareApplication',
      name: upstreamName,
      url: upstreamRepo,
      softwareVersion: lock.version,
      author: { '@type': 'Person', name: notice.upstream.holder },
    },
  }
  const headContent = [
    '    <!--',
    '      ' + pkg.name + ' — ' + TITLE,
    '      ' + projectCopyright + ' · ' + license,
    '      源码仓库: ' + repo,
    '      上游 UI: ' + upstreamName + ' (' + upstreamRepo + ') · ' + upstreamCopyright,
    '      本段由 scripts/sync-attribution.ts 生成；更新用 bun run attribution:sync，校验用 bun run attribution:check。',
    '    -->',
    '    <meta name="author" content="' + author + '" />',
    '    <meta name="copyright" content="' + projectCopyright + '" />',
    '    <meta name="license" content="' + license + '" />',
    '    <meta name="source" content="' + repo + '" />',
    '    <meta name="generator" content="Vite" />',
    '    <meta name="upstream-version" content="' + lock.version + '" />',
    '    <link rel="author" href="/humans.txt" type="text/plain" />',
    '    <link rel="license" href="' + licenseUrl + '" />',
    '    <script type="application/ld+json">',
    indent(JSON.stringify(ld, null, 2), 6),
    '    </script>',
  ].join('\n')
  const bodyContent =
    '  <body data-app="' + pkg.name +
    '" data-upstream-version="' + lock.version +
    '" data-upstream-ref="' + lock.ref +
    '" data-source="' + repo +
    '" data-license="' + license + '">'

  let index = readText('index.html')
  index = replaceBetween(index, HEAD_START, HEAD_END, headContent)
  index = replaceBetween(index, BODY_START, BODY_END, bodyContent)

  writeGenerated('src/utils/attribution.generated.ts', generatedTs)
  writeGenerated('public/humans.txt', humans)
  writeGenerated('index.html', index)

  if (CHECK) {
    if (changes.length) {
      console.error('[attribution] 归属信息已过期，请运行 bun run attribution:sync 并提交：')
      for (const file of changes) console.error('  - ' + file)
      process.exit(1)
    }
    console.log('[attribution] OK：符合 package.json / NOTICE / upstream.lock.json')
    return
  }

  if (changes.length) {
    console.log('[attribution] 已更新：' + changes.join(', '))
  } else {
    console.log('[attribution] 无需更新')
  }
}

main()
