import { describe, expect, it, vi } from 'vitest'
import { createHttp, isAbort, RequestError } from '@/data/limiter'

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })

const noSleep = () => Promise.resolve()

async function reason(p: Promise<unknown>): Promise<string> {
  try {
    await p
    return 'resolved'
  } catch (e) {
    return e instanceof RequestError ? e.reason : String(e)
  }
}

describe('createHttp', () => {
  it('returns parsed JSON and sends no credentials, referrer or cache', async () => {
    const fetch = vi.fn(async () => json({ a: 1 }))
    const http = createHttp({ fetch })
    await expect(http.getJson('https://h.test/x')).resolves.toEqual({ a: 1 })
    const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1]
    expect(init.credentials).toBe('omit')
    expect(init.referrerPolicy).toBe('no-referrer')
    expect(init.cache).toBe('no-store')
  })

  it('runs at most 3 requests per host at once, other hosts unaffected', async () => {
    const active: Record<string, number> = {}
    const peak: Record<string, number> = {}
    const fetch = vi.fn(async (url: string | URL | Request) => {
      const host = new URL(String(url)).host
      active[host] = (active[host] ?? 0) + 1
      peak[host] = Math.max(peak[host] ?? 0, active[host])
      await new Promise((r) => setTimeout(r, 5))
      active[host]--
      return json({})
    })
    const http = createHttp({ fetch })
    await Promise.all([
      ...Array.from({ length: 10 }, (_, i) => http.getJson(`https://a.test/${i}`)),
      ...Array.from({ length: 4 }, (_, i) => http.getJson(`https://b.test/${i}`)),
    ])
    expect(peak).toEqual({ 'a.test': 3, 'b.test': 3 })
    expect(fetch).toHaveBeenCalledTimes(14)
  })

  it('backs off exponentially on 429, then succeeds', async () => {
    const waits: number[] = []
    const fetch = vi.fn().mockResolvedValueOnce(json({}, 429)).mockResolvedValueOnce(json({}, 429)).mockResolvedValueOnce(json({ ok: 1 }))
    const http = createHttp({ fetch, baseDelayMs: 100, sleep: async (ms) => void waits.push(ms) })
    await expect(http.getJson('https://h.test/x')).resolves.toEqual({ ok: 1 })
    expect(waits).toEqual([100, 200])
  })

  it('honours Retry-After seconds, capped', async () => {
    const waits: number[] = []
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json({}, 429, { 'retry-after': '3' }))
      .mockResolvedValueOnce(json({}, 429, { 'retry-after': '600' }))
      .mockResolvedValueOnce(json({}))
    const http = createHttp({ fetch, maxDelayMs: 16_000, sleep: async (ms) => void waits.push(ms) })
    await http.getJson('https://h.test/x')
    expect(waits).toEqual([3000, 16_000])
  })

  it('gives up with rate-limited after the retries', async () => {
    const fetch = vi.fn(async () => json({}, 429))
    const http = createHttp({ fetch, retries: 2, sleep: noSleep })
    expect(await reason(http.getJson('https://h.test/x'))).toBe('rate-limited')
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('maps other HTTP errors to http without retrying', async () => {
    const fetch = vi.fn(async () => json({}, 503))
    expect(await reason(createHttp({ fetch }).getJson('https://h.test/x'))).toBe('http')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('maps a body that is not JSON to invalid-response', async () => {
    const fetch = vi.fn(async () => new Response('<html>', { status: 200 }))
    expect(await reason(createHttp({ fetch }).getJson('https://h.test/x'))).toBe('invalid-response')
  })

  it('times out a request that hangs', async () => {
    const fetch = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
    )
    expect(await reason(createHttp({ fetch, timeoutMs: 20 }).getJson('https://h.test/x'))).toBe('timeout')
  })

  it('reports offline when the browser says so, network otherwise', async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await reason(createHttp({ fetch, isOffline: () => true }).getJson('https://h.test/x'))).toBe('offline')
    expect(await reason(createHttp({ fetch, isOffline: () => false }).getJson('https://h.test/x'))).toBe('network')
  })

  it('propagates a caller abort as AbortError, not a failure', async () => {
    const ctrl = new AbortController()
    const fetch = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new TypeError('aborted')))),
    )
    const p = createHttp({ fetch }).getJson('https://h.test/x', ctrl.signal)
    ctrl.abort()
    await expect(p).rejects.toSatisfy(isAbort)
  })

  it('aborts a request waiting for a slot and frees nothing it did not take', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    const fetch = vi.fn(async () => {
      await gate
      return json({})
    })
    const http = createHttp({ fetch, maxPerHost: 1 })
    const first = http.getJson('https://h.test/1')
    const ctrl = new AbortController()
    const waiting = http.getJson('https://h.test/2', ctrl.signal)
    ctrl.abort()
    await expect(waiting).rejects.toSatisfy(isAbort)
    release()
    await first
    await expect(http.getJson('https://h.test/3')).resolves.toEqual({})
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('never puts the URL into an error message', async () => {
    const fetch = vi.fn(async () => json({}, 500))
    const err = await createHttp({ fetch })
      .getJson('https://h.test/address/bc1qsecretlookingaddress')
      .catch((e: unknown) => e)
    expect(String((err as Error).message)).not.toContain('bc1q')
  })
})

describe('postJson', () => {
  it('POSTs a JSON body with a JSON content type', async () => {
    const fetch = vi.fn(async () => json([{ id: 1 }]))
    await expect(createHttp({ fetch }).postJson('https://h.test/', [{ a: 1 }])).resolves.toEqual([{ id: 1 }])
    const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1]
    expect(init.method).toBe('POST')
    expect(init.body).toBe('[{"a":1}]')
    expect((init.headers as Record<string, string>)['content-type']).toBe('application/json')
    expect(init.credentials).toBe('omit')
  })
})
