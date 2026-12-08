// Runs the BTC check for one parsed entry: query every output, find the transaction that
// reveals the key, add outputs derived from that key, then hand the facts to evaluateBtc.

import { addressTargets, keyTargets, targetsFromRevealedKey, type BtcTarget } from '@/core/btc/classify'
import { evaluateBtc, type BtcResult, type ProofFact, type StatsFact, type TargetFact } from '@/core/btc/evaluate'
import { findReveal } from '@/core/btc/spend'
import type { ParsedEntry } from '@/core/input/parse'
import type { Esplora } from './esplora'
import { isAbort, RequestError } from './limiter'

/** Pages of history searched for the revealing transaction (25 confirmed each). */
export const MAX_PROOF_PAGES = 8

export type BtcEntry = Extract<ParsedEntry, { kind: 'btc-address' | 'btc-pubkey' }>

export interface CheckBtcOptions {
  readonly esplora: Esplora
  readonly signal?: AbortSignal
  readonly maxProofPages?: number
}

function rethrowAbort(e: unknown): RequestError {
  if (isAbort(e) || !(e instanceof RequestError)) throw e
  return e
}

async function queryStats(esplora: Esplora, t: BtcTarget, signal?: AbortSignal): Promise<StatsFact> {
  try {
    return { ok: true, stats: await esplora.stats(t.path, signal) }
  } catch (e) {
    return { ok: false, reason: rethrowAbort(e).reason }
  }
}

export async function searchProof(esplora: Esplora, t: BtcTarget, maxPages: number, signal?: AbortSignal): Promise<ProofFact> {
  let after: string | null = null
  try {
    for (let page = 0; page < maxPages; page++) {
      const { txs, next } = await esplora.txs(t.path, after, signal)
      for (const tx of txs) {
        const proof = findReveal(t, tx)
        if (proof) return { status: 'found', proof }
      }
      if (next === null) break
      after = next
    }
    return { status: 'not-found' }
  } catch (e) {
    return { status: 'failed', reason: rethrowAbort(e).reason }
  }
}

const HASH_TYPES = new Set(['p2pkh', 'p2wpkh', 'p2sh-p2wpkh'])

/** The one output whose history explains the exposure, in order of how direct the evidence is. */
function proofTarget(facts: readonly TargetFact[]): BtcTarget | null {
  const used = (f: TargetFact, field: 'spentCount' | 'fundedCount') => f.stats.ok && f.stats.stats[field] > 0
  const byRole = [...facts].sort((a, b) => Number(b.target.role === 'input') - Number(a.target.role === 'input'))
  const spentKey = byRole.find((f) => HASH_TYPES.has(f.target.type) && used(f, 'spentCount'))
  const spentScript = byRole.find((f) => f.target.domain === 'script' && used(f, 'spentCount'))
  const usedP2pk = byRole.find((f) => f.target.type === 'p2pk' && used(f, 'fundedCount'))
  const usedTaproot = byRole.find((f) => f.target.type === 'p2tr' && f.target.role !== 'input' && used(f, 'fundedCount'))
  return (spentKey ?? spentScript ?? usedP2pk ?? usedTaproot)?.target ?? null
}

export async function checkBtcEntry(entry: BtcEntry, opts: CheckBtcOptions): Promise<BtcResult> {
  const { esplora, signal } = opts
  const maxPages = opts.maxProofPages ?? MAX_PROOF_PAGES

  const first = entry.kind === 'btc-pubkey' ? keyTargets(entry.hex) : addressTargets(entry.type, entry.address)
  let facts: TargetFact[] = await Promise.all(first.map(async (t) => ({ target: t, stats: await queryStats(esplora, t, signal) })))

  const pt = proofTarget(facts)
  if (pt) {
    const proof = await searchProof(esplora, pt, maxPages, signal)
    facts = facts.map((f) => (f.target.id === pt.id ? { ...f, proof } : f))

    // A spend showed the key: check the outputs built from it that we have not queried yet.
    if (proof.status === 'found' && proof.proof.reveal.kind === 'key') {
      const extra = targetsFromRevealedKey(proof.proof.reveal.pubkey, facts.map((f) => f.target))
      const more = await Promise.all(extra.map(async (t) => ({ target: t, stats: await queryStats(esplora, t, signal) })))
      facts = [...facts, ...more]
    }
  }

  return evaluateBtc(facts)
}
