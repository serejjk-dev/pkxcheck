// Facts about one BTC entry's outputs → verdict and evidence (rules on /method).
// Pure: no network, React or DOM. A failed query never becomes NOT_REVEALED.

import type { FailureReason, Verdict } from '../types'
import type { BtcTarget } from './classify'
import type { Proof } from './spend'

export interface AddressStats {
  /** Outputs ever paid to this script, confirmed + mempool. */
  readonly fundedCount: number
  /** Outputs spent from this script, confirmed + mempool. A mempool spend already shows the key. */
  readonly spentCount: number
  /** Satoshis: funded sum − spent sum, confirmed + mempool. */
  readonly balance: bigint
}

export type StatsFact = { readonly ok: true; readonly stats: AddressStats } | { readonly ok: false; readonly reason: FailureReason }

/** Result of searching the history for the transaction that reveals the key. */
export type ProofFact =
  | { readonly status: 'found'; readonly proof: Proof }
  /** Searched up to the page limit without a match. */
  | { readonly status: 'not-found' }
  | { readonly status: 'failed'; readonly reason: FailureReason }

export interface TargetFact {
  readonly target: BtcTarget
  readonly stats: StatsFact
  /** Present only for outputs whose history was searched. */
  readonly proof?: ProofFact
}

export type BtcReason =
  /** The entered bc1p address is the Taproot output key. */
  | 'TAPROOT_KEY_IN_ADDRESS'
  /** A P2PK output carries the key in its script. */
  | 'P2PK_OUTPUT'
  /** The entered address has spent. */
  | 'SPENT'
  /** An address with the same key hash has spent. */
  | 'SIBLING_SPENT'
  /** The BIP-86 Taproot output of this key has been used. */
  | 'TAPROOT_OUTPUT_USED'
  /** A spend revealed a script with one key. */
  | 'SCRIPT_SINGLE_KEY'
  /** A spend revealed a multisig script: all its keys are public. */
  | 'SCRIPT_MULTISIG'
  /** A spend revealed a script we do not interpret. */
  | 'SCRIPT_UNKNOWN'
  /** The address has spent, but the transaction with its script was not loaded. */
  | 'SCRIPT_NOT_LOADED'
  /** Key is public, but a failed query may hide funds. */
  | 'BALANCE_UNKNOWN'
  /** Some queries failed; the rest show nothing. */
  | 'PARTIAL_FAILURE'
  | 'ALL_FAILED'

export type BtcNote =
  /** Bare P2PK outputs cannot be found from an address; pasting the public key includes them. */
  | 'P2PK_NOT_SEARCHED'
  /** More than one signature is needed: one exposed key alone cannot spend. */
  | 'MULTISIG_THRESHOLD'

export interface OutputOutcome {
  readonly target: BtcTarget
  readonly exposed: boolean
  /** null when the query failed. */
  readonly balance: bigint | null
  /** Has any on-chain or mempool history. null when the query failed. */
  readonly used: boolean | null
  readonly failure: FailureReason | null
}

export interface BtcResult {
  readonly verdict: Verdict
  /** true: a key controlling these outputs is public. false: not in the checked data. null: unknown. */
  readonly keyRevealed: boolean | null
  readonly reasons: readonly BtcReason[]
  readonly notes: readonly BtcNote[]
  /** Sum of known balances of exposed outputs, in satoshis. null when nothing is exposed. */
  readonly balanceAtRisk: bigint | null
  readonly outputs: readonly OutputOutcome[]
  /** Transaction that shows the key, 'not-loaded' when the key is public but the search came up empty. */
  readonly proof: { readonly txid: string; readonly targetId: string } | 'not-loaded' | null
  readonly multisig: { readonly m: number; readonly n: number } | null
  /** Public keys in an uninterpreted revealed script. */
  readonly scriptKeyCount: number | null
  /** The key a loaded spend showed (hex), for display. */
  readonly revealedPubkey: string | null
  readonly failures: readonly FailureReason[]
}

const HASH_TYPES = new Set(['p2pkh', 'p2wpkh', 'p2sh-p2wpkh'])

const statsOf = (f: TargetFact): AddressStats | null => (f.stats.ok ? f.stats.stats : null)

export function evaluateBtc(facts: readonly TargetFact[]): BtcResult {
  if (facts.length === 0) throw new Error('evaluateBtc: no outputs')
  const failures = [...new Set(facts.flatMap((f) => (f.stats.ok ? [] : [f.stats.reason])))]
  const inputTaproot = facts.some((f) => f.target.role === 'input' && f.target.type === 'p2tr')

  // Key domain: P2PKH, P2WPKH, P2SH-P2WPKH, P2PK of one key. One reveal exposes all of them.
  const keyFacts = facts.filter((f) => f.target.domain === 'key')
  const spentKey = keyFacts.filter((f) => HASH_TYPES.has(f.target.type) && (statsOf(f)?.spentCount ?? 0) > 0)
  const usedP2pk = keyFacts.filter((f) => f.target.type === 'p2pk' && (statsOf(f)?.fundedCount ?? 0) > 0)

  // Script domain: a P2SH or P2WSH input whose script shows up only in a spend.
  const scriptFact = facts.find((f) => f.target.domain === 'script')
  const scriptSpent = scriptFact !== undefined && (statsOf(scriptFact)?.spentCount ?? 0) > 0
  const scriptReveal = scriptSpent && scriptFact.proof?.status === 'found' ? scriptFact.proof.proof.reveal : null

  const keyRevealed = spentKey.length > 0 || usedP2pk.length > 0 || scriptReveal?.kind === 'key'

  const isExposed = (f: TargetFact): boolean => {
    switch (f.target.domain) {
      case 'key':
        return keyRevealed
      case 'taproot':
        // Input bc1p: the address is the key. Derived P2TR: its output key is on-chain once used,
        // and anyone with the internal private key can compute the tweaked one.
        return f.target.role === 'input' || keyRevealed || (statsOf(f)?.fundedCount ?? 0) > 0
      case 'script':
        return scriptReveal?.kind === 'key' || scriptReveal?.kind === 'multisig'
    }
  }

  const outputs: OutputOutcome[] = facts.map((f) => {
    const s = statsOf(f)
    return {
      target: f.target,
      exposed: isExposed(f),
      balance: s ? s.balance : null,
      used: s ? s.fundedCount > 0 : null,
      failure: f.stats.ok ? null : f.stats.reason,
    }
  })

  const reasons: BtcReason[] = []
  if (inputTaproot) reasons.push('TAPROOT_KEY_IN_ADDRESS')
  if (usedP2pk.length > 0) reasons.push('P2PK_OUTPUT')
  if (spentKey.some((f) => f.target.role === 'input')) reasons.push('SPENT')
  if (spentKey.some((f) => f.target.role !== 'input')) reasons.push('SIBLING_SPENT')
  if (facts.some((f) => f.target.domain === 'taproot' && f.target.role !== 'input' && (statsOf(f)?.fundedCount ?? 0) > 0)) {
    reasons.push('TAPROOT_OUTPUT_USED')
  }
  if (scriptReveal?.kind === 'key') reasons.push('SCRIPT_SINGLE_KEY')
  if (scriptReveal?.kind === 'multisig') reasons.push('SCRIPT_MULTISIG')
  if (scriptReveal?.kind === 'unknown-script') reasons.push('SCRIPT_UNKNOWN')
  if (scriptSpent && !scriptReveal) reasons.push('SCRIPT_NOT_LOADED')

  const notes: BtcNote[] = []
  const multisig = scriptReveal?.kind === 'multisig' ? { m: scriptReveal.m, n: scriptReveal.n } : null
  if (multisig && multisig.m > 1) notes.push('MULTISIG_THRESHOLD')
  const hasKeyHash = keyFacts.some((f) => HASH_TYPES.has(f.target.type))
  if (hasKeyHash && !keyFacts.some((f) => f.target.type === 'p2pk') && !keyRevealed) notes.push('P2PK_NOT_SEARCHED')

  const keyProof = facts.flatMap((f) => (f.proof?.status === 'found' && f.proof.proof.reveal.kind === 'key' ? [f.proof.proof.reveal.pubkey] : []))
  const base = {
    notes,
    outputs,
    multisig,
    revealedPubkey: keyProof[0] ?? null,
    scriptKeyCount: scriptReveal?.kind === 'unknown-script' ? scriptReveal.pubkeyCount : null,
    failures,
  }

  if (facts.every((f) => !f.stats.ok)) {
    return { ...base, verdict: 'ERROR', keyRevealed: inputTaproot ? true : null, reasons: [...reasons, 'ALL_FAILED'], balanceAtRisk: null, proof: null }
  }

  const exposed = outputs.filter((o) => o.exposed)
  const proof = pickProof(facts, exposed.length > 0, inputTaproot)

  if (exposed.length > 0) {
    const atRisk = exposed.reduce((sum, o) => sum + (o.balance ?? 0n), 0n)
    if (atRisk > 0n) return { ...base, verdict: 'EXPOSED_FUNDED', keyRevealed: true, reasons, balanceAtRisk: atRisk, proof }
    if (failures.length > 0) {
      return { ...base, verdict: 'INCONCLUSIVE', keyRevealed: true, reasons: [...reasons, 'BALANCE_UNKNOWN'], balanceAtRisk: atRisk, proof }
    }
    return { ...base, verdict: 'EXPOSED_EMPTY', keyRevealed: true, reasons, balanceAtRisk: 0n, proof }
  }
  if (reasons.includes('SCRIPT_UNKNOWN') || reasons.includes('SCRIPT_NOT_LOADED')) {
    return { ...base, verdict: 'INCONCLUSIVE', keyRevealed: null, reasons, balanceAtRisk: null, proof: null }
  }
  if (failures.length > 0) {
    return { ...base, verdict: 'INCONCLUSIVE', keyRevealed: null, reasons: [...reasons, 'PARTIAL_FAILURE'], balanceAtRisk: null, proof: null }
  }
  return { ...base, verdict: 'NOT_REVEALED', keyRevealed: false, reasons, balanceAtRisk: null, proof: null }
}

/** The transaction that shows the key: the entered output's first, then any other. */
function pickProof(facts: readonly TargetFact[], exposed: boolean, inputTaproot: boolean): BtcResult['proof'] {
  if (!exposed) return null
  const found = facts
    .filter((f) => f.proof?.status === 'found')
    .sort((a, b) => Number(b.target.role === 'input') - Number(a.target.role === 'input'))
  const first = found[0]
  if (first?.proof?.status === 'found') return { txid: first.proof.proof.txid, targetId: first.target.id }
  // A bc1p address needs no transaction: the address itself is the key.
  return inputTaproot ? null : 'not-loaded'
}
