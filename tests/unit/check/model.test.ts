import { describe, expect, it } from 'vitest'
import { addressTargets, keyTargets } from '@/core/btc/classify'
import { evaluateBtc, type BtcResult } from '@/core/btc/evaluate'
import { EVM_NETWORKS } from '@/core/evm/chains'
import { evaluateEvm } from '@/core/evm/evaluate'
import type { ParsedEntry } from '@/core/input/parse'
import type { Verdict } from '@/core/types'
import { actionPlan, btcExplanations, evmExplanations } from '@/features/check/copy'
import {
  failedCheck,
  formatNative,
  layersFor,
  outputProgram,
  rowAmount,
  sortByRisk,
  summaryText,
  type CheckResult,
  type EntryView,
} from '@/features/check/model'
import { rowsReducer } from '@/features/check/useCheck'
import { hex, pubkey } from '../../fixtures/btc'

const K = hex(pubkey(5))
const wpkh = keyTargets(K).find((t) => t.type === 'p2wpkh')!
const entry: ParsedEntry = { kind: 'btc-address', type: 'p2wpkh', address: wpkh.address!, line: 1 }
const targets = addressTargets('p2wpkh', wpkh.address!)

function btc(spent: boolean, balance: bigint, pub = true): BtcResult {
  return evaluateBtc(
    targets.map((t, i) =>
      i === 0
        ? {
            target: t,
            stats: { ok: true, stats: { fundedCount: 1, spentCount: spent ? 1 : 0, balance } },
            ...(spent && pub ? { proof: { status: 'found' as const, proof: { txid: 'a'.repeat(64), reveal: { kind: 'key' as const, pubkey: K } } } } : {}),
          }
        : { target: t, stats: { ok: true, stats: { fundedCount: 0, spentCount: 0, balance: 0n } } },
    ),
  )
}

const done = (id: string, verdict: Verdict): EntryView => ({
  id,
  entry: { ...entry, line: Number(id) },
  run: { status: 'done', check: { chain: 'btc', result: { ...btc(false, 0n), verdict } } },
})
const running = (id: string): EntryView => ({ id, entry, run: { status: 'running', networks: {} } })

describe('sortByRisk', () => {
  it('funds under a public key first, then unsettled, then the rest; running last', () => {
    const vs = [done('1', 'NOT_REVEALED'), running('2'), done('3', 'EXPOSED_EMPTY'), done('4', 'ERROR'), done('5', 'EXPOSED_FUNDED'), done('6', 'INCONCLUSIVE')]
    expect(sortByRisk(vs).map((v) => v.id)).toEqual(['5', '6', '4', '3', '1', '2'])
  })
})

describe('summaryText', () => {
  it('counts progress, then action needed and failures', () => {
    expect(summaryText([done('1', 'EXPOSED_FUNDED'), running('2')])).toBe('Checking 2 addresses… 1 of 2 done')
    expect(summaryText([done('1', 'EXPOSED_FUNDED'), done('2', 'NOT_REVEALED'), done('3', 'ERROR')])).toBe(
      '3 addresses checked · 1 needs action · 1 failed',
    )
    expect(summaryText([done('1', 'NOT_REVEALED')])).toBe('1 address checked')
  })
})

describe('amounts', () => {
  it('formats wei without floats, never rounding a dust balance to zero', () => {
    expect(formatNative(12_500_000_000_000_000n)).toBe('0.0125')
    expect(formatNative(1n)).toBe('0.000000000000000001')
    expect(formatNative(1234n * 10n ** 18n)).toBe('1,234.0000')
  })

  it('row amount: BTC sum at risk, EVM per network or a count', () => {
    expect(rowAmount({ chain: 'btc', result: btc(true, 42_100_000n) })).toBe('0.4210 BTC')
    const evm = (balances: bigint[]): CheckResult => ({
      chain: 'evm',
      result: evaluateEvm(EVM_NETWORKS.map((n, i) => ({ network: n, ok: true as const, state: { code: '0x', nonce: 0n, balance: balances[i] ?? 0n } }))),
    })
    expect(rowAmount(evm([]))).toBeNull()
    expect(rowAmount(evm([0n, 10n ** 16n]))).toBe('0.0100 ETH')
    expect(rowAmount(evm([1n, 0n, 0n, 0n, 1n]))).toBe('2 networks')
  })
})

describe('layersFor', () => {
  it('hash address: shows the key once a spend revealed it', () => {
    const layers = layersFor(entry, { chain: 'btc', result: btc(true, 0n) })
    expect(layers.map((l) => [l.label, l.state])).toEqual([
      ['Address', 'shown'],
      ['Key hash', 'shown'],
      ['Public key', 'revealed'],
    ])
    expect(layers[1]?.value).toBe(outputProgram(wpkh.script))
    expect(layers[2]?.value).toBe(K)
  })

  it('hidden when not revealed, unknown while running', () => {
    expect(layersFor(entry, { chain: 'btc', result: btc(false, 5n) })[2]?.state).toBe('hidden')
    expect(layersFor(entry, null)[2]?.state).toBe('unknown')
  })

  it('revealed without a loaded proof says so instead of a value', () => {
    const l = layersFor(entry, { chain: 'btc', result: btc(true, 0n, false) })[2]
    expect(l?.value).toBeUndefined()
    expect(l?.note).toBe('public, transaction not loaded')
  })

  it('EVM: address → public key', () => {
    const e: ParsedEntry = { kind: 'evm-address', address: '0x' + '11'.repeat(20), line: 1 }
    const r = evaluateEvm(EVM_NETWORKS.map((n) => ({ network: n, ok: true as const, state: { code: '0x', nonce: 1n, balance: 0n } })))
    expect(layersFor(e, { chain: 'evm', result: r }).map((l) => l.state)).toEqual(['shown', 'revealed'])
  })
})

describe('outputProgram', () => {
  it('extracts hash or key from standard scripts', () => {
    expect(outputProgram('0014' + 'ab'.repeat(20))).toBe('ab'.repeat(20))
    expect(outputProgram('76a914' + 'cd'.repeat(20) + '88ac')).toBe('cd'.repeat(20))
    expect(outputProgram('a914' + 'ef'.repeat(20) + '87')).toBe('ef'.repeat(20))
    expect(outputProgram('5120' + '01'.repeat(32))).toBe('01'.repeat(32))
  })
})

describe('copy', () => {
  it('has an explanation for every verdict and no "safe"/"secure" outside the quoted warning', () => {
    for (const r of [btc(true, 1n), btc(true, 0n), btc(false, 0n), failedCheck(entry).result as BtcResult]) {
      const text = btcExplanations(entry, r)
      expect(text.length).toBeGreaterThan(0)
      expect(text.join(' ').toLowerCase()).not.toMatch(/\bsafe\b|\bsecure\b/)
    }
    const evmNot = evaluateEvm(EVM_NETWORKS.map((n) => ({ network: n, ok: true as const, state: { code: '0x', nonce: 0n, balance: 0n } })))
    expect(evmExplanations(evmNot)).toContain('Off-chain signatures (permits, orders, logins) can also reveal a key. We can’t see those.')
    expect(evmExplanations(evmNot)).toContain('This may also be a smart-contract wallet that hasn’t been deployed yet.')
  })

  it('action plan opens for funds under a public key only', () => {
    expect(actionPlan('btc', btc(true, 1n))?.open).toBe(true)
    expect(actionPlan('btc', btc(true, 0n))?.open).toBe(false)
    expect(actionPlan('btc', failedCheck(entry).result)).toBeNull()
  })
})

describe('rowsReducer', () => {
  const e2: ParsedEntry = { ...entry, address: 'x', line: 2 }
  it('keeps input order while running, sorts by risk when the last result lands', () => {
    let s = rowsReducer({ views: [], order: [] }, { type: 'start', entries: [entry, e2] })
    const [a, b] = s.order
    s = rowsReducer(s, { type: 'done', id: a!, check: { chain: 'btc', result: btc(false, 0n) } })
    expect(s.order).toEqual([a, b])
    s = rowsReducer(s, { type: 'done', id: b!, check: { chain: 'btc', result: btc(true, 9n) } })
    expect(s.order).toEqual([b, a])
  })

  it('records per-network progress only while running', () => {
    let s = rowsReducer({ views: [], order: [] }, { type: 'start', entries: [entry] })
    s = rowsReducer(s, { type: 'network', id: s.order[0]!, net: 'base', status: 'failed' })
    expect(s.views[0]?.run).toEqual({ status: 'running', networks: { base: 'failed' } })
  })
})
