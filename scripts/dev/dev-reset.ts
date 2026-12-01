#!/usr/bin/env node
/**
 * scripts/dev/dev-reset.mjs —— 重启独立前端会话
 *
 * 请求停止匹配端口的本项目独立前端会话，再以前台模式重新启动。
 * 端口顺延时用 --port 指定实际端口。
 */
import { getFrontendPort } from '../devstack/ports.ts'
import { requestSessionStop } from '../devstack/session.ts'
import { runDev } from '../devstack/run.ts'
import { log, parseArgs } from '../devstack/util.ts'

try {
  const args = parseArgs()
  const port = getFrontendPort(typeof args.port === 'string' ? args.port : undefined)
  const stopped = await requestSessionStop('frontend:' + port)
  if (stopped) log.ok('独立前端会话已停止（端口 ' + port + '）')
  else log.dim('端口 ' + port + ' 没有本项目的独立前端会话')
  if (!args['no-start']) process.exitCode = await runDev({ stack: false, frontend: true, port, command: 'bun dev:reset' })
} catch (error) {
  log.err(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
