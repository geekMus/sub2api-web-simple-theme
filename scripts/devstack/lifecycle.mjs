/**
 * scripts/devstack/lifecycle.mjs —— 开发栈的安装与启动流程（共享实现）
 * ==================================================================
 *
 * `pnpm dev`（start-dev.mjs）和 `pnpm devstack start`（index.mjs）都要做同样两件事：
 *   1. 安装/检测 .devstack（PG、Redis、后端、上游仓库）；
 *   2. 启动 PG、Redis、后端。
 *
 * 这里把流程收敛成一份，避免两边各写一套导致「一个快一个慢、一个有进度条一个没有」。
 * 启动入口统一管理本次服务的就绪、日志和退出，安装也复用这里的步骤。
 */

import { existsSync } from 'node:fs'
import { DEFAULT_PORTS, PATHS, assertDevstackPath, getPort } from './paths.mjs'
import { installPostgres, initCluster, startPostgres, stopPostgres, ensureDatabase } from './postgres.mjs'
import { installRedis, startRedis, stopRedis } from './redis.mjs'
import { installBackend, startBackend, stopBackend } from './backend.mjs'
import { log, muteModuleLogs, prepareStackDir, writeJson } from './util.mjs'

/**
 * 安装阶段：三件事互不依赖，全部并行。
 *
 * initCluster 依赖 installPostgres 的解压结果（要 initdb 二进制），
 * 所以 PG 下完就立刻 initdb——与另外两个下载仍然重叠。
 *
 * **上游源码不在这一步**：`src/upstream/**` 已入库，跑起来不需要上游源码。
 * 只有 `pnpm sync:upstream` 和 `pnpm check:kernel` 才按需拉（见 upstream.mjs），
 * 所以 `pnpm dev` 的首次成本只剩 PG / Redis / 后端三个下载。
 */
export async function prepareStack(progress, { force = false, signal } = {}) {
  signal?.throwIfAborted()
  assertDevstackPath()
  await prepareStackDir(PATHS.devstack)
  signal?.throwIfAborted()

  // 进度条负责表达每个组件状态，模块内部的 log.ok 会重复，这里静音掉。
  // 但只有进度条真的在渲染时才静音：非 TTY（重定向到文件）时进度条不显示，
  // 静音会让整个安装过程没有任何输出。
  const unmute = progress.isInteractive() ? muteModuleLogs() : () => {}

  for (const name of ['postgres', 'redis', 'backend']) progress.add(name)

  const tasks = [
    ['postgres', async () => {
      await installPostgres({ force })
      signal?.throwIfAborted()
      await initCluster({ force, signal })
    }],
    ['redis', () => installRedis({ force })],
    ['backend', () => installBackend({ force })],
  ]
  const results = await Promise.allSettled(
    tasks.map(async ([name, run]) => {
      progress.update(name, {})
      try {
        await run()
        progress.done(name)
      } catch (err) {
        progress.fail(name, err instanceof Error ? err.message : String(err))
        throw err
      }
    }),
  )
  unmute()

  signal?.throwIfAborted()
  const failed = results.find((r) => r.status === 'rejected')
  if (failed) throw failed.reason

  writeJson(PATHS.manifest, {
    installedAt: new Date().toISOString(),
    ports: { backend: DEFAULT_PORTS.backend, postgres: DEFAULT_PORTS.postgres, redis: DEFAULT_PORTS.redis },
    platform: process.platform,
    arch: process.arch,
  })
}

/**
 * 启动阶段：PostgreSQL 与 Redis 并行启动，两者就绪后启动后端。
 */
export async function startStack(progress, { withBackend = true, setup = false, signal, onOutput, onExit }) {
  const startup = new AbortController()
  const serviceOptions = { signal: AbortSignal.any([signal, startup.signal]), onOutput, onExit }
  const unmute = progress.isInteractive() ? muteModuleLogs() : () => {}
  async function start(name, run) {
    progress.update(name, { detail: '启动中' })
    try {
      serviceOptions.signal.throwIfAborted()
      await run(serviceOptions)
      progress.done(name, 'port ' + getPort(name))
    } catch (error) {
      startup.abort(error)
      progress.fail(name, error.message)
      throw error
    }
  }

  try {
    // 即使一个服务失败，也等另一个结束启动后再开始清理，避免关闭后又派生进程。
    await Promise.allSettled([start('postgres', startPostgres), start('redis', startRedis)])
    serviceOptions.signal.throwIfAborted()
    await ensureDatabase()
    if (withBackend) await start('backend', (options) => startBackend({ ...options, setup }))
  } finally {
    unmute()
  }
}

/**
 * 停止全部服务（后端 → Redis → PostgreSQL）。
 * 传 progress 时用任务行显示每步状态；不传则退回模块自己的日志。
 */
export async function stopStack(progress, { withBackend = true } = {}) {
  const unmute = progress.isInteractive() ? muteModuleLogs() : () => {}
  const steps = [
    ...(withBackend ? [['backend', stopBackend]] : []),
    ['redis', stopRedis],
    ['postgres', stopPostgres],
  ]
  const failures = []
  try {
    for (const [name, stop] of steps) {
      progress.update(name, { detail: '停止中' })
      try {
        await stop()
        progress.done(name, '已停止')
      } catch (error) {
        progress.fail(name, error.message)
        failures.push(error.message)
      }
    }
  } finally {
    unmute()
  }
  if (failures.length) throw new Error(failures.join('，'))
}

/**
 * 把 util.mjs 的日志与下载进度接到进度条上。
 * @returns {() => void} 还原函数（收尾时调用）
 */
export function attachProgress(progress, setLogSink, setDownloadProgressSink, setChildOutputSink) {
  setLogSink((line) => progress.logAbove(line))
  setDownloadProgressSink(({ label, percent, detail, done }) => {
    // 下载标签形如 "Redis 5.0.14.1" / "后端 v0.2.26"，映射回任务名
    const name = label.startsWith('Redis')
      ? 'redis'
      : label.startsWith('后端')
        ? 'backend'
        : label.startsWith('PostgreSQL')
          ? 'postgres'
          : null
    if (!name) return
    // done 只更新详情文字，不改状态（状态由 lifecycle 的 progress.done 负责）
    if (done) progress.detail(name, detail)
    else progress.update(name, { percent: percent ?? undefined, detail })
  })
  // 子进程（git / tar）输出不直接继承 stdio，避免破坏进度条
  if (setChildOutputSink) setChildOutputSink((text) => progress.logAbove(text))
  return () => {
    setDownloadProgressSink(null)
    setLogSink(null)
    if (setChildOutputSink) setChildOutputSink(null)
  }
}

export { log }
