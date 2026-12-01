/**
 * scripts/devstack/progress.mjs —— 启动进度（直接基于 listr2）
 * ==========================================================
 *
 * 这里不再有「进度渲染器」——渲染就是 listr2 的 defaultRenderer，
 * 跑任务的编排就是 listr2 的 Listr。本文件只提供 devstack 特有的三块胶水：
 *
 *   1. createStackRunner()：把一组 { title, task } 交给 listr2 并行执行，
 *      并把「当前任务对象」暴露给下载进度回调；
 *   2. attachProgress()：把 util.mjs 的全局下载 sink / 日志 sink
 *      接到当前任务的 title 和 listr2 的输出区；
 *   3. 几个格式化小工具（bar / formatDuration）。
 *
 * 为什么这样改：手写 ANSI 要自己管光标上移、清行、spinner 帧、ConPTY 规范化、
 * 非 TTY 降级。之前那份实现为了绕开这些问题，在 Windows 上直接关掉了重绘，
 * 退化成「每涨 20% 打一行」。换成 listr2 之后这些全部由库负责。
 */

import { Listr } from 'listr2'

const useColor = !process.env.NO_COLOR

const ESC = '\x1b['
const C = { dim: ESC + '2m', green: ESC + '32m', red: ESC + '31m', yellow: ESC + '33m', reset: ESC + '0m' }

export function paint(code, text) {
  return useColor ? code + text + C.reset : text
}

/** 耗时格式：<1s 用 ms，否则保留一位小数的 s */
export function formatDuration(ms) {
  if (ms == null || ms < 5) return ''
  return ms < 1000 ? Math.round(ms) + 'ms' : (ms / 1000).toFixed(1) + 's'
}

/** 细进度条：10 格 */
export function bar(percent) {
  const width = 10
  const filled = Math.max(0, Math.min(width, Math.round((percent / 100) * width)))
  return paint(C.dim, '█'.repeat(filled)) + paint(C.dim, '░'.repeat(width - filled))
}

/** 是否应该走交互式渲染（TTY 且未禁用） */
export function isInteractive(stream = process.stdout) {
  return Boolean(stream.isTTY) && process.env.STACK_NO_PROGRESS !== '1'
}

/**
 * 当前正在跑的任务表（名字 → listr2 task）。
 * 下载进度是异步回调，拿不到 task 参数，只能通过这里查。
 */
const liveTasks = new Map()

/** 按名字取当前任务的 setter；返回 null 表示该任务还没起来 */
function taskSetter(name) {
  const task = liveTasks.get(name)
  if (!task) return null
  return (title) => {
    task.title = title
  }
}

/**
 * 包装一个任务函数，让它执行期间登记到 liveTasks。
 *
 * @param {string} name   内部标识（getPort 等靠它查端口，不面向用户）
 * @param {Function} body 任务本体
 * @param {string} [label] 初始显示名；不给就用 name
 */
export function taskOf(name, body, label) {
  return {
    title: label || name,
    task: async (_ctx, task) => {
      liveTasks.set(name, task)
      try {
        await body({ task })
      } finally {
        liveTasks.delete(name)
      }
    },
  }
}

/**
 * 执行一组任务。
 *
 * @param {Array<{title: string, task: Function}>} tasks
 * @param {{concurrent?: boolean, stream?: NodeJS.WriteStream}} options
 */
export async function runTasks(tasks, { concurrent = false, stream = process.stdout } = {}) {
  const listr = new Listr(tasks, {
    concurrent,
    exitOnError: false,
    // 非交互终端 listr2 自动走 simple renderer（逐行）
    ...(isInteractive(stream) ? {} : { renderer: 'simple' }),
    rendererOptions: { showTimer: false, clearOutput: false },
  })
  await listr.run().catch(() => {})
}

/**
 * 把 util.mjs 的全局下载进度 / 日志 sink 接到 listr2 的任务标题上。
 *
 * @param {object} sinks
 * @param {(line: string) => void} [sinks.setLogSink]
 * @param {(fn: Function|null) => void} [sinks.setDownloadProgressSink]
 * @param {(fn: Function|null) => void} [sinks.setChildOutputSink]
 * @param {(line: string) => void} sinks.writeLine  非交互时的直接输出
 * @returns {() => void} 还原函数
 */
export function attachProgress({ setLogSink, setDownloadProgressSink, setChildOutputSink, writeLine }) {
  const write = (line) => writeLine(line)

  setLogSink?.((line) => write(line))

  setDownloadProgressSink?.(({ label, percent, detail, done }) => {
    // 下载标签形如 "Redis 5.0.14.1" / "后端 v0.2.26" / "PostgreSQL …"，
    // 映射回安装阶段的任务名（lifecycle 里的 install-* 任务）
    const name = label.startsWith('Redis')
      ? 'install-redis'
      : label.startsWith('后端')
        ? 'install-backend'
        : label.startsWith('PostgreSQL')
          ? 'install-postgres'
          : null
    if (!name) return
    const setTitle = taskSetter(name)
    if (!setTitle) return
    if (done) {
      // 下载结束：只留尺寸，丢掉进度条
      setTitle(name + '  ' + (detail || ''))
    } else {
      const bar0 = percent != null ? bar(percent) + '  ' : ''
      setTitle(name + '  ' + bar0 + (detail || ''))
    }
  })

  // 子进程（git / tar）输出不直接继承 stdio，避免破坏任务列表
  setChildOutputSink?.((text) => write(text))

  return () => {
    setDownloadProgressSink?.(null)
    setLogSink?.(null)
    setChildOutputSink?.(null)
  }
}

export { C }
