/**
 * src/upstream-ext/demo/adapter.ts —— 把 axios 的传输层换成内存实现
 * =============================================================
 *
 * 为什么改 adapter 而不是改 src/api：src/api/** 是后端契约，属于只读区。
 * axios 的 adapter 是公开扩展点：dispatchRequest 里 `config.adapter || defaults.adapter`，
 * 返回一个 Promise<AxiosResponse> 即可，拦截器、错误分类、token 刷新全部照常走。
 *
 * 本文件只负责「把请求变成响应」的机械部分：
 *   - 拼出 baseURL + url 的路径、合并 query
 *   - 调用 handlers 拿到业务数据，包成后端的 { code, message, data } 信封
 *   - 出错时构造带 .response 的 AxiosError，让拦截器按真实后端那样分类
 *   - 尊重 AbortSignal（取消要抛 CanceledError，拦截器据此识别）
 *
 * 业务数据在 handlers.ts；本文件不认识任何具体端点。
 */
import axios from 'axios'
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios'

/** handlers 返回的业务数据；异常用 DemoHttpError 表达 */
export interface DemoRequest {
  method: string
  /** 已去掉站点 base 与 /api/v1 前缀的路径，例如 /keys、/keys/101 */
  path: string
  params: Record<string, unknown>
  /** 请求体（已解析的 JSON），没有则为 undefined */
  body: unknown
  headers: Record<string, string>
}

/** 业务层主动抛出的 HTTP 错误 */
export class DemoHttpError extends Error {
  status: number
  code?: string | number
  constructor(status: number, message: string, code?: string | number) {
    super(message)
    this.name = 'DemoHttpError'
    this.status = status
    this.code = code
  }
}

export type DemoHandler = (request: DemoRequest) => unknown

/** 把任意值转成请求头字典 */
function headerRecord(config: InternalAxiosRequestConfig): Record<string, string> {
  const out: Record<string, string> = {}
  const raw = config.headers as unknown
  if (raw && typeof raw === 'object') {
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (value != null) out[key.toLowerCase()] = String(value)
    }
  }
  return out
}

/** 把 config.params 与 url 上已有的 query 合并成一个普通对象 */
function collectParams(config: InternalAxiosRequestConfig, search: string): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const usp = new URLSearchParams(search)
  usp.forEach((value, key) => {
    const existing = out[key]
    if (existing === undefined) out[key] = value
    else if (Array.isArray(existing)) existing.push(value)
    else out[key] = [existing, value]
  })
  const params = config.params as unknown
  if (params && typeof params === 'object') {
    for (const [key, value] of Object.entries(params as Record<string, unknown>)) {
      if (value !== undefined) out[key] = value
    }
  }
  return out
}

/** 站点子路径（例如 /sub2api-web-simple-theme/），构建时由 vite 的 base 决定 */
function siteBase(): string {
  const base = String(import.meta.env.BASE_URL || '/')
  return base === '/' ? '' : base.replace(/\/+$/, '')
}

/** 解析出「去掉站点前缀与 /api/v1」的业务路径 */
export function resolveDemoPath(config: InternalAxiosRequestConfig): { path: string; search: string } {
  const baseURL = String(config.baseURL || '')
  const rawURL = String(config.url || '')
  let combined = rawURL
  if (baseURL && !/^[a-z][a-z\d+.-]*:\/\//i.test(rawURL)) {
    combined = baseURL.replace(/\/+$/, '') + '/' + rawURL.replace(/^\/+/, '')
  }

  let pathname = combined
  let search = ''
  try {
    const url = new URL(combined, typeof window !== 'undefined' ? window.location.origin : 'http://demo.invalid')
    pathname = url.pathname
    search = url.search
  } catch {
    const q = combined.indexOf('?')
    if (q >= 0) {
      pathname = combined.slice(0, q)
      search = combined.slice(q)
    }
  }

  const base = siteBase()
  if (base && pathname.startsWith(base)) pathname = pathname.slice(base.length)
  if (pathname.startsWith('/api/v1')) pathname = pathname.slice('/api/v1'.length)
  if (!pathname.startsWith('/')) pathname = '/' + pathname
  if (pathname.length > 1 && pathname.endsWith('/')) pathname = pathname.replace(/\/+$/, '')
  return { path: pathname, search }
}

/** 构造成功响应（后端信封：{ code: 0, data }） */
export function envelope(data: unknown): { code: number; message: string; data: unknown } {
  return { code: 0, message: 'ok', data }
}

/**
 * 创建演示适配器。
 * @param resolve 业务处理函数，按「方法 + 路径」返回数据；返回 undefined 表示未实现
 */
export function createDemoAdapter(resolve: DemoHandler): AxiosAdapter {
  return async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
    // 取消：必须在分发前后都检查，和真实 adapter 一样
    if (config.signal && config.signal.aborted) {
      throw new axios.CanceledError('canceled', config)
    }

    const method = String(config.method || 'get').toUpperCase()
    const { path, search } = resolveDemoPath(config)
    let body: unknown
    if (typeof config.data === 'string' && config.data.trim() !== '') {
      try {
        body = JSON.parse(config.data)
      } catch {
        body = config.data
      }
    } else {
      body = config.data
    }

    const request: DemoRequest = {
      method,
      path,
      params: collectParams(config, search),
      body,
      headers: headerRecord(config),
    }

    // 让出一次微任务，保证 await 语义与真实网络一致（调用方普遍依赖异步）
    await Promise.resolve()

    let payload: unknown
    try {
      payload = resolve(request)
    } catch (error) {
      if (config.signal && config.signal.aborted) {
        throw new axios.CanceledError('canceled', config)
      }
      if (error instanceof DemoHttpError) {
        const response: AxiosResponse = {
          data: { code: error.code ?? error.status, message: error.message, data: null },
          status: error.status,
          statusText: String(error.status),
          headers: {},
          config,
          request: null,
        }
        throw new axios.AxiosError(
          error.message,
          String(error.code ?? error.status),
          config,
          null,
          response,
        )
      }
      throw error
    }

    return {
      data: envelope(payload),
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': 'application/json' },
      config,
      request: null,
    }
  }
}
