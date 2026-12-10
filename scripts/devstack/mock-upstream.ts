/**
 * scripts/devstack/mock-upstream.ts —— 本地模型上游桩服务（随 bun run server 常驻）
 *
 * 只替代「上游模型厂商」这一层，其余全部是真的：真实后端、真实 PostgreSQL / Redis、
 * 真实网关注入鉴权与计费、用量记录真实写入数据库。本文件只负责把本该发往
 * OpenAI / Anthropic 的请求在本地应答，避免开发时依赖外网和真实 API Key。
 *
 * 为什么需要它：USD 演示用户的用量数据（仪表盘模型分布 / Token 趋势 / 最近调用、
 * 使用记录页）只能由**真实的网关调用**产生——管理端没有写入用量日志的接口。
 * 所以 seed 建一个 openai 账号把 base_url 指向本服务 :18080，再用 USD 用户的 key
 * 打几次网关，后端自己记用量。数据是真的，那把 key 在整个开发期间都能真的调通。
 *
 * 只监听 127.0.0.1。按模型名回不同的 token 数，让模型分布图有差异；
 * 同时支持 chat/completions、messages、embeddings、responses 四个入口，
 * 让「端点分布」也有多条。
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { getPort } from './paths.ts'

interface MockReply {
  content: string
  inputTokens: number
  outputTokens: number
}

/** 模型名 → 回复与 usage（和 seed-data 里 USAGE_CALLS 对齐，token 数各不相同） */
const REPLIES: Record<string, MockReply> = {
  'gpt-4o': { content: '这是 mock 上游对 gpt-4o 的回复。', inputTokens: 320, outputTokens: 96 },
  'gpt-4o-mini': { content: 'mock 回复：gpt-4o-mini，短小精悍。', inputTokens: 150, outputTokens: 40 },
  'gpt-4.1': { content: 'mock 回复：gpt-4.1，长一点的内容，便于观察输出 token 的变化趋势与计费差异。', inputTokens: 480, outputTokens: 210 },
  'gpt-4.1-mini': { content: 'mock 回复：gpt-4.1-mini。', inputTokens: 210, outputTokens: 74 },
  'gpt-3.5-turbo': { content: 'mock 回复：gpt-3.5-turbo，最便宜的一档。', inputTokens: 90, outputTokens: 26 },
  'o3-mini': { content: 'mock 回复：o3-mini，推理模型。', inputTokens: 640, outputTokens: 320 },
  'o4-mini': { content: 'mock 回复：o4-mini。', inputTokens: 720, outputTokens: 288 },
  'text-embedding-3-small': { content: '', inputTokens: 128, outputTokens: 0 },
  'text-embedding-3-large': { content: '', inputTokens: 256, outputTokens: 0 },
  'claude-sonnet-4-5': { content: 'mock 回复：claude-sonnet-4-5。', inputTokens: 260, outputTokens: 120 },
  'claude-haiku-4-5': { content: 'mock 回复：claude-haiku-4-5，速度快。', inputTokens: 120, outputTokens: 48 },
}

function usageOf(r: MockReply): Record<string, number> {
  return { prompt_tokens: r.inputTokens, completion_tokens: r.outputTokens, total_tokens: r.inputTokens + r.outputTokens }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let body = ''
    req.on('data', (c: Buffer) => { body += c.toString('utf8') })
    req.on('end', () => resolve(body))
  })
}

/** 假向量：维度小一点，够后端记录 usage 即可 */
function fakeEmbedding(dim = 16): number[] {
  return Array.from({ length: dim }, (_, i) => Number((Math.sin(i + 1) / 8).toFixed(6)))
}

function handle(req: IncomingMessage, res: ServerResponse): void {
  void readBody(req).then((body) => {
    const url = req.url ?? ''
    const match = /\/(chat\/completions|messages|embeddings|responses)(\?|$)/.exec(url)
    if (!match) {
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: { message: 'mock upstream: not found ' + url } }))
      return
    }
    const kind = match[1]
    let model = kind === 'embeddings' ? 'text-embedding-3-small' : 'gpt-4o'
    let stream = false
    try {
      const parsed = JSON.parse(body || '{}') as { model?: string; stream?: boolean }
      model = parsed.model ?? model
      stream = Boolean(parsed.stream)
    } catch {
      /* 空 body 用默认模型 */
    }
    const reply = REPLIES[model] ?? { content: 'mock 回复：' + model, inputTokens: 200, outputTokens: 80 }
    const id = 'mock-' + Math.random().toString(36).slice(2, 10)
    const created = Math.floor(Date.now() / 1000)

    // ---- embeddings ----
    if (kind === 'embeddings') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        object: 'list',
        data: [{ object: 'embedding', index: 0, embedding: fakeEmbedding() }],
        model,
        usage: { prompt_tokens: reply.inputTokens, total_tokens: reply.inputTokens },
      }))
      return
    }

    // ---- responses（OpenAI Responses API）----
    if (kind === 'responses') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        id,
        object: 'response',
        created_at: created,
        model,
        status: 'completed',
        output: [{
          type: 'message',
          id: id + '-msg',
          role: 'assistant',
          status: 'completed',
          content: [{ type: 'output_text', text: reply.content, annotations: [] }],
        }],
        usage: {
          input_tokens: reply.inputTokens,
          output_tokens: reply.outputTokens,
          total_tokens: reply.inputTokens + reply.outputTokens,
        },
      }))
      return
    }

    // ---- chat/completions 与 messages ----
    if (stream) {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' })
      const chunk = (delta: Record<string, unknown>, finish: string | null = null): string =>
        'data: ' + JSON.stringify({ id, object: 'chat.completion.chunk', created, model, choices: [{ index: 0, delta, finish_reason: finish }] }) + '\n\n'
      res.write(chunk({ role: 'assistant', content: '' }))
      res.write(chunk({ content: reply.content }))
      res.write(chunk({}, 'stop'))
      // 最后一帧带 usage（OpenAI stream_options.include_usage 的形态）
      res.write('data: ' + JSON.stringify({ id, object: 'chat.completion.chunk', created, model, choices: [], usage: usageOf(reply) }) + '\n\n')
      res.end('data: [DONE]\n\n')
      return
    }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({
      id, object: 'chat.completion', created, model,
      choices: [{ index: 0, message: { role: 'assistant', content: reply.content }, finish_reason: 'stop' }],
      usage: usageOf(reply),
    }))
  })
}

let server: Server | undefined

/** 启动 mock 上游（已在跑则复用；端口被占说明上次没停干净，直接复用） */
export async function startMock(): Promise<void> {
  if (server) return
  const port = getPort('mock')
  server = createServer(handle)
  await new Promise<void>((resolve, reject) => {
    server!.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE') {
        server = undefined
        resolve() // 已有实例在跑，复用
        return
      }
      reject(error)
    })
    server!.listen(port, '127.0.0.1', () => resolve())
  })
}

export async function stopMock(): Promise<void> {
  if (!server) return
  const s = server
  server = undefined
  s.closeAllConnections?.()
  await new Promise<void>((resolve) => s.close(() => resolve()))
}
