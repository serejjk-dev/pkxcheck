import { describe, expect, it, vi } from 'vitest'
import { OutScript } from '@scure/btc-signer'
import { addressTargets, keyTargets, type BtcTarget } from '@/core/btc/classify'
import type { AddressStats } from '@/core/btc/evaluate'
import type { TxView } from '@/core/btc/spend'
import { checkBtcEntry, searchProof } from '@/data/checkBtc'
import type { Esplora, TxPage } from '@/data/esplora'
import { RequestError } from '@/data/limiter'
import { FAKE_SIG, hex, pubkey, pushes, spendTx, TXID_A, TXID_B } from '../../fixtures/btc'

const K = hex(pubkey(9))
const keyT = keyTargets(K)
const t = (type: string, ts: readonly BtcTarget[] = keyT) => {
  const x = ts.find((y) => y.type === type)
  if (!x) throw new Error(type)
  return x
}

const ZERO: AddressStats = { fundedCount: 0, spentCount: 0, balance: 0n }

function fakeEsplora(stats: Record<string, AddressStats | RequestError>, pages: Record<string, TxPage[]> = {}) {
  const txCalls: string[] = []
  const e: Esplora = {
    stats: vi.fn(async (path: string) => {
      const s = stats[path] ?? ZERO
      if (s instanceof RequestError) throw s
      return s
    }),
    txs: vi.fn(async (path: string, after: string | null) => {
      txCalls.push(`${path}@${after ?? ''}`)
      const list = pages[path] ?? []
      const i = after === null ? 0 : Number(after)
      return list[i] ?? { txs: [], next: null }
    }),
  }
  return Object.assign(e, { txCalls })
}

const wpkhSpend = (txid: string): TxView =>
  spendTx(txid, [{ scriptsig: '', witness: [hex(FAKE_SIG), K], prevoutScript: t('p2wpkh').script }])

describe('checkBtcEntry', () => {
  const entry = { kind: 'btc-address', type: 'p2wpkh', address: t('p2wpkh').address ?? '', line: 1 } as const

  it('unused address → NOT_REVEALED, queries the address and both siblings, no history search', async () => {
    const e = fakeEsplora({})
    const r = await checkBtcEntry(entry, { esplora: e })
    expect(r.verdict).toBe('NOT_REVEALED')
    expect(e.stats).toHaveBeenCalledTimes(3)
    expect(e.txs).not.toHaveBeenCalled()
  })

  it('spent address → finds the spend, extracts the key, checks derived P2PK and P2TR', async () => {
    const e = fakeEsplora(
      { [t('p2wpkh').path]: { fundedCount: 2, spentCount: 1, balance: 100n }, [t('p2tr').path]: { fundedCount: 1, spentCount: 0, balance: 7n } },
      { [t('p2wpkh').path]: [{ txs: [spendTx(TXID_B, [])], next: '1' }, { txs: [wpkhSpend(TXID_A)], next: null }] },
    )
    const r = await checkBtcEntry(entry, { esplora: e })
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.proof).toEqual({ txid: TXID_A, targetId: entry.address })
    expect(r.balanceAtRisk).toBe(107n)
    expect(r.outputs.map((o) => [o.target.type, o.target.role])).toEqual([
      ['p2wpkh', 'input'],
      ['p2pkh', 'sibling'],
      ['p2sh-p2wpkh', 'sibling'],
      ['p2pk', 'derived'],
      ['p2tr', 'derived'],
    ])
    expect(e.txCalls).toEqual([`${t('p2wpkh').path}@`, `${t('p2wpkh').path}@1`])
  })

  it('stops the history search at the page limit and reports proof not loaded', async () => {
    const endless: TxPage[] = Array.from({ length: 20 }, (_, i) => ({ txs: [spendTx(TXID_B, [])], next: String(i + 1) }))
    const e = fakeEsplora({ [t('p2wpkh').path]: { fundedCount: 1, spentCount: 1, balance: 0n } }, { [t('p2wpkh').path]: endless })
    const r = await checkBtcEntry(entry, { esplora: e, maxProofPages: 3 })
    expect(e.txs).toHaveBeenCalledTimes(3)
    expect(r.verdict).toBe('EXPOSED_EMPTY')
    expect(r.proof).toBe('not-loaded')
  })

  it('network failures never produce NOT_REVEALED', async () => {
    for (const failing of [t('p2wpkh').path, t('p2pkh').path, t('p2sh-p2wpkh').path]) {
      const e = fakeEsplora({ [failing]: new RequestError('timeout') })
      const r = await checkBtcEntry(entry, { esplora: e })
      expect(r.verdict).toBe('INCONCLUSIVE')
    }
    const all = fakeEsplora({
      [t('p2wpkh').path]: new RequestError('offline'),
      [t('p2pkh').path]: new RequestError('offline'),
      [t('p2sh-p2wpkh').path]: new RequestError('offline'),
    })
    expect((await checkBtcEntry(entry, { esplora: all })).verdict).toBe('ERROR')
  })

  it('a P2SH address that turns out to be P2SH-P2WPKH pulls in the key’s other outputs', async () => {
    const nested = t('p2sh-p2wpkh')
    const redeem = OutScript.encode({ type: 'wpkh', hash: Uint8Array.from(t('p2wpkh').script.slice(4).match(/../g) ?? [], (b) => parseInt(b, 16)) })
    const spend = spendTx(TXID_A, [{ scriptsig: pushes(redeem), witness: [hex(FAKE_SIG), K], prevoutScript: nested.script }])
    const e = fakeEsplora(
      { [nested.path]: { fundedCount: 1, spentCount: 1, balance: 0n }, [t('p2pkh').path]: { fundedCount: 1, spentCount: 0, balance: 55n } },
      { [nested.path]: [{ txs: [spend], next: null }] },
    )
    const r = await checkBtcEntry({ kind: 'btc-address', type: 'p2sh', address: nested.address ?? '', line: 1 }, { esplora: e })
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.balanceAtRisk).toBe(55n)
    expect(r.outputs.map((o) => o.target.type)).toEqual(['p2sh', 'p2pkh', 'p2wpkh', 'p2pk', 'p2tr'])
  })

  it('public key entry queries all five outputs; a used P2PK output exposes it', async () => {
    const e = fakeEsplora(
      { [t('p2pk').path]: { fundedCount: 1, spentCount: 0, balance: 0n }, [t('p2pkh').path]: { fundedCount: 1, spentCount: 0, balance: 9n } },
      { [t('p2pk').path]: [{ txs: [spendTx(TXID_A, [], [t('p2pk').script])], next: null }] },
    )
    const r = await checkBtcEntry({ kind: 'btc-pubkey', compressed: true, hex: K, line: 1 }, { esplora: e })
    expect(e.stats).toHaveBeenCalledTimes(5)
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.reasons).toEqual(['P2PK_OUTPUT'])
    expect(r.proof).toEqual({ txid: TXID_A, targetId: t('p2pk').id })
  })

  it('cancellation propagates instead of becoming a failure', async () => {
    const e = fakeEsplora({})
    e.stats = vi.fn(async () => {
      throw new DOMException('Aborted', 'AbortError')
    })
    await expect(checkBtcEntry(entry, { esplora: e })).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('searchProof', () => {
  it('reports a failed history request as failed, not as not-found', async () => {
    const e = fakeEsplora({})
    e.txs = vi.fn(async () => {
      throw new RequestError('rate-limited')
    })
    await expect(searchProof(e, addressTargets('p2wpkh', t('p2wpkh').address ?? '')[0]!, 3)).resolves.toEqual({
      status: 'failed',
      reason: 'rate-limited',
    })
  })
})
