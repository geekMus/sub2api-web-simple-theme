#!/usr/bin/env node
/**
 * scripts/dev/demo.ts —— 一键启动在线演示站（浏览器内存态，不需要后端）
 * =====================================================================
 *
 * 演示站的数据全部在浏览器内存里（见 src/upstream-ext/demo/**），
 * 所以这条命令**只起 Vite**，不碰 PostgreSQL / Redis / 后端二进制。
 *
 * 用法：
 *   bun run dev:demo                 # http://localhost:3000
 *   bun run dev:demo --port 3010     # 指定起始端口（占用时 vite 自动顺延）
 *
 * 与其它命令的关系：
 *   bun dev        前端 + 后端栈（真实数据）
 *   bun dev:web    只前端，但仍然连真实后端
 *   bun dev:demo   只前端 + 内存演示数据（本命令）
 *
 * 实现：复用 devstack 的 runDev({ stack: false, frontend: true })，
 * 差别只在启动前把 VITE_DEMO=1 写进 process.env —— vite.config.ts 会把
 * 所有 VITE_* 变量 define 进构建，src/main.ts 据此动态装载演示后端。
 */
import { getFrontendPort } from '../devstack/ports.ts'
import { requestSessionStop } from '../devstack/session.ts'
import { runDev } from '../devstack/run.ts'
import { log, parseArgs } from '../devstack/util.ts'

try {
  const args = parseArgs()

  // 演示模式开关：vite.config.ts 读取 process.env，再 define 成 import.meta.env.VITE_DEMO
  process.env.VITE_DEMO = '1'

  // mri 会把 `--port 3010` 解析成 number、`--port=3010` 解析成 string，两种都要接；
  // getFrontendPort 内部用 Number() 归一并校验范围，直接传原值即可。
  const port = getFrontendPort(args.port)

  // 同一端口只允许一个本项目前端会话；先请旧的自行退出，避免端口顺延后找不到地址
  const stopped = await requestSessionStop('frontend:' + port)
  if (stopped) log.dim('已停止端口 ' + port + ' 上的旧演示会话')

  log.ok('演示站模式：数据只在浏览器内存里，刷新即重置（不需要后端）')
  log.dim('演示账号 demo@local.com / demo123（登录页任意邮箱 + 6 位以上密码也可）')

  process.exitCode = await runDev({
    stack: false,
    frontend: true,
    port,
    command: 'bun dev:demo',
    dataSource: '浏览器内存（刷新重置）',
  })
} catch (error) {
  log.err(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
