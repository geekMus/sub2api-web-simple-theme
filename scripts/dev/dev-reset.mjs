#!/usr/bin/env node
import { getFrontendPort } from '../devstack/ports.mjs'
import { requestSessionStop } from '../devstack/session-control.mjs'
import { runDev } from '../devstack/start-dev.mjs'
import { log, parseArgs } from '../devstack/util.mjs'

try {
  const args = parseArgs()
  const port = getFrontendPort(typeof args.port === 'string' ? args.port : undefined)
  const stopped = await requestSessionStop('frontend:' + port)
  if (stopped) log.ok('独立前端会话已停止（端口 ' + port + '）')
  else log.dim('端口 ' + port + ' 没有本项目的独立前端会话')
  if (!args['no-start']) process.exitCode = await runDev({ stack: false, port, command: 'pnpm dev:reset' })
} catch (error) {
  log.err(error.message)
  process.exitCode = 1
}
