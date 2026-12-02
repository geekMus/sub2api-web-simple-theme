#!/usr/bin/env bun
/**
 * scripts/dev/shot-session.ts —— 带登录态的跨平台截图封装
 * =======================================================
 *
 * 替代原来的 shot.sh（依赖 bash）。从 `.tmp-shots/session.json` 读取登录态，
 * 转成 shot.ts 的 --token / --user 参数。
 *
 * 用法：
 *   bun scripts/dev/shot-session.ts --url http://localhost:3000/dashboard --out .tmp-shots/x.png
 *   bun scripts/dev/shot-session.ts --url ... --out ... --theme dark --width 390
 *
 * session.json 结构：{ token, refresh?, user } 或 { token, user }
 */

import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** .tmp-shots/session.json 的形状 */
interface Session {
  token?: string
  refresh?: string
  user?: Record<string, unknown>
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SESSION = join(ROOT, '.tmp-shots', 'session.json')

if (!existsSync(SESSION)) {
  console.error('[shot-session] 缺少 ' + SESSION)
  console.error('  先生成会话：curl -X POST http://127.0.0.1:8080/api/v1/auth/login \\')
  console.error('    -H "Content-Type: application/json" \\')
  console.error('    -d \'{"email":"...","password":"..."}\' > session.json')
  process.exit(1)
}

let session: Session
try {
  session = JSON.parse(readFileSync(SESSION, 'utf8')) as Session
} catch (error) {
  console.error('[shot-session] 无法解析 ' + SESSION + '：' + (error instanceof Error ? error.message : String(error)))
  process.exit(1)
}
if (!session.token) {
  console.error('[shot-session] session.json 缺少 token 字段')
  process.exit(1)
}

const passthrough = process.argv.slice(2)
const hasUser = passthrough.includes('--user')
const args = [join(ROOT, 'scripts', 'dev', 'shot.ts'), '--token', session.token]
if (!hasUser) args.push('--user', JSON.stringify(session.user ?? {}))

const child = spawn(process.execPath, [...args, ...passthrough], { stdio: 'inherit', cwd: ROOT })
child.on('close', (code) => process.exit(code ?? 0))
