/**
 * scripts/devstack/run-log.mjs —— 把本次启动的完整输出写到文件，便于事后排查
 * ==========================================================================
 *
 * 为什么需要：启动阶段的进度条会不断重绘，终端里只能看到最后一屏；
 * 一旦某次启动失败（下载 500、后端起不来），用户把终端一关就什么都没了。
 * 所以把**原始**输出（含未渲染的完整日志）同时写一份到 .devstack/logs/dev-start.log。
 *
 * 策略：
 * - 每次 `pnpm dev` 启动时**覆盖**上一份，不做轮转 —— 只关心最近一次，
 *   避免日志无限增长（后端/数据库自己的日志另有 logs/*.log，各管各的）；
 * - 用同步写入：启动阶段输出量小，同步更简单且不会丢尾部；
 * - 失败不影响启动：日志目录不可写时静默跳过。
 */

import { createWriteStream, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { PATHS } from './paths.mjs'

/** 本次运行的日志文件路径 */
export const RUN_LOG_PATH = join(PATHS.logs, 'dev-start.log')

let stream = null

/** 去掉 ANSI 转义，写进文件的是纯文本 */
function stripAnsi(text) {
  return String(text).replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '')
}

/**
 * 开始记录本次启动日志：清空旧文件并写入头部。
 * @returns {{ write: (text: string) => void, close: () => void }}
 */
export function startRunLog(command = process.argv.slice(2).join(' ') || 'dev') {
  try {
    mkdirSync(dirname(RUN_LOG_PATH), { recursive: true })
    // 覆盖模式：只保留最近一次
    writeFileSync(
      RUN_LOG_PATH,
      '# ' + new Date().toISOString() + '  pnpm dev ' + command + '\n' +
        '# 本次启动的完整输出（进度条已展开为逐行）\n' +
        '# ----------------------------------------------------------------\n',
    )
    stream = createWriteStream(RUN_LOG_PATH, { flags: 'a' })
    stream.on('error', () => {
      stream = null
    })
  } catch {
    stream = null
  }

  return {
    write(text) {
      if (!stream) return
      try {
        stream.write(stripAnsi(text))
      } catch {
        /* 写失败不影响启动 */
      }
    },
    close() {
      if (!stream) return
      try {
        stream.end()
      } catch {
        /* ignore */
      }
      stream = null
    },
  }
}

/** 日志文件是否存在（供启动结束提示用） */
export function runLogExists() {
  return existsSync(RUN_LOG_PATH)
}
