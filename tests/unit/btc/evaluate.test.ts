import { describe, expect, it } from 'vitest'
import { addressTargets, keyTargets, targetsFromRevealedKey, type BtcTarget } from '@/core/btc/classify'
import { evaluateBtc, type ProofFact, type StatsFact, type TargetFact } from '@/core/btc/evaluate'
import { scriptToAddress } from '@/core/btc/script'
import type { FailureReason } from '@/core/types'
import { p2ms, p2wsh } from '@scure/btc-signer'
import { hex, pubkey, TXID_A, TXID_B } from '../../fixtures/btc'

const K = hex(pubkey(7))
const keyT = keyTargets(K)
const t = (type: string, ts: readonly BtcTarget[] = keyT) => {
  const x = ts.find((y) => y.type === type)
  if (!x) throw new Error(type)
  return x
}
const p2wpkhAddress = t('p2wpkh').address ?? ''
const addrT = addressTargets('p2wpkh', p2wpkhAddress)

const ok = (fundedCount: number, spentCount: number, balance: bigint): StatsFact => ({
  ok: true,
  stats: { fundedCount, spentCount, balance },
})
const unused = ok(0, 0, 0n)
const fail = (reason: FailureReason = 'timeout'): StatsFact => ({ ok: false, reason })
const fact = (target: BtcTarget, stats: StatsFact, proof?: ProofFact): TargetFact => (proof ? { target, stats, proof } : { target, stats })
const keyProof = (txid = TXID_A): ProofFact => ({ status: 'found', proof: { txid, reveal: { kind: 'key', pubkey: K } } })

describe('address entry (P2WPKH with siblings)', () => {
  it('never used anywhere → NOT_REVEALED, with the P2PK note', () => {
    const r = evaluateBtc(addrT.map((x) => fact(x, unused)))
    expect(r.verdict).toBe('NOT_REVEALED')
    expect(r.keyRevealed).toBe(false)
    expect(r.notes).toEqual(['P2PK_NOT_SEARCHED'])
    expect(r.proof).toBeNull()
  })

  it('funded but never spent → NOT_REVEALED, funds not at risk', () => {
    const r = evaluateBtc([fact(addrT[0]!, ok(2, 0, 5000n)), ...addrT.slice(1).map((x) => fact(x, unused))])
    expect(r.verdict).toBe('NOT_REVEALED')
    expect(r.balanceAtRisk).toBeNull()
  })

  it('spent, balance left → EXPOSED_FUNDED with proof', () => {
    const r = evaluateBtc([fact(addrT[0]!, ok(2, 1, 4210n), keyProof()), ...addrT.slice(1).map((x) => fact(x, unused))])
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.keyRevealed).toBe(true)
    expect(r.reasons).toEqual(['SPENT'])
    expect(r.balanceAtRisk).toBe(4210n)
    expect(r.proof).toEqual({ txid: TXID_A, targetId: p2wpkhAddress })
    expect(r.notes).toEqual([])
  })

  it('spent to zero → EXPOSED_EMPTY', () => {
    const r = evaluateBtc([fact(addrT[0]!, ok(1, 1, 0n), keyProof()), ...addrT.slice(1).map((x) => fact(x, unused))])
    expect(r.verdict).toBe('EXPOSED_EMPTY')
    expect(r.balanceAtRisk).toBe(0n)
  })

  it('a spend from a sibling exposes the entered address and counts its funds', () => {
    const [input, legacy, nested] = addrT
    const r = evaluateBtc([fact(input!, ok(1, 0, 900n)), fact(legacy!, ok(1, 1, 0n), keyProof(TXID_B)), fact(nested!, unused)])
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.reasons).toEqual(['SIBLING_SPENT'])
    expect(r.balanceAtRisk).toBe(900n)
    expect(r.outputs.every((o) => o.exposed)).toBe(true)
    expect(r.proof).toEqual({ txid: TXID_B, targetId: legacy!.id })
  })

  it('mempool spend counts (spentCount includes mempool)', () => {
    const r = evaluateBtc([fact(addrT[0]!, ok(1, 1, 0n)), ...addrT.slice(1).map((x) => fact(x, unused))])
    expect(r.keyRevealed).toBe(true)
  })

  it('spent but proof search came up empty → same verdict, proof not loaded', () => {
    const r = evaluateBtc([fact(addrT[0]!, ok(3, 2, 10n), { status: 'not-found' }), ...addrT.slice(1).map((x) => fact(x, unused))])
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.proof).toBe('not-loaded')
  })

  it('derived P2PK/P2TR outputs of an extracted key add their funds', () => {
    const extra = targetsFromRevealedKey(K, addrT)
    const r = evaluateBtc([
      fact(addrT[0]!, ok(1, 1, 0n), keyProof()),
      ...addrT.slice(1).map((x) => fact(x, unused)),
      ...extra.map((x) => fact(x, x.type === 'p2tr' ? ok(1, 0, 70n) : unused)),
    ])
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.balanceAtRisk).toBe(70n)
    expect(r.reasons).toEqual(['SPENT', 'TAPROOT_OUTPUT_USED'])
  })
})

describe('failures never become NOT_REVEALED', () => {
  it('every query failed → ERROR', () => {
    const r = evaluateBtc(addrT.map((x) => fact(x, fail('rate-limited'))))
    expect(r.verdict).toBe('ERROR')
    expect(r.keyRevealed).toBeNull()
    expect(r.reasons).toEqual(['ALL_FAILED'])
    expect(r.failures).toEqual(['rate-limited'])
  })

  it('a sibling failed, the rest unused → INCONCLUSIVE', () => {
    const r = evaluateBtc([fact(addrT[0]!, unused), fact(addrT[1]!, fail('offline')), fact(addrT[2]!, unused)])
    expect(r.verdict).toBe('INCONCLUSIVE')
    expect(r.reasons).toEqual(['PARTIAL_FAILURE'])
    expect(r.keyRevealed).toBeNull()
  })

  it('entered address failed, siblings unused → INCONCLUSIVE', () => {
    const r = evaluateBtc([fact(addrT[0]!, fail()), ...addrT.slice(1).map((x) => fact(x, unused))])
    expect(r.verdict).toBe('INCONCLUSIVE')
  })

  it('key public, no known funds, one exposed output failed → INCONCLUSIVE (balance unknown)', () => {
    const r = evaluateBtc([fact(addrT[0]!, ok(1, 1, 0n), keyProof()), fact(addrT[1]!, fail()), fact(addrT[2]!, unused)])
    expect(r.verdict).toBe('INCONCLUSIVE')
    expect(r.keyRevealed).toBe(true)
    expect(r.reasons).toContain('BALANCE_UNKNOWN')
  })

  it('key public with known funds and a failed sibling → EXPOSED_FUNDED (funds are certain)', () => {
    const r = evaluateBtc([fact(addrT[0]!, ok(1, 1, 5n), keyProof()), fact(addrT[1]!, fail()), fact(addrT[2]!, unused)])
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.failures).toEqual(['timeout'])
  })

  it('proof search failed → verdict unchanged, proof not loaded', () => {
    const r = evaluateBtc([fact(addrT[0]!, ok(1, 1, 5n), { status: 'failed', reason: 'http' }), ...addrT.slice(1).map((x) => fact(x, unused))])
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.proof).toBe('not-loaded')
  })
})

describe('P2TR address', () => {
  const tr = addressTargets('p2tr', t('p2tr').address ?? '')

  it('is exposed even before any use', () => {
    const r = evaluateBtc(tr.map((x) => fact(x, unused)))
    expect(r.verdict).toBe('EXPOSED_EMPTY')
    expect(r.reasons).toEqual(['TAPROOT_KEY_IN_ADDRESS'])
    expect(r.proof).toBeNull()
  })

  it('with funds → EXPOSED_FUNDED', () => {
    expect(evaluateBtc(tr.map((x) => fact(x, ok(1, 0, 1n)))).verdict).toBe('EXPOSED_FUNDED')
  })

  it('query failed → ERROR, but the key is known to be public', () => {
    const r = evaluateBtc(tr.map((x) => fact(x, fail())))
    expect(r.verdict).toBe('ERROR')
    expect(r.keyRevealed).toBe(true)
  })
})

describe('public key entry', () => {
  it('nothing used → NOT_REVEALED, no P2PK note (P2PK was checked)', () => {
    const r = evaluateBtc(keyT.map((x) => fact(x, unused)))
    expect(r.verdict).toBe('NOT_REVEALED')
    expect(r.notes).toEqual([])
  })

  it('a P2PK output exists → key exposed for all hash addresses', () => {
    const r = evaluateBtc(
      keyT.map((x) =>
        x.type === 'p2pk'
          ? fact(x, ok(1, 0, 0n), { status: 'found', proof: { txid: TXID_A, reveal: { kind: 'output' } } })
          : x.type === 'p2pkh'
            ? fact(x, ok(3, 0, 1234n))
            : fact(x, unused),
      ),
    )
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.reasons).toEqual(['P2PK_OUTPUT'])
    expect(r.balanceAtRisk).toBe(1234n)
    expect(r.proof).toEqual({ txid: TXID_A, targetId: t('p2pk').id })
  })

  it('only the derived P2TR used → its funds exposed, hash addresses not', () => {
    const r = evaluateBtc(
      keyT.map((x) => (x.type === 'p2tr' ? fact(x, ok(1, 0, 50n)) : x.type === 'p2wpkh' ? fact(x, ok(1, 0, 999n)) : fact(x, unused))),
    )
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.balanceAtRisk).toBe(50n)
    expect(r.outputs.find((o) => o.target.type === 'p2wpkh')?.exposed).toBe(false)
    expect(r.reasons).toEqual(['TAPROOT_OUTPUT_USED'])
  })
})

describe('script addresses (P2SH / P2WSH)', () => {
  const ms = p2wsh(p2ms(2, [pubkey(1), pubkey(2), pubkey(3)]))
  const wsh = addressTargets('p2wsh', scriptToAddress(ms.script))

  it('never spent → NOT_REVEALED (script unknown, keys hidden)', () => {
    const r = evaluateBtc(wsh.map((x) => fact(x, ok(1, 0, 10n))))
    expect(r.verdict).toBe('NOT_REVEALED')
    expect(r.notes).toEqual([])
  })

  it('spent multisig → exposed, M-of-N and the threshold note', () => {
    const proof: ProofFact = { status: 'found', proof: { txid: TXID_A, reveal: { kind: 'multisig', m: 2, n: 3 } } }
    const r = evaluateBtc(wsh.map((x) => fact(x, ok(2, 1, 10n), proof)))
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.multisig).toEqual({ m: 2, n: 3 })
    expect(r.notes).toEqual(['MULTISIG_THRESHOLD'])
    expect(r.reasons).toEqual(['SCRIPT_MULTISIG'])
  })

  it('1-of-N multisig has no threshold note', () => {
    const proof: ProofFact = { status: 'found', proof: { txid: TXID_A, reveal: { kind: 'multisig', m: 1, n: 2 } } }
    expect(evaluateBtc(wsh.map((x) => fact(x, ok(2, 1, 0n), proof))).notes).toEqual([])
  })

  it('spent, script not loaded → INCONCLUSIVE', () => {
    const r = evaluateBtc(wsh.map((x) => fact(x, ok(2, 1, 10n), { status: 'not-found' })))
    expect(r.verdict).toBe('INCONCLUSIVE')
    expect(r.reasons).toEqual(['SCRIPT_NOT_LOADED'])
  })

  it('spent, script we do not interpret → INCONCLUSIVE with its key count', () => {
    const proof: ProofFact = { status: 'found', proof: { txid: TXID_A, reveal: { kind: 'unknown-script', pubkeyCount: 2 } } }
    const r = evaluateBtc(wsh.map((x) => fact(x, ok(2, 1, 10n), proof)))
    expect(r.verdict).toBe('INCONCLUSIVE')
    expect(r.scriptKeyCount).toBe(2)
    expect(r.reasons).toEqual(['SCRIPT_UNKNOWN'])
  })

  it('P2SH-P2WPKH revealed by a spend joins the key domain with its siblings', () => {
    const nested = addressTargets('p2sh', t('p2sh-p2wpkh').address ?? '')
    const extra = targetsFromRevealedKey(K, nested)
    const r = evaluateBtc([
      fact(nested[0]!, ok(1, 1, 0n), keyProof()),
      ...extra.map((x) => fact(x, x.type === 'p2pkh' ? ok(1, 0, 300n) : unused)),
    ])
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.balanceAtRisk).toBe(300n)
    expect(r.reasons).toEqual(['SCRIPT_SINGLE_KEY'])
  })
})

describe('output words', () => {
  it('never uses "safe" or "secure" in any reason or note code', () => {
    const r = evaluateBtc(addrT.map((x) => fact(x, unused)))
    expect(JSON.stringify([r.reasons, r.notes]).toLowerCase()).not.toMatch(/safe|secure/)
  })

  it('rejects an empty fact list', () => {
    expect(() => evaluateBtc([])).toThrow()
  })
})
