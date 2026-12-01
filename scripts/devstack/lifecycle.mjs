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
 * 服务标识 → 显示名。
 *
 * 标识（postgres / redis / backend / frontend）是内部用的：getPort() 靠它查端口、
 * 日志文件按它命名，不能改；对用户展示的地方统一走这里转成中文。
 */
export const SERVICE_LABEL = {
  postgres: '数据库',
  redis: '缓存',
  backend: '后端',
  frontend: '前端',
}

/** 取中文显示名，未登记的原样返回 */
export function serviceLabel(name) {
  return SERVICE_LABEL[name] || name
}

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
    taskOf('install-postgres', async ({ task }) => {
      task.title = '准备数据库'
      await installPostgres({ force })
      signal?.throwIfAborted()
      await initCluster({ force, signal })
      task.title = '准备数据库  已就绪'
    }, '准备数据库'),
    taskOf('install-redis', async ({ task }) => {
      task.title = '准备缓存'
      await installRedis({ force })
      task.title = '准备缓存  已就绪'
    }, '准备缓存'),
    taskOf('install-backend', async ({ task }) => {
      task.title = '准备后端'
      await installBackend({ force })
      task.title = '准备后端  已就绪'
    }, '准备后端'),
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
      const label = serviceLabel(name)
      task.title = label + '  启动中'
      try {
        serviceOptions.signal.throwIfAborted()
        await run(serviceOptions)
      } catch (error) {
        startup.abort(error)
        task.title = label + '  ' + error.message
        throw error
      }
      task.title = label + '  端口 ' + getPort(name)
    }, serviceLabel(name))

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
      const label = serviceLabel(name)
      task.title = label + '  停止中'
      try {
        await stop()
      } catch (error) {
        task.title = label + '  ' + error.message
        throw error
      }
      task.title = label + '  已停止'
    }, serviceLabel(name)),
  )
}

export { log }
