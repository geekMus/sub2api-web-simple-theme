#!/usr/bin/env node
/**
 * scripts/devstack/index.ts —— 开发栈维护命令
 *
 * 日常启动用两条命令：bun dev（前端）/ bun server（后端栈），见 run.ts 与 package.json。
 * 这里只放维护操作：
 *   bun scripts/devstack/index.ts stop     请求当前会话优雅退出
 *   bun scripts/devstack/index.ts status   服务状态 + 组件检测 + 下载源
 *   bun scripts/devstack/index.ts reset    清空数据库与数据（保留二进制）
 *   bun scripts/devstack/index.ts clean    删除整个 .devstack
 */

import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { PATHS, devstackPathError, getPort } from './paths.ts'
import { detectComponents } from './registry.ts'
import { describeMirrors } from './mirrors.ts'
import { openSession, requestSessionStop } from './session.ts'
import { fail, isPortBusy, log } from './util.ts'
import { ICON, c, icon, padEnd } from './ui.ts'

async function stop(): Promise<void> {
  if (await requestSessionStop()) log.ok('后端栈会话已停止')
  else log.dim('当前开发栈没有受管会话')
}

async function withExclusiveStack(run: () => Promise<void>): Promise<void> {
  const release = await openSession()
  try {
    await run()
  } finally {
    await release()
  }
}

/** 一行的固定排版：状态图标 + 名称 + 地址 + 右侧说明。名称列宽 12，地址列宽 24。 */
function serviceLine(up: boolean, label: string, address: string, note = ''): string {
  const mark = up ? '🟢' : c.dim(ICON.pending)
  const name = padEnd(label, 12)
  const addr = padEnd(address, 24)
  const tail = up ? c.green('运行中') : c.dim('未运行')
  return '  ' + mark + ' ' + name + c.cyan(addr) + tail + (note ? '  ' + c.dim(note) : '')
}

async function printStatus(): Promise<void> {
  const [pg, rd, mk, be] = await Promise.all((['postgres', 'redis', 'mock', 'backend'] as const).map((name) => isPortBusy(getPort(name))))
  console.log('')
  console.log('  ' + c.bold('服务状态'))
  console.log('')
  console.log(serviceLine(pg, 'PostgreSQL', '127.0.0.1:' + getPort('postgres')))
  console.log(serviceLine(rd, 'Redis', '127.0.0.1:' + getPort('redis')))
  console.log(serviceLine(mk, '模型上游', '127.0.0.1:' + getPort('mock'), '本地桩'))
  console.log(serviceLine(be, '后端', 'http://127.0.0.1:' + getPort('backend')))
  console.log('')

  console.log('  ' + c.bold('组件检测') + '  ' + c.dim('（bun server 启动时会自动补下缺失项）'))
  console.log('')
  const detected = detectComponents()
  const componentLine = (label: string, ready: boolean, hint: string): string => {
    const mark = ready ? icon('ok') : icon('download')
    const state = ready ? c.dim('已就绪') : c.yellow('需下载') + c.dim('（' + hint + '）')
    return '  ' + mark + ' ' + padEnd(label, 12) + state
  }
  console.log(componentLine('PostgreSQL', detected.postgres, '约 22MB'))
  console.log(componentLine('Redis', detected.redis, '约 12MB'))
  console.log(componentLine('后端', detected.backend, '约 40MB'))
  console.log('')

  const mirrors = describeMirrors()
  if (mirrors.length) {
    console.log('  ' + c.bold('下载源'))
    console.log('')
    for (const item of mirrors) {
      const [name, ...rest] = item.split('：')
      console.log('  ' + c.dim(ICON.bar) + ' ' + padEnd(name, 8) + c.dim(rest.join('：') || ''))
    }
    console.log('')
  }

  const pathError = devstackPathError()
  if (pathError) {
    console.log('  ' + icon('fail') + ' ' + c.red('路径不可用：目录含非 ASCII 字符，PostgreSQL 无法初始化'))
    console.log('')
  }

  console.log('  ' + c.dim('bun dev 起前端 · bun server 起后端栈'))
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
  log.ok('已清空（二进制保留，下次 bun server 会重新初始化并重建开发账号）')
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
      console.log('日常启动：bun dev（前端）| bun server（后端栈）')
      console.log('维护命令：bun scripts/devstack/index.ts <stop|status|reset|clean>')
      break
    default:
      fail('未知命令：' + command + '（日常启动请用 bun dev / bun server）')
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}
