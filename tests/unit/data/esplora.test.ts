import { describe, expect, it, vi } from 'vitest'
import { createEsplora, CONFIRMED_PAGE_SIZE } from '@/data/esplora'
import { RequestError, type Http } from '@/data/limiter'

const counts = (funded: number, fundedSum: number, spent: number, spentSum: number) => ({
  funded_txo_count: funded,
  funded_txo_sum: fundedSum,
  spent_txo_count: spent,
  spent_txo_sum: spentSum,
  tx_count: funded + spent,
})
const stats = (chain = counts(0, 0, 0, 0), mempool = counts(0, 0, 0, 0)) => ({ chain_stats: chain, mempool_stats: mempool })

/** Routes answer with a raw body (string) or an object serialised as JSON. */
function fakeHttp(routes: Record<string, unknown | RequestError>): Http & { calls: string[] } {
  const calls: string[] = []
  const getText = vi.fn(async (url: string) => {
    calls.push(url)
    const r = routes[url]
    if (r instanceof RequestError) throw r
    if (r === undefined) throw new RequestError('http')
    return typeof r === 'string' ? r : JSON.stringify(r)
  })
  return {
    calls,
    getText,
    getJson: async (url: string) => JSON.parse(await getText(url)) as unknown,
    postJson: () => Promise.reject(new Error('not used')),
  }
}

const A = 'https://a.test/api'
const B = 'https://b.test/api'

describe('stats', () => {
  it('sums chain and mempool, balance in BigInt', async () => {
    const http = fakeHttp({ [`${A}/address/x`]: stats(counts(3, 2_100_000_000_000_000, 1, 1), counts(1, 5, 1, 2)) })
    const s = await createEsplora(http, [A, B]).stats('address/x')
    expect(s).toEqual({ fundedCount: 4, spentCount: 2, balance: 2_100_000_000_000_002n })
  })

  it('falls back to the second host when the first fails', async () => {
    const http = fakeHttp({ [`${A}/address/x`]: new RequestError('http'), [`${B}/address/x`]: stats() })
    await expect(createEsplora(http, [A, B]).stats('address/x')).resolves.toEqual({ fundedCount: 0, spentCount: 0, balance: 0n })
    expect(http.calls).toEqual([`${A}/address/x`, `${B}/address/x`])
  })

  it('falls back when the first answer does not match the schema', async () => {
    const http = fakeHttp({ [`${A}/address/x`]: { chain_stats: {} }, [`${B}/address/x`]: stats() })
    await expect(createEsplora(http, [A, B]).stats('address/x')).resolves.toBeTruthy()
  })

  it('keeps sums above 2^53 exact (busy addresses, seen live)', async () => {
    // Synthetic body. Live answers for busy addresses carry sums near 1.8e16 sat (tests/live).
    const raw =
      '{"address":"x","chain_stats":{"funded_txo_count":480647,"funded_txo_sum":18190247532141969,' +
      '"spent_txo_count":480643,"spent_txo_sum":18190247532141900,"tx_count":480700},' +
      '"mempool_stats":{"funded_txo_count":0,"funded_txo_sum":0,"spent_txo_count":0,"spent_txo_sum":0,"tx_count":0}}'
    expect(JSON.parse(raw).chain_stats.funded_txo_sum).not.toBe(18190247532141969n)
    const s = await createEsplora(fakeHttp({ [`${A}/address/x`]: raw }), [A]).stats('address/x')
    expect(s.balance).toBe(69n)
  })

  it('rejects negative balances, fractions and unsafe counts as invalid-response', async () => {
    const fraction = JSON.stringify(stats()).replace('"funded_txo_sum":0', '"funded_txo_sum":1.5')
    const negative = JSON.stringify(stats()).replace('"funded_txo_sum":0', '"funded_txo_sum":-1')
    for (const bad of [stats(counts(1, 1, 1, 2)), stats(counts(2 ** 60, 1, 0, 0)), fraction, negative]) {
      const http = fakeHttp({ [`${A}/address/x`]: bad })
      await expect(createEsplora(http, [A]).stats('address/x')).rejects.toMatchObject({ reason: 'invalid-response' })
    }
  })

  it('reports the most telling reason when every host fails', async () => {
    const http = fakeHttp({ [`${A}/address/x`]: new RequestError('http'), [`${B}/address/x`]: new RequestError('rate-limited') })
    await expect(createEsplora(http, [A, B]).stats('address/x')).rejects.toMatchObject({ reason: 'rate-limited' })
  })

  it('stops at the first host when offline', async () => {
    const http = fakeHttp({ [`${A}/address/x`]: new RequestError('offline') })
    await expect(createEsplora(http, [A, B]).stats('address/x')).rejects.toMatchObject({ reason: 'offline' })
    expect(http.calls).toHaveLength(1)
  })
})

describe('txs', () => {
  const tx = (n: number, confirmed = true) => ({
    txid: n.toString(16).padStart(64, '0'),
    vin: [{ is_coinbase: false, scriptsig: '', witness: ['00'], prevout: { scriptpubkey: '0014' + '11'.repeat(20), value: 1 } }],
    vout: [{ scriptpubkey: '51', value: 1 }],
    status: { confirmed },
  })

  it('first page: /txs; next page from the last confirmed txid when the page is full', async () => {
    const page = [tx(999, false), ...Array.from({ length: CONFIRMED_PAGE_SIZE }, (_, i) => tx(i + 1))]
    const http = fakeHttp({ [`${A}/address/x/txs`]: page })
    const r = await createEsplora(http, [A]).txs('address/x', null)
    expect(r.txs).toHaveLength(26)
    expect(r.next).toBe(tx(CONFIRMED_PAGE_SIZE).txid)
    expect(r.txs[0]?.inputs[0]).toEqual({ scriptsig: '', witness: ['00'], prevoutScript: '0014' + '11'.repeat(20) })
  })

  it('later pages: /txs/chain/:last; a short page ends the history', async () => {
    const after = tx(5).txid
    const http = fakeHttp({ [`${A}/address/x/txs/chain/${after}`]: [tx(4), tx(3)] })
    const r = await createEsplora(http, [A]).txs('address/x', after)
    expect(r.next).toBeNull()
    expect(http.calls).toEqual([`${A}/address/x/txs/chain/${after}`])
  })

  it('maps coinbase inputs and missing witness', async () => {
    const cb = { ...tx(1), vin: [{ is_coinbase: true, scriptsig: '04ff', prevout: null }] }
    const http = fakeHttp({ [`${A}/scripthash/h/txs`]: [cb] })
    const r = await createEsplora(http, [A]).txs('scripthash/h', null)
    expect(r.txs[0]?.inputs[0]).toEqual({ scriptsig: '04ff', witness: [], prevoutScript: null })
  })

  it('rejects upper-case or odd-length hex', async () => {
    const bad = { ...tx(1), vout: [{ scriptpubkey: 'ABC', value: 1 }] }
    const http = fakeHttp({ [`${A}/address/x/txs`]: [bad] })
    await expect(createEsplora(http, [A]).txs('address/x', null)).rejects.toMatchObject({ reason: 'invalid-response' })
  })
})
