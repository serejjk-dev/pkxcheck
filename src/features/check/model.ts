// View model for the check screen: no React, no network. Turns parsed entries and check
// results into what the rows and details show (order, summary, amounts, key layers).

import type { BtcResult, OutputOutcome } from '@/core/btc/evaluate'
import { EVM_NETWORKS, NATIVE_DECIMALS, type EvmNetworkId } from '@/core/evm/chains'
import type { EvmResult } from '@/core/evm/evaluate'
import type { ParsedEntry } from '@/core/input/parse'
import type { FailureReason, Verdict } from '@/core/types'
import type { Layer } from '@/ui/KeyLayers'
import { formatBtc } from '@/ui/format'

export type CheckResult = { readonly chain: 'btc'; readonly result: BtcResult } | { readonly chain: 'evm'; readonly result: EvmResult }

export type NetworkProgress = Readonly<Partial<Record<EvmNetworkId, 'done' | 'failed'>>>

export type EntryRun =
  | { readonly status: 'running'; readonly networks: NetworkProgress }
  | { readonly status: 'done'; readonly check: CheckResult }

export interface EntryView {
  /** Stable id for React keys and selection. Lives only in memory. */
  readonly id: string
  readonly entry: ParsedEntry
  readonly run: EntryRun
}

export function entryId(entry: ParsedEntry): string {
  return entry.kind === 'btc-pubkey' ? `k:${entry.hex}` : `a:${entry.address}`
}

/** What the user typed, for display and copy. */
export function entryValue(entry: ParsedEntry): string {
  return entry.kind === 'btc-pubkey' ? entry.hex : entry.address
}

export function verdictOf(v: EntryView): Verdict | null {
  return v.run.status === 'done' ? v.run.check.result.verdict : null
}

/** Riskiest first: funds under a public key, then the ones we couldn't settle, then the rest. */
const RISK: Readonly<Record<Verdict, number>> = {
  EXPOSED_FUNDED: 0,
  INCONCLUSIVE: 1,
  ERROR: 2,
  EXPOSED_EMPTY: 3,
  NOT_REVEALED: 4,
}

/** Stable sort by risk; unfinished rows keep input order at the end. */
export function sortByRisk(views: readonly EntryView[]): EntryView[] {
  const rank = (v: EntryView) => {
    const verdict = verdictOf(v)
    return verdict === null ? 5 : RISK[verdict]
  }
  return views
    .map((v, i) => ({ v, i }))
    .sort((a, b) => rank(a.v) - rank(b.v) || a.i - b.i)
    .map(({ v }) => v)
}

/** Result for a check that threw unexpectedly: shown as Check failed with Retry. */
export function failedCheck(entry: ParsedEntry): CheckResult {
  const failures: FailureReason[] = ['invalid-response']
  if (entry.kind === 'evm-address') {
    return {
      chain: 'evm',
      result: { verdict: 'ERROR', keyRevealed: null, reasons: ['ALL_FAILED'], notes: ['TOKENS_NOT_COUNTED'], networks: [], evidence: [], failures },
    }
  }
  return {
    chain: 'btc',
    result: {
      verdict: 'ERROR',
      keyRevealed: null,
      reasons: ['ALL_FAILED'],
      notes: [],
      balanceAtRisk: null,
      outputs: [],
      proof: null,
      multisig: null,
      scriptKeyCount: null,
      revealedPubkey: null,
      failures,
    },
  }
}

export function failuresOf(c: CheckResult): readonly FailureReason[] {
  return c.result.failures
}

/** A check worth retrying: no data, or some lookups failed. */
export function canRetry(v: EntryView): boolean {
  return v.run.status === 'done' && failuresOf(v.run.check).length > 0
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function summaryText(views: readonly EntryView[]): string {
  const total = views.length
  const done = views.filter((v) => v.run.status === 'done').length
  if (done < total) return `Checking ${plural(total, 'address', 'addresses')}… ${done} of ${total} done`
  const action = views.filter((v) => verdictOf(v) === 'EXPOSED_FUNDED').length
  const failed = views.filter((v) => verdictOf(v) === 'ERROR').length
  const parts = [`${plural(total, 'address', 'addresses')} checked`]
  if (action > 0) parts.push(`${action} ${action === 1 ? 'needs' : 'need'} action`)
  if (failed > 0) parts.push(`${failed} failed`)
  return parts.join(' · ')
}

const WEI_GROUP = new Intl.NumberFormat('en-US')

/** Native EVM amount: at least 4 decimals, trailing zeros past that trimmed, never rounded to 0. */
export function formatNative(wei: bigint, decimals = NATIVE_DECIMALS): string {
  if (wei < 0n) throw new Error('negative amount')
  const unit = 10n ** BigInt(decimals)
  const fraction = (wei % unit).toString().padStart(decimals, '0').replace(/0+$/, '')
  return `${WEI_GROUP.format(wei / unit)}.${fraction.padEnd(4, '0')}`
}

/** Satoshis under this entry's key(s): exposed outputs when the key is public, else all known. */
export function btcAmount(r: BtcResult): bigint | null {
  if (r.balanceAtRisk !== null) return r.balanceAtRisk
  const known = r.outputs.filter((o) => o.balance !== null)
  return known.length === 0 ? null : known.reduce((s, o) => s + (o.balance ?? 0n), 0n)
}

export interface NetworkBalance {
  readonly id: EvmNetworkId
  readonly name: string
  readonly symbol: string
  readonly wei: bigint
}

export function evmBalances(r: EvmResult): NetworkBalance[] {
  return r.networks.flatMap((n) =>
    n.balance !== null && n.balance > 0n ? [{ id: n.network.id, name: n.network.name, symbol: n.network.symbol, wei: n.balance }] : [],
  )
}

/** Short amount for a row. EVM coins differ per network, so several balances read as a count. */
export function rowAmount(c: CheckResult): string | null {
  if (c.chain === 'btc') {
    const sats = btcAmount(c.result)
    return sats === null ? null : `${formatBtc(sats)} BTC`
  }
  const bal = evmBalances(c.result)
  if (bal.length === 0) return null
  if (bal.length === 1) return `${formatNative(bal[0]!.wei)} ${bal[0]!.symbol}`
  return `${bal.length} networks`
}

export function chainLabel(entry: ParsedEntry): string {
  return entry.kind === 'evm-address' ? `${EVM_NETWORKS.length} networks` : 'BTC'
}

const BTC_TYPE_LABEL: Readonly<Record<string, string>> = {
  p2pkh: 'Legacy (P2PKH)',
  p2sh: 'Script address (P2SH)',
  p2wpkh: 'Native SegWit (P2WPKH)',
  p2wsh: 'SegWit script (P2WSH)',
  p2tr: 'Taproot (P2TR)',
  p2pk: 'Pay to public key (P2PK)',
  'p2sh-p2wpkh': 'Nested SegWit (P2SH-P2WPKH)',
}

export function outputTypeLabel(type: string): string {
  return BTC_TYPE_LABEL[type] ?? type
}

export function kindLabel(entry: ParsedEntry): string {
  switch (entry.kind) {
    case 'btc-address':
      return outputTypeLabel(entry.type)
    case 'btc-pubkey':
      return entry.compressed ? 'Bitcoin public key (compressed)' : 'Bitcoin public key (uncompressed)'
    case 'evm-address':
      return 'EVM account'
  }
}

/** Short chip shown next to a line while typing. */
export function chipLabel(entry: ParsedEntry): string {
  switch (entry.kind) {
    case 'btc-address':
      return `BTC · ${entry.type.toUpperCase()}`
    case 'btc-pubkey':
      return 'Public key'
    case 'evm-address':
      return 'EVM'
  }
}

/** Data push of a standard output script: key hash, script hash or Taproot output key. */
export function outputProgram(script: string): string {
  if (/^76a914[0-9a-f]{40}88ac$/.test(script)) return script.slice(6, 46)
  if (/^a914[0-9a-f]{40}87$/.test(script)) return script.slice(4, 44)
  if (/^00(14|20)/.test(script) || /^5120/.test(script)) return script.slice(4)
  return script
}

const keyState = (revealed: boolean | null): Layer['state'] => (revealed === true ? 'revealed' : revealed === false ? 'hidden' : 'unknown')

function inputOutput(r: BtcResult): OutputOutcome | undefined {
  return r.outputs.find((o) => o.target.role === 'input')
}

/** address → hash → public key, for the signature element. */
export function layersFor(entry: ParsedEntry, c: CheckResult | null): Layer[] {
  const revealed = c ? c.result.keyRevealed : null
  const running = c === null
  const state: Layer['state'] = running ? 'unknown' : keyState(revealed)

  if (entry.kind === 'evm-address') {
    return [
      { label: 'Address', value: entry.address, state: 'shown' },
      { label: 'Public key', state, ...(state === 'revealed' ? { note: 'in a signed transaction' } : {}) },
    ]
  }
  if (entry.kind === 'btc-pubkey') {
    const r = c?.chain === 'btc' ? c.result : null
    const hashOut = r?.outputs.find((o) => o.target.type === 'p2pkh')
    return [
      ...(hashOut ? [{ label: 'Key hash', value: outputProgram(hashOut.target.script), state: 'shown' as const }] : []),
      { label: 'Public key', value: entry.hex, state },
    ]
  }

  const r = c?.chain === 'btc' ? c.result : null
  const proofKey = r?.revealedPubkey ?? null
  const input = r ? inputOutput(r) : undefined
  const program = input ? outputProgram(input.target.script) : undefined
  if (entry.type === 'p2tr') {
    return [
      { label: 'Address', value: entry.address, state: 'shown' },
      { label: 'Output key', ...(program ? { value: program } : {}), state: running ? 'unknown' : 'revealed' },
    ]
  }
  if (entry.type === 'p2sh' || entry.type === 'p2wsh') {
    const ms = r?.multisig
    return [
      { label: 'Address', value: entry.address, state: 'shown' },
      { label: 'Script hash', ...(program ? { value: program } : {}), state: 'shown' },
      {
        label: 'Script',
        state,
        ...(state === 'revealed' ? { note: ms ? `${ms.m}-of-${ms.n} multisig` : 'public' } : {}),
      },
    ]
  }
  return [
    { label: 'Address', value: entry.address, state: 'shown' },
    { label: 'Key hash', ...(program ? { value: program } : {}), state: 'shown' },
    {
      label: 'Public key',
      state,
      ...(state === 'revealed' ? (proofKey ? { value: proofKey } : { note: 'public, transaction not loaded' }) : {}),
    },
  ]
}
