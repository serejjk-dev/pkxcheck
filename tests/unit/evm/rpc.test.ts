import { describe, expect, it, vi } from 'vitest'
import { EVM_NETWORKS } from '@/core/evm/chains'
import { checkEvmEntry } from '@/data/checkEvm'
import { RequestError, type Http } from '@/data/limiter'
import { batchFor, createRpc, parseBatch, type Rpc } from '@/data/rpc'
import { EVM_RPC, EVM_RPC_ENDPOINTS } from '@/config/endpoints'

const ADDR = '0x' + 'ab'.repeat(20)
const answer = (code: string, nonce: string, balance: string) => [
  { jsonrpc: '2.0', id: 3, result: balance },
  { jsonrpc: '2.0', id: 1, result: code },
  { jsonrpc: '2.0', id: 2, result: nonce },
]

describe('batch', () => {
  it('asks for code at latest, nonce at pending, balance at latest', () => {
    expect(batchFor(ADDR)).toEqual([
      { jsonrpc: '2.0', id: 1, method: 'eth_getCode', params: [ADDR, 'latest'] },
      { jsonrpc: '2.0', id: 2, method: 'eth_getTransactionCount', params: [ADDR, 'pending'] },
      { jsonrpc: '2.0', id: 3, method: 'eth_getBalance', params: [ADDR, 'latest'] },
    ])
  })

  it('matches answers by id and keeps wei exact', () => {
    expect(parseBatch(answer('0xEF0100' + '11'.repeat(20), '0x1f', '0x152d02c7e14af6800000'))).toEqual({
      code: '0xef0100' + '11'.repeat(20),
      nonce: 31n,
      balance: 100_000n * 10n ** 18n,
    })
  })

  it('rejects errors, missing answers and malformed values', () => {
    const bad = [
      [{ jsonrpc: '2.0', id: 1, error: { code: -32603, message: 'Internal error' } }, ...answer('0x', '0x0', '0x0').slice(0, 2)],
      answer('0x', '0x0', '0x0').slice(0, 2),
      answer('0x', '12', '0x0'),
      answer('0x1', '0x0', '0x0'),
      { jsonrpc: '2.0', id: 1, result: '0x' },
    ]
    for (const b of bad) expect(() => parseBatch(b)).toThrow()
  })
})

function fakeHttp(byUrl: Record<string, unknown | RequestError>): Http & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    getText: () => Promise.reject(new Error('unused')),
    getJson: () => Promise.reject(new Error('unused')),
    postJson: vi.fn(async (url: string) => {
      calls.push(url)
      const r = byUrl[url]
      if (r instanceof RequestError) throw r
      if (r === undefined) throw new RequestError('http')
      return r
    }),
  }
}

describe('createRpc', () => {
  const eps = { ...EVM_RPC, ethereum: ['https://a.test', 'https://b.test'] }

  it('falls back to the next RPC on failure or a malformed answer', async () => {
    for (const first of [new RequestError('http'), { jsonrpc: '2.0' }]) {
      const http = fakeHttp({ 'https://a.test': first, 'https://b.test': answer('0x', '0x2', '0x0') })
      await expect(createRpc(http, eps).accountState('ethereum', ADDR)).resolves.toEqual({ code: '0x', nonce: 2n, balance: 0n })
      expect(http.calls).toEqual(['https://a.test', 'https://b.test'])
    }
  })

  it('reports the most telling reason when all RPCs fail', async () => {
    const http = fakeHttp({ 'https://a.test': new RequestError('http'), 'https://b.test': new RequestError('rate-limited') })
    await expect(createRpc(http, eps).accountState('ethereum', ADDR)).rejects.toMatchObject({ reason: 'rate-limited' })
  })
})

describe('checkEvmEntry', () => {
  const entry = { kind: 'evm-address', address: ADDR, line: 1 } as const

  it('checks all six networks and reports each one', async () => {
    const seen: string[] = []
    const rpc: Rpc = {
      accountState: vi.fn(async (net) => {
        if (net === 'bnb') throw new RequestError('timeout')
        return { code: '0x', nonce: net === 'base' ? 1n : 0n, balance: 0n }
      }),
    }
    const r = await checkEvmEntry(entry, { rpc, onNetwork: (id, s) => seen.push(`${id}:${s}`) })
    expect(rpc.accountState).toHaveBeenCalledTimes(6)
    expect(seen.sort()).toEqual(['arbitrum:done', 'base:done', 'bnb:failed', 'ethereum:done', 'optimism:done', 'polygon:done'])
    expect(r.verdict).toBe('INCONCLUSIVE')
    expect(r.keyRevealed).toBe(true)
  })

  it('failures on every network → ERROR, never NOT_REVEALED', async () => {
    const rpc: Rpc = { accountState: async () => Promise.reject(new RequestError('offline')) }
    expect((await checkEvmEntry(entry, { rpc })).verdict).toBe('ERROR')
  })

  it('propagates cancellation', async () => {
    const rpc: Rpc = { accountState: async () => Promise.reject(new DOMException('Aborted', 'AbortError')) }
    await expect(checkEvmEntry(entry, { rpc })).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('RPC config', () => {
  it('has at least two https RPCs from two operators per network', () => {
    for (const n of EVM_NETWORKS) {
      const urls = EVM_RPC[n.id]
      expect(urls.length).toBeGreaterThanOrEqual(2)
      expect(urls.every((u) => new URL(u).protocol === 'https:')).toBe(true)
      const operators = new Set(urls.map((u) => new URL(u).hostname.split('.').slice(-2).join('.')))
      expect(operators.size).toBeGreaterThanOrEqual(2)
    }
    expect(EVM_RPC_ENDPOINTS.length).toBe(Object.values(EVM_RPC).flat().length)
  })
})
