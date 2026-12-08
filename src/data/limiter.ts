// HTTP for public APIs: at most N parallel requests per host, exponential backoff on 429,
// a 10 s timeout per attempt, and cancellation via AbortSignal.
// Errors never carry the URL: it contains the address being checked.

import type { FailureReason } from '@/core/types'

export class RequestError extends Error {
  constructor(readonly reason: FailureReason) {
    super(`Request failed: ${reason}`)
    this.name = 'RequestError'
  }
}

export interface HttpOptions {
  readonly maxPerHost?: number
  readonly timeoutMs?: number
  /** Retries after a 429 before giving up with 'rate-limited'. */
  readonly retries?: number
  readonly baseDelayMs?: number
  readonly maxDelayMs?: number
  readonly fetch?: typeof fetch
  readonly sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  readonly isOffline?: () => boolean
}

export interface Http {
  /** Response body as text, for parsers that must see exact digits (amounts above 2^53). */
  getText(url: string, signal?: AbortSignal): Promise<string>
  getJson(url: string, signal?: AbortSignal): Promise<unknown>
  /** POST a JSON body (JSON-RPC), parse the JSON answer. */
  postJson(url: string, body: unknown, signal?: AbortSignal): Promise<unknown>
}

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError')
}

export function isAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === 'AbortError'
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError())
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(t)
      reject(abortError())
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

const browserOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/** Retry-After in seconds (the HTTP-date form is ignored). */
function retryAfterMs(res: Response): number | null {
  const v = res.headers.get('retry-after')
  if (v === null || !/^\d+$/.test(v.trim())) return null
  return Number(v.trim()) * 1000
}

export function createHttp(opts: HttpOptions = {}): Http {
  const maxPerHost = opts.maxPerHost ?? 3
  const timeoutMs = opts.timeoutMs ?? 10_000
  const retries = opts.retries ?? 3
  const baseDelayMs = opts.baseDelayMs ?? 1_000
  const maxDelayMs = opts.maxDelayMs ?? 16_000
  const doFetch = opts.fetch ?? ((input, init) => globalThis.fetch(input, init))
  const sleep = opts.sleep ?? defaultSleep
  const isOffline = opts.isOffline ?? browserOffline

  const hosts = new Map<string, { active: number; waiting: (() => void)[] }>()

  async function acquire(host: string, signal?: AbortSignal): Promise<() => void> {
    let slot = hosts.get(host)
    if (!slot) hosts.set(host, (slot = { active: 0, waiting: [] }))
    const s = slot
    if (s.active >= maxPerHost) {
      await new Promise<void>((resolve, reject) => {
        const wake = () => {
          signal?.removeEventListener('abort', onAbort)
          resolve()
        }
        const onAbort = () => {
          s.waiting.splice(s.waiting.indexOf(wake), 1)
          reject(abortError())
        }
        if (signal?.aborted) return reject(abortError())
        signal?.addEventListener('abort', onAbort, { once: true })
        s.waiting.push(wake)
      })
    }
    s.active++
    return () => {
      s.active--
      s.waiting.shift()?.()
    }
  }

  async function attempt(url: string, body: string | null, signal?: AbortSignal): Promise<Response> {
    if (signal?.aborted) throw abortError()
    const timeout = AbortSignal.timeout(timeoutMs)
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout
    try {
      return await doFetch(url, {
        method: body === null ? 'GET' : 'POST',
        signal: combined,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        // Keep checked addresses out of the browser's HTTP cache.
        cache: 'no-store',
        headers: body === null ? { accept: 'application/json' } : { accept: 'application/json', 'content-type': 'application/json' },
        ...(body === null ? {} : { body }),
      })
    } catch {
      if (signal?.aborted) throw abortError()
      if (timeout.aborted) throw new RequestError('timeout')
      throw new RequestError(isOffline() ? 'offline' : 'network')
    }
  }

  async function request(url: string, body: string | null, signal?: AbortSignal): Promise<string> {
    const host = new URL(url).host
    for (let i = 0; ; i++) {
      const release = await acquire(host, signal)
      let res: Response
      try {
        res = await attempt(url, body, signal)
        if (res.ok) {
          try {
            return await res.text()
          } catch {
            if (signal?.aborted) throw abortError()
            throw new RequestError('network')
          }
        }
      } finally {
        release()
      }
      if (res.status !== 429) throw new RequestError('http')
      if (i >= retries) throw new RequestError('rate-limited')
      const wait = Math.min(maxDelayMs, retryAfterMs(res) ?? baseDelayMs * 2 ** i)
      await sleep(wait, signal)
    }
  }

  function parse(text: string): unknown {
    try {
      return JSON.parse(text) as unknown
    } catch {
      throw new RequestError('invalid-response')
    }
  }

  return {
    getText: (url, signal) => request(url, null, signal),
    getJson: async (url, signal) => parse(await request(url, null, signal)),
    postJson: async (url, body, signal) => parse(await request(url, JSON.stringify(body), signal)),
  }
}
