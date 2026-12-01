/**
 * scripts/devstack/lifecycle.mjs —— 开发栈的安装与启动流程（共享实现）
 * ==================================================================
 *
 * `pnpm dev`（start-dev.mjs）和 `pnpm devstack start`（index.mjs）都要做同样两件事：
 *   1. 安装/检测 .devstack（PG、Redis、后端、上游仓库）；
 *   2. 启动 PG、Redis、后端。
 *
 * 这里把流程收敛成一份，避免两边各写一套导致「一个快一个慢、一个有进度条一个没有」。
 * 两个入口只在「装完/起完之后做什么」上不同：
 *   - start-dev：再起 vite 前端 + 首屏预热，并接管 Ctrl+C 收尾；
 *   - index.mjs：打印服务状态后退出（服务是 detach 的，不需要守着）。
 *
 * 所有步骤都接受 progress（progress.mjs 的实例）；不传就退回纯文本日志。
 */

import { existsSync } from 'node:fs'
import { DEFAULT_PORTS, PATHS, assertDevstackPath } from './paths.mjs'
import { installPostgres, initCluster, startPostgres, stopPostgres, ensureDatabase } from './postgres.mjs'
import { installRedis, startRedis, stopRedis } from './redis.mjs'
import { installBackend, startBackend, stopBackend } from './backend.mjs'
import { ensureUpstream } from './upstream.mjs'
import { log, muteModuleLogs, prepareStackDir, writeJson } from './util.mjs'

/** 没有进度条时的空实现，让调用点不必到处判空 */
export function nullProgress() {
  return {
    start: () => {},
    add: () => {},
    update: () => {},
    done: () => {},
    fail: () => {},
    logAbove: () => {},
    stop: () => {},
  }
}

/**
 * 安装阶段：四件事互不依赖，全部并行。
 *
 * initCluster 依赖 installPostgres 的解压结果（要 initdb 二进制），
 * 所以 PG 下完就立刻 initdb——与另外三个下载仍然重叠。
 */
export async function prepareStack(progress, { force = false } = {}) {
  assertDevstackPath()
  await prepareStackDir(PATHS.devstack)

  // 进度条负责表达每个组件状态，模块内部的 log.ok 会重复，这里静音掉。
  // 但只有进度条真的在渲染时才静音：非 TTY（重定向到文件）时进度条不显示，
  // 静音会让整个安装过程没有任何输出。
  const unmute = progress.isInteractive() ? muteModuleLogs() : () => {}

  for (const name of ['PostgreSQL', 'Redis', '后端', '上游仓库']) progress.add(name)

  const tasks = [
    ['PostgreSQL', () => installPostgres({ force }).then(() => initCluster({ force }))],
    ['Redis', () => installRedis({ force })],
    ['后端', () => installBackend({ force })],
    ['上游仓库', () => ensureUpstream({ force })],
  ]
  const results = await Promise.allSettled(
    tasks.map(async ([name, run]) => {
      progress.update(name, { detail: '进行中…' })
      try {
        await run()
        progress.done(name, '就绪')
      } catch (err) {
        progress.fail(name, err instanceof Error ? err.message : String(err))
        throw err
      }
    }),
  )
  unmute()

  const failed = results.find((r) => r.status === 'rejected')
  if (failed && failed.status === 'rejected') throw failed.reason

  writeJson(PATHS.manifest, {
    installedAt: new Date().toISOString(),
    ports: DEFAULT_PORTS,
    platform: process.platform,
    arch: process.arch,
  })
}

/**
 * 启动阶段：PostgreSQL 与 Redis 并行启动，两者就绪后启动后端。
 */
export async function startStack(progress, { withBackend: needBackend = true } = {}) {
  // 同上：只有进度条在渲染时才静音模块日志
  const unmute = progress.isInteractive() ? muteModuleLogs() : () => {}
  progress.add('PostgreSQL', '')
  progress.add('Redis', '')
  await Promise.all([
    (async () => {
      progress.update('PostgreSQL', { detail: '启动中…' })
      await startPostgres()
      progress.done('PostgreSQL', '已启动')
    })(),
    (async () => {
      progress.update('Redis', { detail: '启动中…' })
      await startRedis()
      progress.done('Redis', '已启动')
    })(),
  ])
  await ensureDatabase()
  if (needBackend) {
    progress.add('后端', '')
    progress.update('后端', { detail: '启动中…' })
    await startBackend()
    progress.done('后端', '已就绪 → http://127.0.0.1:' + DEFAULT_PORTS.backend)
  }
  unmute()
}

/** 停止全部服务（后端 → Redis → PostgreSQL） */
export async function stopStack() {
  await stopBackend()
  await stopRedis()
  await stopPostgres()
}

/**
 * 把 util.mjs 的日志与下载进度接到进度条上。
 * @returns {() => void} 还原函数（收尾时调用）
 */
export function attachProgress(progress, setLogSink, setDownloadProgressSink) {
  setLogSink((line) => progress.logAbove(line))
  setDownloadProgressSink(({ label, percent, detail }) => {
    // 下载标签形如 "Redis 5.0.14.1" / "后端 v0.2.26"，映射回任务名
    const name = label.startsWith('Redis')
      ? 'Redis'
      : label.startsWith('后端')
        ? '后端'
        : label.startsWith('PostgreSQL')
          ? 'PostgreSQL'
          : null
    if (name) progress.update(name, { percent: percent ?? undefined, detail })
  })
  return () => {
    setDownloadProgressSink(null)
    setLogSink(null)
  }
}

export { log }
