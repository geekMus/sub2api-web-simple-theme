#!/usr/bin/env node
const TICK = String.fromCharCode(96)
// 生成 GitHub Release 的更新说明：把「上一个 tag 到现在」的提交按类型分组。
//
// 为什么单独一个脚本：发版说明得能本地预览，不能只活在工作流里。
//   node scripts/release-notes.mjs --version 0.2.28-2026.12.08 --dry-run
//
// 分组规则：本仓库提交信息是 type(scope): 中文描述，按 type 归类；
// 也认中文前缀（新增：/修复：），认不出的归到「改进」，不塞进「其他」。
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { execFileSync } from 'node:child_process'
import { parseArgs } from 'node:util'

const repoRoot = process.cwd()

const HELP = [
  '用法: node scripts/release-notes.mjs --version <版本> [选项]',
  '',
  '把上一个 tag 到 HEAD 的提交按类型分组，生成 Release 更新说明。',
  '',
  '选项:',
  '  --version <号>       本次版本号（不带 v）',
  '  --from <tag>         从哪个 tag 开始算；默认自动找最近的 tag',
  '  --repo <owner/repo>  仓库，用于提交与 compare 链接；默认读 package.json',
  '  --upstream <版本>    上游 sub2api 版本，写进「上游基线」',
  '  --upstream-ref <sha> 上游 commit，写进「上游基线」',
  '  --asset-prefix <名>  产物文件名前缀，用于「产物」小节',
  '  --date <YYYY-MM-DD>  发布说明日期，默认 Asia/Shanghai 今天',
  '  --out <路径>         输出文件，默认 release-notes.md',
  '  --max <n>            每类最多列多少条，默认 40',
  '  --dry-run            只打印，不写文件',
  '  --github-output      把统计写进 $GITHUB_OUTPUT',
  '  -h, --help           显示帮助',
].join('\n')

const SECTIONS = [
  { key: 'features', title: '✨ 新功能', types: ['feat', 'feature', '新增', '功能'] },
  { key: 'improves', title: '🔧 改进', types: ['refactor', 'style', '改进', '优化', '调整', '重构'] },
  { key: 'fixes', title: '🐛 修复', types: ['fix', 'bugfix', 'hotfix', '修复'] },
  { key: 'perf', title: '⚡ 性能', types: ['perf', 'performance', '性能'] },
  { key: 'security', title: '🔒 安全', types: ['security', '安全'] },
  { key: 'others', title: '📦 其他', types: ['docs', 'chore', 'test', 'tests', 'build', 'ci', 'deps', 'release', '文档', '构建', '依赖', '发布'] },
]

const TYPE_TO_SECTION = new Map()
for (const section of SECTIONS) for (const type of section.types) TYPE_TO_SECTION.set(type, section.key)

const DEFAULT_SECTION = 'improves'

/** 合并提交、发版机器人提交、纯版本号提交都不进更新说明 */
function shouldSkip(subject) {
  const text = String(subject || "").trim()
  if (!text) return true
  if (/^merge\b/iu.test(text)) return true
  if (/^release\s+v/iu.test(text)) return true
  if (/^v?\d{4}\.\d{2}\.\d{2}\b/u.test(text)) return true
  return false
}

/** 一条提交主题 → { key, text } */
function classify(subject) {
  const cleaned = String(subject || "").replace(/\s*\[[^\]]*\]\s*$/u, "").trim()
  const conventional = /^([a-zA-Z]+)(?:\(([^)]*)\))?!?:\s*(.+)$/u.exec(cleaned)
  if (conventional) {
    const key = TYPE_TO_SECTION.get(conventional[1].toLowerCase())
    if (key) return { key: key, text: conventional[3].trim() }
  }
  const chinese = /^([^：:\s]{1,8})[：:]\s*(.*)$/u.exec(cleaned)
  if (chinese) {
    const key = TYPE_TO_SECTION.get(chinese[1].toLowerCase())
    const body = chinese[2].trim()
    return { key: key || DEFAULT_SECTION, text: body || cleaned }
  }
  return { key: DEFAULT_SECTION, text: cleaned }
}

function parseGitLog(text) {
  const commits = []
  for (const line of String(text || "").split("\n")) {
    if (!line.trim()) continue
    const parts = line.split("\t")
    const sha = String(parts[0] || "").trim()
    const subject = parts.slice(1).join("\t").trim()
    if (!subject) continue
    commits.push({ sha: sha, subject: subject })
  }
  return commits
}

function groupCommits(commits) {
  const groups = {}
  for (const section of SECTIONS) groups[section.key] = []
  for (const commit of commits) {
    if (shouldSkip(commit.subject)) continue
    const result = classify(commit.subject)
    groups[result.key].push({ text: result.text, sha: commit.sha })
  }
  return groups
}

function countGroups(groups) {
  const counts = {}
  for (const section of SECTIONS) counts[section.key] = (groups[section.key] || []).length
  counts.total = SECTIONS.reduce((sum, s) => sum + counts[s.key], 0)
  return counts
}

function oneLineSummary(counts, isFirstRelease) {
  if (isFirstRelease) return "首个版本。"
  const parts = []
  if (counts.features) parts.push("新功能 " + counts.features + " 项")
  if (counts.improves) parts.push("改进 " + counts.improves + " 项")
  if (counts.fixes) parts.push("修复 " + counts.fixes + " 项")
  if (counts.perf) parts.push("性能 " + counts.perf + " 项")
  if (counts.security) parts.push("安全 " + counts.security + " 项")
  if (parts.length === 0) return "维护性更新。"
  return "本次更新：" + parts.join("，") + "。"
}

function commitLink(repo, sha) {
  if (!repo || !sha) return ""
  return "（[" + sha + "](https://github.com/" + repo + "/commit/" + sha + ")）"
}

function renderNotes(o) {
  const groups = o.groups
  const counts = countGroups(groups)
  const lines = []
  lines.push("## v" + o.version)
  lines.push("")
  lines.push(o.oneline)
  if (o.upstream) {
    const ref = o.upstreamRef ? "（[" + String(o.upstreamRef).slice(0, 7) + "](https://github.com/Wei-Shaw/sub2api/commit/" + o.upstreamRef + ")）" : ""
    lines.push("")
    lines.push("**上游基线**：sub2api " + o.upstream + ref)
  }
  for (const section of SECTIONS) {
    const items = groups[section.key] || []
    if (items.length === 0) continue
    lines.push("")
    lines.push("### " + section.title)
    const shown = items.slice(0, o.max)
    for (const item of shown) lines.push("- " + item.text + commitLink(o.repo, item.sha))
    if (items.length > shown.length) lines.push("- 另有 " + (items.length - shown.length) + " 条见下方完整变更")
  }
  if (o.assetPrefix) {
    lines.push("")
    lines.push("### 产物")
    lines.push("")
    lines.push("| 文件 | 说明 |")
    lines.push("| --- | --- |")
    lines.push("| " + TICK + o.assetPrefix + "-v" + o.version + "-src.tar.gz" + TICK + " | 打包后的源码（仅 git 跟踪文件） |")
    lines.push("| " + TICK + o.assetPrefix + "-v" + o.version + "-dist.tar.gz" + TICK + " | 打包后的 dist（可直接部署） |")
    lines.push("| " + TICK + "version.json" + TICK + " | 版本清单（前端版本 / commit / 上游版本 / 构建时间） |")
  }
  lines.push("")
  lines.push("### 部署")
  lines.push("- 解压 dist 包，覆盖服务器上的旧文件即可；无需改配置。")
  lines.push("- 路由需要 SPA 回退，/api、/v1、/setup 反代到后端。")
  lines.push("")
  if (o.previous && o.repo) {
    const range = o.previous + "...v" + o.version
    lines.push("**完整变更**：[" + range + "](https://github.com/" + o.repo + "/compare/" + range + ")")
  } else if (o.previous) {
    lines.push("**完整变更**：" + o.previous + "...v" + o.version)
  } else {
    lines.push("**完整变更**：这是首个版本。")
  }
  lines.push("")
  return { text: lines.join("\n"), counts: counts }
}

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(path.join(repoRoot, file), "utf8")) } catch { return {} }
}

function repoFromPackageJson(pkg) {
  const url = pkg && pkg.repository && pkg.repository.url ? String(pkg.repository.url) : ""
  const m = /github\.com[:/]+([^/]+)\/([^/.]+?)(?:\.git)?$/u.exec(url)
  return m ? m[1] + "/" + m[2] : ""
}

function git(args) {
  return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" })
}

function previousTag() {
  try { return git(["describe", "--tags", "--abbrev=0", "HEAD"]).trim() } catch { return "" }
}

function readCommits(from) {
  const range = from ? from + "..HEAD" : "HEAD"
  return parseGitLog(git(["log", "--no-merges", "--format=%h%x09%s", range]))
}

function todayInShanghai() {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" })
  return f.format(new Date())
}

function main() {
  const parsed = parseArgs({
    allowPositionals: false,
    strict: true,
    options: {
      version: { type: "string" },
      from: { type: "string" },
      repo: { type: "string" },
      upstream: { type: "string" },
      "upstream-ref": { type: "string" },
      "asset-prefix": { type: "string" },
      date: { type: "string" },
      out: { type: "string" },
      max: { type: "string" },
      "dry-run": { type: "boolean", default: false },
      "github-output": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  })
  const v = parsed.values
  if (v.help) { console.log(HELP); return }
  const pkg = readJson("package.json")
  const lock = readJson("upstream.lock.json")
  const version = v.version || todayInShanghai().replace(/-/gu, ".")
  const repo = v.repo || process.env.GITHUB_REPOSITORY || repoFromPackageJson(pkg)
  const from = v.from !== undefined ? v.from : previousTag()
  const commits = readCommits(from)
  const groups = groupCommits(commits)
  const counts = countGroups(groups)
  const oneline = oneLineSummary(counts, !from)
  const rendered = renderNotes({
    version: version,
    groups: groups,
    oneline: oneline,
    repo: repo,
    previous: from,
    upstream: v.upstream || String(lock.version || ""),
    upstreamRef: v["upstream-ref"] || String(lock.ref || ""),
    assetPrefix: v["asset-prefix"] || "",
    max: Math.max(1, Number(v.max || 40)),
  })
  if (v["dry-run"]) {
    console.log(rendered.text)
  } else {
    const out = v.out ? path.resolve(repoRoot, v.out) : path.join(repoRoot, "release-notes.md")
    fs.writeFileSync(out, rendered.text, "utf8")
    console.log("已生成 " + path.relative(repoRoot, out))
  }
  console.log("范围 " + (from || "（首个版本，全部历史）") + " → HEAD；共 " + commits.length + " 条提交，收录 " + counts.total + " 条")
  if (v["github-output"] && process.env.GITHUB_OUTPUT) {
    const lines = ["oneline=" + oneline, "previous=" + (from || ""), "version=" + version, "total=" + counts.total]
    for (const section of SECTIONS) lines.push(section.key + "=" + counts[section.key])
    fs.appendFileSync(process.env.GITHUB_OUTPUT, lines.join("\n") + "\n", "utf8")
  }
}

main()
