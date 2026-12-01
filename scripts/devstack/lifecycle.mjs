/**
 * scripts/devstack/lifecycle.mjs —— 开发栈的安装与启动流程
 * ======================================================
 *
 * `pnpm dev`（start-dev.mjs）和 `pnpm devstack start`（index.mjs）共用这里的流程：
 *   1. 安装/检测 .devstack（PG、Redis、后端）；
 *   2. 启动 PG、Redis、后端。
 *
 * 这里**只提供 listr2 任务定义**，不自己建 Listr 实例——
 * 否则外层再套一层会出现「同一批任务被渲染两遍」。
 * 编排统一由调用方（start-dev.mjs / index.mjs）用一个 Listr 完成。
 */

import { DEFAULT_PORTS, PATHS, assertDevstackPath, getPort } from './paths.mjs'
import { installPostgres, initCluster, startPostgres, stopPostgres, ensureDatabase } from './postgres.mjs'
import { installRedis, startRedis, stopRedis } from './redis.mjs'
import { installBackend, startBackend, stopBackend } from './backend.mjs'
import { log, muteModuleLogs, prepareStackDir, writeJson } from './util.mjs'
import { isInteractive, taskOf } from './progress.mjs'

/**
 * 安装阶段的准备：校验路径、准备目录并修 ACL。
 * 返回解除日志静音的函数（进度条已表达状态，模块日志会重复）。
 */
export async function beginPrepare({ stream } = {}) {
  assertDevstackPath()
  await prepareStackDir(PATHS.devstack)
  // 只有真在渲染时才静音：非 TTY 时进度条不显示，静音会让安装过程毫无输出。
  return isInteractive(stream) ? muteModuleLogs() : () => {}
}

/**
 * 安装任务：三件事互不依赖，交给 listr2 并行跑。
 *
 * initCluster 依赖 installPostgres 的解压结果（要 initdb 二进制），
 * 所以 PG 下完就立刻 initdb——与另外两个下载仍然重叠。
 *
 * **上游源码不在这一步**：`src/upstream/**` 已入库，跑起来不需要上游源码。
 */
export function installTasks({ force = false, signal } = {}) {
  // 任务名带 install- 前缀：它们和下面的「启动」阶段是不同步骤，
  // 同名会让 listr2 里出现两条一模一样的行。
  return [
    taskOf('install-postgres', async () => {
      await installPostgres({ force })
      signal?.throwIfAborted()
      await initCluster({ force, signal })
    }),
    taskOf('install-redis', () => installRedis({ force })),
    taskOf('install-backend', () => installBackend({ force })),
  ]
}

/** 安装收尾：写 manifest（在所有安装任务成功之后调用） */
export function finishInstall() {
  writeJson(PATHS.manifest, {
    installedAt: new Date().toISOString(),
    ports: { backend: DEFAULT_PORTS.backend, postgres: DEFAULT_PORTS.postgres, redis: DEFAULT_PORTS.redis },
    platform: process.platform,
    arch: process.arch,
  })
}

/**
 * 启动任务：PG 与 Redis 可以并行，后端必须等它们就绪。
 *
 * 后端单独返回一个任务，让调用方能把「数据库就绪 → 起后端」串起来。
 */
export function startServiceTasks({ withBackend = true, setup = false, signal, onOutput, onExit } = {}) {
  const startup = new AbortController()
  const serviceOptions = { signal: AbortSignal.any([signal, startup.signal]), onOutput, onExit }

  /** 一个服务 = 一条 listr2 任务；失败时把错误抛给 listr2，由它把这一行标红 */
  const serviceTask = (name, run) =>
    taskOf(name, async ({ task }) => {
      task.title = name + '  启动中'
      try {
        serviceOptions.signal.throwIfAborted()
        await run(serviceOptions)
      } catch (error) {
        startup.abort(error)
        task.title = name + '  ' + error.message
        throw error
      }
      task.title = name + '  port ' + getPort(name)
    })

  const core = [
    serviceTask('postgres', startPostgres),
    serviceTask('redis', startRedis),
  ]

  const backendTask = withBackend
    ? serviceTask('backend', (options) => startBackend({ ...options, setup }))
    : null

  return {
    coreTasks: core,
    backendTask,
    ensureDatabase,
    signal: serviceOptions.signal,
  }
}

/** 停止任务（后端 → Redis → PostgreSQL，顺序执行） */
export function stopTasks({ withBackend = true } = {}) {
  const steps = [
    ...(withBackend ? [['backend', stopBackend]] : []),
    ['redis', stopRedis],
    ['postgres', stopPostgres],
  ]
  return steps.map(([name, stop]) =>
    taskOf(name, async ({ task }) => {
      task.title = name + '  停止中'
      try {
        await stop()
      } catch (error) {
        task.title = name + '  ' + error.message
        throw error
      }
      task.title = name + '  已停止'
    }),
  )
}

export { log }
