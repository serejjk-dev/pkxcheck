// Product copy for results (DESIGN.md "Copy": verb + object, short, no fear, no "safe"/"secure").
// Facts here are sourced on /learn (src/content/sources.ts); BIP-360 status checked 2026-12-08: Draft.

import type { BtcResult } from '@/core/btc/evaluate'
import type { EvmResult } from '@/core/evm/evaluate'
import type { FailureReason } from '@/core/types'
import type { ParsedEntry } from '@/core/input/parse'

export const PRIVACY_NOTE = 'Your browser queries public block explorers directly. They can see your IP and the addresses you check.'

export const NO_ONE = 'No one can ‘secure’ your wallet for you. Anyone asking for your seed is a thief.'

export const LIMITS =
  'We can’t see signed messages, spends on Bitcoin forks or leaks outside the chain. A hidden key is revealed the moment you spend, while the transaction waits in the mempool.'

export const TOKENS_NOT_COUNTED = 'Tokens not counted'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Why the verdict is what it is, one sentence each. */
export function btcExplanations(entry: ParsedEntry, r: BtcResult): string[] {
  const out: string[] = []
  for (const reason of r.reasons) {
    switch (reason) {
      case 'TAPROOT_KEY_IN_ADDRESS':
        out.push('A Taproot address contains its (tweaked) public key, so the key is visible from the start.')
        break
      case 'P2PK_OUTPUT':
        out.push('An output paid straight to this public key (P2PK) shows it on-chain.')
        break
      case 'SPENT':
        out.push('This address has spent. The spend put its public key on-chain.')
        break
      case 'SIBLING_SPENT':
        out.push(
          entry.kind === 'btc-pubkey'
            ? 'An address of this key has spent. The spend put the key on-chain.'
            : 'Another address of the same key has spent. That spend put the key on-chain.',
        )
        break
      case 'TAPROOT_OUTPUT_USED':
        out.push('The Taproot address of this key has been used, so its output key is on-chain.')
        break
      case 'SCRIPT_SINGLE_KEY':
        out.push('A spend revealed the script behind this address. It holds one public key.')
        break
      case 'SCRIPT_MULTISIG':
        if (r.multisig) {
          out.push(`${r.multisig.m}-of-${r.multisig.n} multisig. A spend revealed all ${r.multisig.n} public keys.`)
        }
        break
      case 'SCRIPT_UNKNOWN':
        out.push(`A spend revealed a script we can’t read. It contains ${plural(r.scriptKeyCount ?? 0, 'public key', 'public keys')}.`)
        break
      case 'SCRIPT_NOT_LOADED':
        out.push('This address has spent, which revealed its script. We couldn’t load that transaction to read it.')
        break
      case 'BALANCE_UNKNOWN':
        out.push('The key is public, but some lookups failed, so we can’t tell whether funds are left.')
        break
      case 'PARTIAL_FAILURE':
        out.push('Some lookups failed. Without them we can’t tell.')
        break
      case 'ALL_FAILED':
        out.push('mempool.space and blockstream.info didn’t answer. We have no data, so there is no verdict.')
        break
    }
  }
  if (r.verdict === 'NOT_REVEALED') {
    if (entry.kind === 'btc-address' && (entry.type === 'p2sh' || entry.type === 'p2wsh')) {
      out.push('This address hasn’t spent, so its script and keys are still hidden.')
    } else {
      out.push('No spend from this address or the other addresses of its key yet.')
    }
  }
  for (const note of r.notes) {
    if (note === 'MULTISIG_THRESHOLD' && r.multisig) {
      out.push(`One key alone can’t spend: this wallet needs ${r.multisig.m} signatures.`)
    }
    if (note === 'P2PK_NOT_SEARCHED') {
      out.push('Coins paid straight to a public key (P2PK) can’t be found from an address. Paste the public key to include them.')
    }
  }
  return out
}

export function evmExplanations(r: EvmResult): string[] {
  const out: string[] = []
  for (const reason of r.reasons) {
    switch (reason) {
      case 'DELEGATED_7702':
        out.push('This account delegates to a contract (EIP-7702). Setting that up took a signature, which revealed the key.')
        break
      case 'SENT_TRANSACTIONS': {
        const sent = r.networks.filter((n) => n.kind === 'eoa' && (n.nonce ?? 0n) > 0n).map((n) => n.network.name)
        out.push(`This address has sent transactions on ${sent.join(', ')}. Each one shows its public key, on every network.`)
        break
      }
      case 'CONTRACT':
        out.push('Contract account. Risk depends on its owner keys.')
        break
      case 'BALANCE_UNKNOWN':
        out.push('The key is public, but some networks didn’t answer, so we can’t tell whether funds are left.')
        break
      case 'PARTIAL_FAILURE':
        out.push('Some networks didn’t answer. Without them we can’t tell.')
        break
      case 'ALL_FAILED':
        out.push('No network answered. We have no data, so there is no verdict.')
        break
    }
  }
  if (r.verdict === 'NOT_REVEALED') {
    out.push('No transactions sent from this address on any of the six networks.')
    out.push('Off-chain signatures (permits, orders, logins) can also reveal a key. We can’t see those.')
    out.push('This may also be a smart-contract wallet that hasn’t been deployed yet.')
  }
  return out
}

export interface ActionPlan {
  readonly steps: readonly string[]
  readonly note?: string
  /** /learn section that explains why the steps help. */
  readonly learnMore?: string
  /** Open by default: the verdict needs action. */
  readonly open: boolean
}

export function actionPlan(chain: 'btc' | 'evm', r: BtcResult | EvmResult): ActionPlan | null {
  switch (r.verdict) {
    case 'EXPOSED_FUNDED':
      return chain === 'btc'
        ? {
            open: true,
            learnMore: '/learn#move',
            steps: [
              'Create a new, never-used bc1q address in your own wallet. Not bc1p: a Taproot address shows its key from the start.',
              'Check that address on your device screen.',
              'Send the whole balance to it.',
              'Don’t reuse that address after you spend from it.',
            ],
            note: 'This lowers the risk; it doesn’t remove it. BIP-360 (P2MR) is still a draft, so there is no new address type to move to yet.',
          }
        : {
            open: true,
            learnMore: '/learn#evm',
            steps: [
              'Create a new address with a new key.',
              'Move tokens, NFTs, roles and approvals to it.',
              'Don’t sign anything from the new address unless you need to.',
            ],
          }
    case 'EXPOSED_EMPTY':
      return { open: false, steps: ['Don’t send new funds to this address.'] }
    case 'NOT_REVEALED':
      return { open: false, steps: ['Don’t reuse this address after you spend from it.'] }
    default:
      return null
  }
}

const FAILURE_TEXT: Readonly<Record<FailureReason, string>> = {
  'rate-limited': 'is limiting requests',
  offline: 'can’t be reached: you’re offline',
  network: 'can’t be reached',
  timeout: 'didn’t answer in time',
  http: 'returned an error',
  'invalid-response': 'sent an answer we couldn’t read',
}

export function failureText(reason: FailureReason): string {
  return FAILURE_TEXT[reason]
}
