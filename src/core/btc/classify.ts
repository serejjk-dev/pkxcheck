// What to query for one BTC entry, and when each output type reveals its key (rules on /method).
// Pure, no React or DOM.

import { OutScript, p2pk, p2pkh, p2sh, p2tr, p2wpkh } from '@scure/btc-signer'
import type { BtcAddressType } from '../input/parse'
import { addressToScript, bytesToHex, esploraScripthash, hash160, hexToBytes, scriptToAddress } from './script'

export type BtcOutputType = BtcAddressType | 'p2pk' | 'p2sh-p2wpkh'

/** When a key becomes visible on-chain for each output type. Also the source of the /method table. */
export const REVEAL_RULE: Readonly<Record<BtcOutputType, 'immediately' | 'after-spend' | 'script-after-spend'>> = {
  p2pk: 'immediately',
  p2tr: 'immediately',
  p2pkh: 'after-spend',
  p2wpkh: 'after-spend',
  'p2sh-p2wpkh': 'after-spend',
  p2sh: 'script-after-spend',
  p2wsh: 'script-after-spend',
}

/**
 * input:   the address the user entered.
 * sibling: same HASH160 in another wrapping; a spend from any of them reveals the key for all.
 * derived: P2PK or BIP-86 P2TR built from a known key; a separate output, not the same one.
 */
export type TargetRole = 'input' | 'sibling' | 'derived'

/** Which outputs share one exposure. */
export type ExposureDomain = 'key' | 'taproot' | 'script'

export interface BtcTarget {
  /** Address, or `p2pk:<pubkey hex>` for a bare P2PK output (it has no address). */
  readonly id: string
  readonly type: BtcOutputType
  readonly role: TargetRole
  readonly domain: ExposureDomain
  readonly address: string | null
  /** scriptPubKey, lower-case hex. */
  readonly script: string
  /** Esplora path segment: `address/<a>` or `scripthash/<sha256(script)>`. */
  readonly path: string
}

function target(type: BtcOutputType, role: TargetRole, script: Uint8Array): BtcTarget {
  const hex = bytesToHex(script)
  if (type === 'p2pk') {
    const pubkey = hex.slice(2, -2)
    return { id: `p2pk:${pubkey}`, type, role, domain: 'key', address: null, script: hex, path: `scripthash/${esploraScripthash(script)}` }
  }
  const address = scriptToAddress(script)
  const domain: ExposureDomain = type === 'p2tr' ? 'taproot' : type === 'p2sh' || type === 'p2wsh' ? 'script' : 'key'
  return { id: address, type, role, domain, address, script: hex, path: `address/${address}` }
}

/** P2PKH, P2WPKH and P2SH-P2WPKH that carry the same HASH160. */
export function hashGroup(h: Uint8Array, role: TargetRole): BtcTarget[] {
  const wpkh = OutScript.encode({ type: 'wpkh', hash: h })
  return [
    target('p2pkh', role, OutScript.encode({ type: 'pkh', hash: h })),
    target('p2wpkh', role, wpkh),
    target('p2sh-p2wpkh', role, OutScript.encode({ type: 'sh', hash: hash160(wpkh) })),
  ]
}

/**
 * Every output we check for a known public key.
 * Compressed: P2PKH, P2WPKH, P2SH-P2WPKH (siblings), P2PK and BIP-86 P2TR (derived).
 * Uncompressed: P2PKH and P2PK only (owner decision: siblings only for compressed keys;
 * SegWit and Taproot wallets never use uncompressed keys).
 */
export function keyTargets(pubkeyHex: string): BtcTarget[] {
  const pubkey = hexToBytes(pubkeyHex)
  if (pubkey.length === 65) {
    return [target('p2pkh', 'sibling', p2pkh(pubkey).script), target('p2pk', 'derived', p2pk(pubkey).script)]
  }
  return [
    target('p2pkh', 'sibling', p2pkh(pubkey).script),
    target('p2wpkh', 'sibling', p2wpkh(pubkey).script),
    target('p2sh-p2wpkh', 'sibling', p2sh(p2wpkh(pubkey)).script),
    target('p2pk', 'derived', p2pk(pubkey).script),
    // BIP-86: key-path only, internal key = x-only form of the public key.
    target('p2tr', 'derived', p2tr(pubkey.subarray(1)).script),
  ]
}

/** Outputs to query first for an address entry. The entered address comes first. */
export function addressTargets(type: BtcAddressType, address: string): BtcTarget[] {
  const script = addressToScript(address)
  const input = target(type, 'input', script)
  if (type === 'p2pkh' || type === 'p2wpkh') {
    const decoded = OutScript.decode(script)
    if (decoded.type !== 'pkh' && decoded.type !== 'wpkh') throw new Error('unexpected script')
    const siblings = hashGroup(decoded.hash, 'sibling').filter((t) => t.type !== type)
    return [input, ...siblings]
  }
  return [input]
}

/**
 * Outputs to add once a spend shows the key behind `known` (the targets already queried).
 * Compressed key: P2PK + P2TR, plus any hash-group sibling not yet known (when the key came
 * from a P2SH-P2WPKH spend). Uncompressed key: P2PK only.
 */
export function targetsFromRevealedKey(pubkeyHex: string, known: readonly BtcTarget[]): BtcTarget[] {
  const ids = new Set(known.map((t) => t.id))
  return keyTargets(pubkeyHex).filter((t) => !ids.has(t.id))
}
