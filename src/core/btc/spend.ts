// Finds what a transaction reveals about one output: the spending input's key or script,
// or the P2PK output itself. Pure, no React or DOM.

import { sha256 } from '@noble/hashes/sha2.js'
import { OutScript, p2pkh, p2sh, p2wpkh } from '@scure/btc-signer'
import type { BtcTarget } from './classify'
import {
  bytesToHex,
  classifyScript,
  hash160,
  hexToBytes,
  isP2wpkhProgram,
  isP2wshProgram,
  isPublicKey,
  lastPush,
} from './script'

/** The parts of an Esplora transaction this module reads (validated in src/data/schemas.ts). */
export interface TxInputView {
  readonly scriptsig: string
  readonly witness: readonly string[]
  /** scriptPubKey of the output being spent; null for coinbase. */
  readonly prevoutScript: string | null
}

export interface TxView {
  readonly txid: string
  readonly inputs: readonly TxInputView[]
  readonly outputScripts: readonly string[]
}

export type Reveal =
  /** One public key: P2PKH/P2WPKH/P2SH-P2WPKH spend, or a single-key redeem/witness script. */
  | { readonly kind: 'key'; readonly pubkey: string }
  /** Bare M-of-N multisig script: all N keys are in the script. */
  | { readonly kind: 'multisig'; readonly m: number; readonly n: number }
  /** A script we do not interpret; counts the public keys it contains. */
  | { readonly kind: 'unknown-script'; readonly pubkeyCount: number }
  /** A P2PK or P2TR output: the key is in the output script itself. */
  | { readonly kind: 'output' }

export interface Proof {
  readonly txid: string
  readonly reveal: Reveal
}

const eq = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i])

function keyFromWitness(input: TxInputView, expectedScript: (pub: Uint8Array) => Uint8Array, script: string): Reveal | null {
  const pub = input.witness[1]
  if (input.witness.length !== 2 || pub === undefined) return null
  const bytes = hexToBytes(pub)
  if (!isPublicKey(bytes) || bytesToHex(expectedScript(bytes)) !== script) return null
  return { kind: 'key', pubkey: pub }
}

function scriptReveal(script: Uint8Array): Reveal {
  const info = classifyScript(script)
  if (info.type === 'single-key') return { kind: 'key', pubkey: info.pubkey }
  if (info.type === 'multisig') return { kind: 'multisig', m: info.m, n: info.n }
  return { kind: 'unknown-script', pubkeyCount: info.pubkeyCount }
}

function witnessScriptReveal(input: TxInputView, program: Uint8Array): Reveal | null {
  const last = input.witness.at(-1)
  if (last === undefined) return null
  const ws = hexToBytes(last)
  return eq(sha256(ws), program) ? scriptReveal(ws) : null
}

function revealFromInput(target: BtcTarget, input: TxInputView): Reveal | null {
  switch (target.type) {
    case 'p2pk':
      return { kind: 'output' }
    case 'p2pkh': {
      const push = lastPush(hexToBytes(input.scriptsig))
      if (!push || !isPublicKey(push) || bytesToHex(p2pkh(push).script) !== target.script) return null
      return { kind: 'key', pubkey: bytesToHex(push) }
    }
    case 'p2wpkh':
      return keyFromWitness(input, (pub) => p2wpkh(pub).script, target.script)
    case 'p2sh-p2wpkh':
      return keyFromWitness(input, (pub) => p2sh(p2wpkh(pub)).script, target.script)
    case 'p2sh': {
      const redeem = lastPush(hexToBytes(input.scriptsig))
      if (!redeem) return null
      const sh = OutScript.encode({ type: 'sh', hash: hash160(redeem) })
      if (bytesToHex(sh) !== target.script) return null
      if (isP2wpkhProgram(redeem)) {
        return keyFromWitness(input, (pub) => p2sh(p2wpkh(pub)).script, target.script)
      }
      if (isP2wshProgram(redeem)) return witnessScriptReveal(input, redeem.subarray(2))
      return scriptReveal(redeem)
    }
    case 'p2wsh':
      return witnessScriptReveal(input, hexToBytes(target.script).subarray(2))
    case 'p2tr':
      // The output key is in the script itself; spending adds nothing.
      return { kind: 'output' }
  }
}

/** What `tx` reveals about `target`, or null if the transaction does not touch it in a way we read. */
export function findReveal(target: BtcTarget, tx: TxView): Proof | null {
  for (const input of tx.inputs) {
    if (input.prevoutScript !== target.script) continue
    const reveal = revealFromInput(target, input)
    if (reveal) return { txid: tx.txid, reveal }
  }
  // P2PK and P2TR show the key as soon as an output exists: the paying transaction is the proof.
  if ((target.type === 'p2pk' || target.type === 'p2tr') && tx.outputScripts.includes(target.script)) {
    return { txid: tx.txid, reveal: { kind: 'output' } }
  }
  return null
}
