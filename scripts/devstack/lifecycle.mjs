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
import { PATHS, assertDevstackPath, getPort, getPorts } from './paths.mjs'
import { resolvePorts } from './ports.mjs'
import { installPostgres, initCluster, startPostgres, stopPostgres, ensureDatabase } from './postgres.mjs'
import { installRedis, startRedis, stopRedis } from './redis.mjs'
import { installBackend, startBackend, stopBackend } from './backend.mjs'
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
 * 安装阶段：三件事互不依赖，全部并行。
 *
 * initCluster 依赖 installPostgres 的解压结果（要 initdb 二进制），
 * 所以 PG 下完就立刻 initdb——与另外两个下载仍然重叠。
 *
 * **上游源码不在这一步**：`src/upstream/**` 已入库，跑起来不需要上游源码。
 * 只有 `pnpm sync:upstream` 和 `pnpm check:kernel` 才按需拉（见 upstream.mjs），
 * 所以 `pnpm dev` 的首次成本只剩 PG / Redis / 后端三个下载。
 */
export async function prepareStack(progress, { force = false } = {}) {
  assertDevstackPath()
  await prepareStackDir(PATHS.devstack)
  // 端口必须先解析：后面所有模块都按解析结果决定监听/连接哪个端口
  await resolvePorts()

  // 进度条负责表达每个组件状态，模块内部的 log.ok 会重复，这里静音掉。
  // 但只有进度条真的在渲染时才静音：非 TTY（重定向到文件）时进度条不显示，
  // 静音会让整个安装过程没有任何输出。
  const unmute = progress.isInteractive() ? muteModuleLogs() : () => {}

  for (const name of ['postgres', 'redis', 'backend']) progress.add(name)

  const tasks = [
    ['postgres', () => installPostgres({ force }).then(() => initCluster({ force }))],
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

  const failed = results.find((r) => r.status === 'rejected')
  if (failed && failed.status === 'rejected') throw failed.reason

  writeJson(PATHS.manifest, {
    installedAt: new Date().toISOString(),
    ports: getPorts(),
    platform: process.platform,
    arch: process.arch,
  })
}

/**
 * 启动阶段：PostgreSQL 与 Redis 并行启动，两者就绪后启动后端。
 */
export async function startStack(progress, { withBackend: needBackend = true, setup = false } = {}) {
  // 同上：只有进度条在渲染时才静音模块日志
  const unmute = progress.isInteractive() ? muteModuleLogs() : () => {}
  progress.add('postgres')
  progress.add('redis')
  await Promise.all([
    (async () => {
      progress.update('postgres', {})
      await startPostgres()
      progress.done('postgres', 'port ' + getPort('postgres'))
    })(),
    (async () => {
      progress.update('redis', {})
      await startRedis()
      progress.done('redis', 'port ' + getPort('redis'))
    })(),
  ])
  await ensureDatabase()
  if (needBackend) {
    progress.add('backend')
    progress.update('backend', {})
    await startBackend({ setup })
    progress.done('backend', 'port ' + getPort('backend'))
  }
  unmute()
}

/**
 * 停止全部服务（后端 → Redis → PostgreSQL）。
 * 传 progress 时用任务行显示每步状态；不传则退回模块自己的日志。
 */
export async function stopStack(progress) {
  if (!progress) {
    await stopBackend()
    await stopRedis()
    await stopPostgres()
    return
  }
  const unmute = progress.isInteractive() ? muteModuleLogs() : () => {}
  const steps = [
    ['backend', stopBackend],
    ['redis', stopRedis],
    ['postgres', stopPostgres],
  ]
  for (const [name, fn] of steps) {
    progress.add(name)
    progress.update(name, {})
    try {
      await fn()
      progress.done(name, 'stopped')
    } catch (err) {
      progress.fail(name, err instanceof Error ? err.message : String(err))
      throw err
    }
  }
  unmute()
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
