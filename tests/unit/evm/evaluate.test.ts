import { describe, expect, it } from 'vitest'
import { EVM_NETWORKS, type EvmNetwork } from '@/core/evm/chains'
import { accountKind, evaluateEvm, type AccountState, type NetworkFact } from '@/core/evm/evaluate'
import type { FailureReason } from '@/core/types'

// A delegation designator built in code: 0xef0100 || 20-byte address (EIP-7702).
const DELEGATED = '0xef0100' + '11'.repeat(20)
const CONTRACT = '0x6080604052'

const state = (nonce = 0n, balance = 0n, code = '0x'): AccountState => ({ code, nonce, balance })
const ok = (network: EvmNetwork, s: AccountState): NetworkFact => ({ network, ok: true, state: s })
const fail = (network: EvmNetwork, reason: FailureReason = 'timeout'): NetworkFact => ({ network, ok: false, reason })

/** Same state on every network, with overrides by network id. */
function facts(def: AccountState | FailureReason, over: Partial<Record<EvmNetwork['id'], AccountState | FailureReason>> = {}) {
  return EVM_NETWORKS.map((n) => {
    const v = over[n.id] ?? def
    return typeof v === 'string' ? fail(n, v) : ok(n, v)
  })
}

describe('accountKind', () => {
  it('tells EOA, EIP-7702 delegation and contract apart', () => {
    expect(accountKind('0x')).toBe('eoa')
    expect(accountKind(DELEGATED)).toBe('delegated')
    expect(accountKind(CONTRACT)).toBe('contract')
    // Prefix alone, wrong length: not a valid designator, treat as contract code.
    expect(accountKind('0xef0100')).toBe('contract')
  })
})

describe('evaluateEvm', () => {
  it('nonce 0 everywhere → NOT_REVEALED with the off-chain and smart-wallet caveats', () => {
    const r = evaluateEvm(facts(state()))
    expect(r.verdict).toBe('NOT_REVEALED')
    expect(r.keyRevealed).toBe(false)
    expect(r.notes).toEqual(['TOKENS_NOT_COUNTED', 'OFF_CHAIN_SIGNATURES', 'UNDEPLOYED_SMART_WALLET'])
  })

  it('a balance but no transactions → NOT_REVEALED', () => {
    expect(evaluateEvm(facts(state(0n, 10n))).verdict).toBe('NOT_REVEALED')
  })

  it('nonce > 0 on one network → exposed on all, funds on another count', () => {
    const r = evaluateEvm(facts(state(), { base: state(3n), polygon: state(0n, 5n) }))
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.reasons).toEqual(['SENT_TRANSACTIONS'])
    expect(r.evidence).toEqual(['base'])
    expect(r.networks.every((n) => n.exposed)).toBe(true)
  })

  it('nonce > 0, no native balance anywhere → EXPOSED_EMPTY', () => {
    const r = evaluateEvm(facts(state(), { ethereum: state(1n) }))
    expect(r.verdict).toBe('EXPOSED_EMPTY')
    expect(r.notes).toEqual(['TOKENS_NOT_COUNTED'])
  })

  it('EIP-7702 delegation → exposed even at nonce 0', () => {
    const r = evaluateEvm(facts(state(), { optimism: state(0n, 1n, DELEGATED) }))
    expect(r.verdict).toBe('EXPOSED_FUNDED')
    expect(r.reasons).toEqual(['DELEGATED_7702'])
  })

  it('contract code → INCONCLUSIVE; a contract nonce is not key evidence', () => {
    const r = evaluateEvm(facts(state(), { ethereum: state(5n, 100n, CONTRACT) }))
    expect(r.verdict).toBe('INCONCLUSIVE')
    expect(r.reasons).toEqual(['CONTRACT'])
    expect(r.keyRevealed).toBeNull()
  })

  it('EOA evidence on one network wins over contract code on another; contract funds not counted', () => {
    const r = evaluateEvm(facts(state(), { ethereum: state(1n), bnb: state(1n, 99n, CONTRACT) }))
    expect(r.verdict).toBe('EXPOSED_EMPTY')
    expect(r.reasons).toEqual(['SENT_TRANSACTIONS', 'CONTRACT'])
    expect(r.networks.find((n) => n.network.id === 'bnb')?.exposed).toBe(false)
  })

  describe('failures never become NOT_REVEALED', () => {
    it('one network failed, the rest at nonce 0 → INCONCLUSIVE', () => {
      const r = evaluateEvm(facts(state(), { arbitrum: 'rate-limited' }))
      expect(r.verdict).toBe('INCONCLUSIVE')
      expect(r.reasons).toEqual(['PARTIAL_FAILURE'])
      expect(r.failures).toEqual(['rate-limited'])
    })

    it('every network failed → ERROR', () => {
      const r = evaluateEvm(facts('offline'))
      expect(r.verdict).toBe('ERROR')
      expect(r.reasons).toEqual(['ALL_FAILED'])
    })

    it('exposed, no known funds, a network failed → INCONCLUSIVE (balance unknown)', () => {
      const r = evaluateEvm(facts(state(), { ethereum: state(2n), polygon: 'timeout' }))
      expect(r.verdict).toBe('INCONCLUSIVE')
      expect(r.keyRevealed).toBe(true)
      expect(r.reasons).toContain('BALANCE_UNKNOWN')
    })

    it('exposed with known funds, a network failed → EXPOSED_FUNDED', () => {
      expect(evaluateEvm(facts(state(), { ethereum: state(2n, 1n), polygon: 'timeout' })).verdict).toBe('EXPOSED_FUNDED')
    })
  })

  it('never says safe or secure', () => {
    const all = [facts(state()), facts(state(1n)), facts('http')].map((f) => evaluateEvm(f))
    expect(JSON.stringify(all.map((r) => [r.reasons, r.notes])).toLowerCase()).not.toMatch(/safe|secure/)
  })
})
