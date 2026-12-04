/**
 * File System Access API 封装
 * ------------------------------------------------------------------
 * 让网页直接读写用户选中的配置文件：首次选择后用 IndexedDB 记住句柄，
 * 之后同一浏览器再次导入只需授权一次（或直接可用）。不支持该 API 的
 * 浏览器（Safari / Firefox）返回 null，调用方退回本地助手/下载。
 */
export interface ConfigFileHandle {
  kind?: 'file'
  name: string
  getFile(): Promise<File>
  createWritable(): Promise<{ write(data: string | Blob): Promise<void>; close(): Promise<void> }>
  queryPermission?(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>
  requestPermission?(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>
}

export interface ConfigDirectoryHandle {
  kind?: 'directory'
  name: string
  getFileHandle(name: string, options?: { create?: boolean }): Promise<ConfigFileHandle>
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<ConfigDirectoryHandle>
  values(): AsyncIterable<ConfigFileHandle | ConfigDirectoryHandle>
  queryPermission?(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>
  requestPermission?(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>
}

interface OpenFilePickerOptions {
  multiple?: boolean
  types?: { description?: string; accept: Record<string, string[]> }[]
}

interface DirectoryPickerOptions {
  mode?: 'read' | 'readwrite'
  /** 打开时的起始位置；documents 是用户主目录的下一级，上一级即主目录 */
  startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos'
}

type OpenFilePicker = (options?: OpenFilePickerOptions) => Promise<ConfigFileHandle[]>
type ShowDirectoryPicker = (options?: DirectoryPickerOptions) => Promise<ConfigDirectoryHandle>

function getOpenFilePicker(): OpenFilePicker | undefined {
  if (typeof window === 'undefined') return undefined
  const picker = (window as Window & { showOpenFilePicker?: OpenFilePicker }).showOpenFilePicker
  return typeof picker === 'function' ? picker.bind(window) : undefined
}

function getDirectoryPicker(): ShowDirectoryPicker | undefined {
  if (typeof window === 'undefined') return undefined
  const picker = (window as Window & { showDirectoryPicker?: ShowDirectoryPicker }).showDirectoryPicker
  return typeof picker === 'function' ? picker.bind(window) : undefined
}

export function supportsFileAccess(): boolean {
  return getOpenFilePicker() !== undefined || getDirectoryPicker() !== undefined
}

const DB_NAME = 'beichen-agent-files'
const STORE = 'handles'

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export async function storeHandle(target: string, handle: ConfigFileHandle | ConfigDirectoryHandle): Promise<void> {
  const db = await openDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(handle, target)
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
  })
  db.close()
}

export async function getStoredHandle<T = ConfigFileHandle>(target: string): Promise<T | null> {
  const db = await openDb()
  if (!db) return null
  const handle = await new Promise<T | null>((resolve) => {
    const tx = db.transaction(STORE, 'readonly')
    const request = tx.objectStore(STORE).get(target)
    request.onsuccess = () => resolve((request.result as T | undefined) ?? null)
    request.onerror = () => resolve(null)
  })
  db.close()
  return handle
}

/** 已有句柄时确认读写权限；未授权返回 false，由调用方重新选择文件。 */
export async function ensurePermission(handle: ConfigFileHandle): Promise<boolean> {
  try {
    if (!handle.queryPermission) return true
    const current = await handle.queryPermission({ mode: 'readwrite' })
    if (current === 'granted') return true
    if (!handle.requestPermission) return false
    const next = await handle.requestPermission({ mode: 'readwrite' })
    return next === 'granted'
  } catch {
    return false
  }
}

/** 让用户选择目标配置文件；用户取消返回 null。 */
export async function pickConfigFile(description: string, extensions: string[]): Promise<ConfigFileHandle | null> {
  const picker = getOpenFilePicker()
  if (!picker) return null
  try {
    const handles = await picker({
      multiple: false,
      types: [{ description, accept: { 'application/octet-stream': extensions } }],
    })
    return handles[0] ?? null
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null
    throw error
  }
}

export async function readHandleText(handle: ConfigFileHandle): Promise<string> {
  const file = await handle.getFile()
  return file.text()
}

export async function writeHandleText(handle: ConfigFileHandle, content: string): Promise<void> {
  const writable = await handle.createWritable()
  await writable.write(content)
  await writable.close()
}

/** 让用户选择「用户主目录」（C:\Users\<用户名>），一次授权定位三个目标。 */
export async function pickHomeDirectory(): Promise<ConfigDirectoryHandle | null> {
  const picker = getDirectoryPicker()
  if (!picker) return null
  try {
    // 从「文档」开始：它是主目录的下一级，点一次「上一级」即可到主目录
    return await picker({ mode: 'readwrite', startIn: 'documents' })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null
    throw error
  }
}

/** 目录里是否至少有一个目标客户端的配置目录，用于识别选错目录。 */
export async function looksLikeHomeDirectory(handle: ConfigDirectoryHandle): Promise<boolean> {
  for (const name of ['.workbuddy', '.zcode', '.dsh']) {
    try {
      await handle.getDirectoryHandle(name)
      return true
    } catch {
      // 继续检查下一个
    }
  }
  return false
}

export async function ensureDirectoryPermission(handle: ConfigDirectoryHandle): Promise<boolean> {
  try {
    if (!handle.queryPermission) return true
    const current = await handle.queryPermission({ mode: 'readwrite' })
    if (current === 'granted') return true
    if (!handle.requestPermission) return false
    const next = await handle.requestPermission({ mode: 'readwrite' })
    return next === 'granted'
  } catch {
    return false
  }
}

/** 按相对路径取文件句柄；中间目录不存在时抛出可读错误。 */
export async function resolveFileHandle(
  root: ConfigDirectoryHandle,
  segments: string[],
  createFile = false,
): Promise<ConfigFileHandle> {
  let current = root
  for (const segment of segments.slice(0, -1)) {
    current = await current.getDirectoryHandle(segment)
  }
  return current.getFileHandle(segments[segments.length - 1], { create: createFile })
}

/** DSH 的 profile 目录名不固定，遍历 ~/.dsh/profiles 找 cordis.patch.yml。 */
export async function findDshPatchFile(root: ConfigDirectoryHandle): Promise<ConfigFileHandle | null> {
  try {
    const profiles = await root
      .getDirectoryHandle('.dsh')
      .then((dir) => dir.getDirectoryHandle('profiles'))
    for await (const entry of profiles.values()) {
      if (entry.kind !== 'directory') continue
      try {
        return await (entry as ConfigDirectoryHandle).getFileHandle('cordis.patch.yml')
      } catch {
        // 该 profile 没有 patch 文件，继续找
      }
    }
  } catch {
    return null
  }
  return null
}

/** 三个目标相对用户主目录的位置。 */
export const AGENT_CONFIG_PATHS: Record<string, string[]> = {
  workbuddy: ['.workbuddy', 'models.json'],
  zcode: ['.zcode', 'v2', 'provider_config.json'],
  dsh: ['.dsh', 'profiles'],
}
