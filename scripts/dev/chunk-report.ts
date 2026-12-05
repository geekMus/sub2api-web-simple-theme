#!/usr/bin/env bun
/**
 * scripts/dev/chunk-report.ts —— 构建产物体积报告
 * ================================================
 *
 * 读取 dist/assets/*.js，按原始体积排序列出 top chunk，并给出 gzip 体积。
 * 用于提交前自查是否把大依赖带进了首屏。
 *
 * 用法：
 *   bun scripts/dev/chunk-report.ts
 *   bun scripts/dev/chunk-report.ts --top 25 --json
 *   bun scripts/dev/chunk-report.ts --threshold 300   # 任一 chunk 原始体积超阈值则失败
 */

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import mri from 'mri'

const args = mri(process.argv.slice(2), { string: ['top', 'threshold'], boolean: ['json'], default: { top: '20' } })
const top = Math.max(1, Number(args.top) || 20)
const threshold = args.threshold ? Number(args.threshold) : 0
const dir = 'dist/assets'

interface Row {
  file: string
  rawKb: number
  gzipKb: number
}

let rows: Row[]
try {
  rows = readdirSync(dir)
    .filter((file) => file.endsWith('.js'))
    .map((file) => {
      const raw = readFileSync(join(dir, file))
      return { file, rawKb: Math.round(raw.length / 1024), gzipKb: Math.round(gzipSync(raw).length / 1024) }
    })
    .sort((a, b) => b.rawKb - a.rawKb)
} catch {
  console.error('找不到 ' + dir + '，请先运行 bun run build')
  process.exit(2)
}

const report = rows.slice(0, top)
if (args.json) {
  console.log(JSON.stringify({ totalJs: rows.length, top: report }, null, 2))
} else {
  console.log('JS chunk 共 ' + rows.length + ' 个，按原始体积排序（前 ' + report.length + '）：')
  for (const row of report) console.log('  ' + row.file.padEnd(58) + row.rawKb.toString().padStart(5) + ' KB  (gzip ' + row.gzipKb + ' KB)')
  const over = rows.filter((row) => row.rawKb > threshold)
  if (threshold > 0 && over.length > 0) {
    console.error('\n超过 ' + threshold + ' KB 的 chunk：' + over.map((row) => row.file).join(', '))
    process.exit(1)
  }
}
