// Keys and transactions generated in code for BTC tests. Nothing here is a real wallet:
// private keys are small fixed integers, signatures are placeholder bytes (never verified).

import { secp256k1 } from '@noble/curves/secp256k1.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { Script } from '@scure/btc-signer'
import type { TxInputView, TxView } from '@/core/btc/spend'

export function privateKey(n: number): Uint8Array {
  const k = new Uint8Array(32)
  k[31] = n
  return k
}

export function pubkey(n: number, compressed = true): Uint8Array {
  return secp256k1.getPublicKey(privateKey(n), compressed)
}

/** Placeholder DER-shaped signature: parsing never checks it. */
export const FAKE_SIG = new Uint8Array(71).fill(0x30)

export const hex = bytesToHex

export function pushes(...items: Uint8Array[]): string {
  return bytesToHex(Script.encode(items))
}

export function spendTx(txid: string, inputs: TxInputView[], outputScripts: string[] = []): TxView {
  return { txid, inputs, outputScripts }
}

export const TXID_A = 'a'.repeat(64)
export const TXID_B = 'b'.repeat(64)
