// Facts about one EVM address on every network → verdict (rules on /method).
// Pure: no network, React or DOM. A failed network never becomes NOT_REVEALED.

import type { FailureReason, Verdict } from '../types'
import type { EvmNetwork } from './chains'

export interface AccountState {
  /** eth_getCode at latest, lower-case hex with 0x. */
  readonly code: string
  /** eth_getTransactionCount at pending: a transaction in the mempool already shows the key. */
  readonly nonce: bigint
  /** Native coin in wei. */
  readonly balance: bigint
}

export type NetworkFact =
  | { readonly network: EvmNetwork; readonly ok: true; readonly state: AccountState }
  | { readonly network: EvmNetwork; readonly ok: false; readonly reason: FailureReason }

/** EIP-7702 delegation designator: 0xef0100 || 20-byte address. */
const DELEGATION_RE = /^0xef0100[0-9a-f]{40}$/

export type AccountKind = 'eoa' | 'delegated' | 'contract'

export function accountKind(code: string): AccountKind {
  if (code === '0x') return 'eoa'
  return DELEGATION_RE.test(code) ? 'delegated' : 'contract'
}

export type EvmReason =
  /** Code is an EIP-7702 delegation: the account's key signed it. */
  | 'DELEGATED_7702'
  /** No code and nonce > 0: the key signed a transaction. */
  | 'SENT_TRANSACTIONS'
  /** Regular contract code on at least one network. */
  | 'CONTRACT'
  | 'BALANCE_UNKNOWN'
  | 'PARTIAL_FAILURE'
  | 'ALL_FAILED'

export type EvmNote =
  /** Native coins only: “Tokens not counted”. Always present. */
  | 'TOKENS_NOT_COUNTED'
  /** NOT_REVEALED: permits, orders and logins are signed off-chain and can reveal a key. */
  | 'OFF_CHAIN_SIGNATURES'
  /** NOT_REVEALED: an empty account may be a smart-contract wallet not deployed yet (owner decision). */
  | 'UNDEPLOYED_SMART_WALLET'

export interface NetworkOutcome {
  readonly network: EvmNetwork
  readonly kind: AccountKind | null
  readonly nonce: bigint | null
  readonly balance: bigint | null
  /** This network's coins are under the exposed key. */
  readonly exposed: boolean
  readonly failure: FailureReason | null
}

export interface EvmResult {
  readonly verdict: Verdict
  readonly keyRevealed: boolean | null
  readonly reasons: readonly EvmReason[]
  readonly notes: readonly EvmNote[]
  readonly networks: readonly NetworkOutcome[]
  /** Networks whose evidence shows the key (nonce > 0 or delegation), in network order. */
  readonly evidence: readonly EvmNetwork['id'][]
  readonly failures: readonly FailureReason[]
}

export function evaluateEvm(facts: readonly NetworkFact[]): EvmResult {
  if (facts.length === 0) throw new Error('evaluateEvm: no networks')

  const kinds = facts.map((f) => (f.ok ? accountKind(f.state.code) : null))
  const evidenceIdx = facts.flatMap((f, i) => {
    if (!f.ok) return []
    const k = kinds[i]
    return k === 'delegated' || (k === 'eoa' && f.state.nonce > 0n) ? [i] : []
  })
  const keyRevealed = evidenceIdx.length > 0
  const failures = [...new Set(facts.flatMap((f) => (f.ok ? [] : [f.reason])))]
  const anyContract = kinds.includes('contract')

  // One signature reveals the key on every network: same key, same address.
  const networks: NetworkOutcome[] = facts.map((f, i) => ({
    network: f.network,
    kind: kinds[i] ?? null,
    nonce: f.ok ? f.state.nonce : null,
    balance: f.ok ? f.state.balance : null,
    exposed: keyRevealed && kinds[i] !== 'contract',
    failure: f.ok ? null : f.reason,
  }))

  const reasons: EvmReason[] = []
  if (kinds.includes('delegated')) reasons.push('DELEGATED_7702')
  if (facts.some((f, i) => f.ok && kinds[i] === 'eoa' && f.state.nonce > 0n)) reasons.push('SENT_TRANSACTIONS')
  if (anyContract) reasons.push('CONTRACT')

  const base = {
    networks,
    evidence: evidenceIdx.map((i) => facts[i]!.network.id),
    failures,
  }
  const notes: EvmNote[] = ['TOKENS_NOT_COUNTED']

  if (failures.length > 0 && facts.every((f) => !f.ok)) {
    return { ...base, verdict: 'ERROR', keyRevealed: null, reasons: ['ALL_FAILED'], notes }
  }
  if (keyRevealed) {
    if (networks.some((n) => n.exposed && (n.balance ?? 0n) > 0n)) {
      return { ...base, verdict: 'EXPOSED_FUNDED', keyRevealed: true, reasons, notes }
    }
    if (failures.length > 0) {
      return { ...base, verdict: 'INCONCLUSIVE', keyRevealed: true, reasons: [...reasons, 'BALANCE_UNKNOWN'], notes }
    }
    return { ...base, verdict: 'EXPOSED_EMPTY', keyRevealed: true, reasons, notes }
  }
  if (anyContract) {
    return { ...base, verdict: 'INCONCLUSIVE', keyRevealed: null, reasons, notes }
  }
  if (failures.length > 0) {
    return { ...base, verdict: 'INCONCLUSIVE', keyRevealed: null, reasons: ['PARTIAL_FAILURE'], notes }
  }
  return {
    ...base,
    verdict: 'NOT_REVEALED',
    keyRevealed: false,
    reasons,
    notes: [...notes, 'OFF_CHAIN_SIGNATURES', 'UNDEPLOYED_SMART_WALLET'],
  }
}
