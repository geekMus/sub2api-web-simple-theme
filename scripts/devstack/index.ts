#!/usr/bin/env node
/**
 * scripts/devstack/index.mjs —— 开发栈维护命令
 *
 * 日常启动只用三条命令：bun dev / dev:web / dev:backend（见 run.ts）。
 * 这里只放维护操作：
 *   node scripts/devstack/index.mjs stop     请求当前会话优雅退出
 *   node scripts/devstack/index.mjs status   服务状态 + 组件检测 + 下载源
 *   node scripts/devstack/index.mjs reset    清空数据库与数据（保留二进制）
 *   node scripts/devstack/index.mjs clean    删除整个 .devstack
 */

import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { PATHS, devstackPathError, getPort } from './paths.ts'
import { detectComponents } from './registry.ts'
import { describeMirrors } from './mirrors.ts'
import { openSession, requestSessionStop } from './session.ts'
import { fail, isPortBusy, log } from './util.ts'

async function stop(): Promise<void> {
  if (await requestSessionStop('stack')) log.ok('后端栈会话已停止')
  else log.dim('当前开发栈没有受管会话')
}

async function withExclusiveStack(run: () => Promise<void>): Promise<void> {
  const release = await openSession('stack')
  try {
    await run()
  } finally {
    await release()
  }
}

async function printStatus(): Promise<void> {
  const [pg, rd, be] = await Promise.all((['postgres', 'redis', 'backend'] as const).map((name) => isPortBusy(getPort(name))))
  console.log('')
  console.log('  服务状态')
  console.log('  ' + (pg ? '●' : '○') + ' PostgreSQL  127.0.0.1:' + getPort('postgres') + (pg ? '' : '  (未运行)'))
  console.log('  ' + (rd ? '●' : '○') + ' Redis       127.0.0.1:' + getPort('redis') + (rd ? '' : '  (未运行)'))
  console.log('  ' + (be ? '●' : '○') + ' 后端        http://127.0.0.1:' + getPort('backend') + (be ? '' : '  (未运行)'))
  console.log('')
  console.log('  组件检测（bun dev 启动时会自动补下缺失项）')
  const detected = detectComponents()
  const line = (label: string, ready: boolean, hint?: string) => console.log('  ' + label.padEnd(12) + (ready ? '已就绪' : '需下载' + (hint ? '（' + hint + '）' : '')))
  line('PostgreSQL', detected.postgres, '约 22MB')
  line('Redis', detected.redis, '约 12MB')
  line('后端', detected.backend, '约 40MB')
  const pathError = devstackPathError()
  if (pathError) console.log('  路径检查    不可用：目录含非 ASCII 字符，PostgreSQL 无法初始化')
  for (const item of describeMirrors()) console.log('  下载源      ' + item)
  console.log('')
}

/**
 * 重置数据库与数据。必须连 config.yaml 一起删：后端以「config.yaml 不存在」
 * 判定首次运行，只删数据目录会让它跳过初始化（库是空的、接口全 503）。
 */
async function reset(): Promise<void> {
  log.step('重置数据库与数据')
  rmSync(PATHS.postgresData, { recursive: true, force: true })
  rmSync(PATHS.redisData, { recursive: true, force: true })
  rmSync(PATHS.backend + '/data', { recursive: true, force: true })
  rmSync(join(PATHS.backend, 'config.yaml'), { force: true })
  rmSync(join(PATHS.backend, '.installed'), { force: true })
  log.ok('已清空（二进制保留，下次 bun dev 会重新初始化并重建开发账号）')
}

async function clean(): Promise<void> {
  log.step('删除 .devstack（含所有二进制与数据）')
  // Windows 上进程刚退出时文件句柄可能未释放，重试几次
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      rmSync(PATHS.devstack, { recursive: true, force: true })
      log.ok('已删除')
      return
    } catch (err) {
      if (attempt === 5) {
        log.warn('删除未完成（可能有进程仍占用文件）：' + (err instanceof Error ? err.message : String(err)))
        log.dim('请关闭占用该目录的程序后重试，或手动删除 ' + PATHS.devstack)
        return
      }
      await new Promise((r) => setTimeout(r, 1500))
    }
  }
}

const command = process.argv[2] || 'help'
try {
  switch (command) {
    case 'stop':
      await stop()
      break
    case 'status':
      await printStatus()
      break
    case 'reset':
      await stop()
      await withExclusiveStack(reset)
      break
    case 'clean':
      await stop()
      await withExclusiveStack(clean)
      break
    case 'help':
    case '--help':
    case '-h':
      console.log('日常启动：bun dev | bun dev:web | bun dev:backend')
      console.log('维护命令：node scripts/devstack/index.mjs <stop|status|reset|clean>')
      break
    default:
      fail('未知命令：' + command + '（日常启动请用 bun dev / dev:web / dev:backend）')
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}
