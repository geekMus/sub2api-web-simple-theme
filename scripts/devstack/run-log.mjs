import { createWriteStream, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { finished } from 'node:stream/promises'
import { PATHS } from './paths.mjs'

/** 后端栈独占启动日志；独立前端能同时开多个，各自记录。 */
export function startRunLog(command, { standaloneFrontend = false } = {}) {
  const path = join(PATHS.logs, standaloneFrontend ? 'dev-frontend-' + process.pid + '.log' : 'dev-start.log')
  let stream
  let flushed
  try {
    mkdirSync(PATHS.logs, { recursive: true })
    stream = createWriteStream(path)
    flushed = finished(stream).catch(() => {})
    stream.write('# ' + new Date().toISOString() + '  ' + command + '\n')
  } catch {
    // 日志不可写时，终端仍可正常输出。
  }

  return {
    path,
    write(text) {
      if (stream && !stream.destroyed && !stream.writableEnded) {
        stream.write(String(text).replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, ''))
      }
    },
    async close() {
      if (!stream) return
      stream.end()
      // 写流可能因为磁盘错误 / 句柄异常一直不触发 finish，这里限时等待，
      // 否则收尾最后一步会永久挂住，进程只能靠外部信号终止。
      await Promise.race([
        flushed,
        new Promise((resolve) => setTimeout(resolve, 2000).unref?.()),
      ])
    },
  }
}
