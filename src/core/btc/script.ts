// Bitcoin script helpers: output scripts, Esplora script hashes, revealed-script parsing.
// Pure, no React or DOM.

import { sha256 } from '@noble/hashes/sha2.js'
import { ripemd160 } from '@noble/hashes/legacy.js'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { Address, NETWORK, OutScript, Script } from '@scure/btc-signer'

export { bytesToHex, hexToBytes }

export function hash160(data: Uint8Array): Uint8Array {
  return ripemd160(sha256(data))
}

const mainnet = Address(NETWORK)

/** scriptPubKey of a mainnet address, as lower-case hex. Throws on an invalid address. */
export function addressToScript(address: string): Uint8Array {
  return OutScript.encode(mainnet.decode(address))
}

export function scriptToAddress(script: Uint8Array): string {
  return mainnet.encode(OutScript.decode(script))
}

/**
 * Key for Esplora's /scripthash/:hash: sha256 of the scriptPubKey, in natural byte order
 * (not reversed like Electrum). Confirmed against the genesis P2PK output on mempool.space
 * and blockstream.info; tests/live/esplora.live.test.ts re-checks it.
 */
export function esploraScripthash(script: Uint8Array): string {
  return bytesToHex(sha256(script))
}

/** A valid secp256k1 point in SEC1 form (33 or 65 bytes). */
export function isPublicKey(bytes: Uint8Array): boolean {
  if (bytes.length !== 33 && bytes.length !== 65) return false
  try {
    secp256k1.Point.fromBytes(bytes).assertValidity()
    return true
  } catch {
    return false
  }
}

/** The data pushes of a script, or null when it does not parse. */
export function scriptPushes(script: Uint8Array): Uint8Array[] | null {
  try {
    return Script.decode(script).filter((op): op is Uint8Array => op instanceof Uint8Array)
  } catch {
    return null
  }
}

/** What a revealed redeem or witness script tells about its keys. */
export type ScriptInfo =
  | { readonly type: 'single-key'; readonly pubkey: string }
  | { readonly type: 'multisig'; readonly m: number; readonly n: number }
  | { readonly type: 'unknown'; readonly pubkeyCount: number }

export function classifyScript(script: Uint8Array): ScriptInfo {
  const decoded = (() => {
    try {
      return OutScript.decode(script)
    } catch {
      return undefined
    }
  })()
  if (decoded?.type === 'pk') return { type: 'single-key', pubkey: bytesToHex(decoded.pubkey) }
  if (decoded?.type === 'ms') return { type: 'multisig', m: decoded.m, n: decoded.pubkeys.length }
  const pushes = scriptPushes(script) ?? []
  return { type: 'unknown', pubkeyCount: pushes.filter(isPublicKey).length }
}

/** Last data push of a scriptSig: the redeem script of a P2SH spend, the public key of a P2PKH spend. */
export function lastPush(scriptSig: Uint8Array): Uint8Array | null {
  const pushes = scriptPushes(scriptSig)
  return pushes?.at(-1) ?? null
}

export function isP2wpkhProgram(script: Uint8Array): boolean {
  return script.length === 22 && script[0] === 0x00 && script[1] === 0x14
}

export function isP2wshProgram(script: Uint8Array): boolean {
  return script.length === 34 && script[0] === 0x00 && script[1] === 0x20
}
