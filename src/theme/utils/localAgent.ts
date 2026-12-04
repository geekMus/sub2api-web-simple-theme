/**
 * 本地导入助手的网页端客户端
 * ------------------------------------------------------------------
 * 助手是用户下载并双击运行的单文件（见 localAgentScript.ts），只在
 * 127.0.0.1 上监听。网页探测成功后，导入走助手写本机配置；未安装时
 * 页面提供下载入口。
 */
import { buildCmdInstaller } from '@/theme/utils/agentImportFiles'
import { LOCAL_AGENT_SCRIPT } from '@/theme/utils/localAgentScript'

export const LOCAL_AGENT_PORT = 17890
const LOCAL_AGENT_URL = `http://127.0.0.1:${LOCAL_AGENT_PORT}`

function timeoutSignal(ms: number): AbortSignal {
  const controller = new AbortController()
  window.setTimeout(() => controller.abort(), ms)
  return controller.signal
}

/** 探测助手是否在运行（1.5 秒超时，避免拖慢对话框）。 */
export async function probeLocalAgent(): Promise<boolean> {
  try {
    const response = await fetch(`${LOCAL_AGENT_URL}/ping`, {
      mode: 'cors',
      cache: 'no-store',
      signal: timeoutSignal(1500),
    })
    if (!response.ok) return false
    const data = (await response.json()) as { ok?: boolean }
    return data.ok === true
  } catch {
    return false
  }
}

export type LocalAgentMode = 'merge-json' | 'overwrite' | 'yaml-block'

export interface LocalAgentImportRequest {
  target: string
  mode: LocalAgentMode
  content: string
  key?: string
}

/** 通过助手写入本机配置；返回助手给出的结果文案。 */
export async function importViaLocalAgent(request: LocalAgentImportRequest): Promise<string> {
  const response = await fetch(`${LOCAL_AGENT_URL}/import`, {
    method: 'POST',
    mode: 'cors',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal: timeoutSignal(15000),
  })
  const data = (await response.json().catch(() => null)) as { ok?: boolean; message?: string } | null
  if (!response.ok || !data?.ok) {
    throw new Error(data?.message || `本地助手返回 HTTP ${response.status}`)
  }
  return data.message || 'ok'
}

/** 生成可双击运行的助手启动器（.cmd 内嵌 PowerShell）。 */
export function buildLocalAgentLauncher(): string {
  return buildCmdInstaller('北辰导入助手', LOCAL_AGENT_SCRIPT)
}

export const LOCAL_AGENT_FILENAME = 'beichen-agent.cmd'
