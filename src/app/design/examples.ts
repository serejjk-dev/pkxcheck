// Example data for /design, generated from fixed bytes at build time (never
// real addresses). These keys are not anyone's wallet; statuses and amounts are illustrative.
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { ripemd160 } from '@noble/hashes/legacy.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { keccak_256 } from '@noble/hashes/sha3.js'
import { bech32, bech32m, createBase58check, hex } from '@scure/base'

const privateKey = (n: number) => sha256(new TextEncoder().encode(`pkx-design-example-${n}`))
const pub = (n: number, compressed = true) => secp256k1.getPublicKey(privateKey(n), compressed)
const hash160 = (b: Uint8Array) => ripemd160(sha256(b))
const b58c = createBase58check(sha256)

function checksumEvm(addr: Uint8Array) {
  const lower = hex.encode(addr)
  const h = hex.encode(keccak_256(new TextEncoder().encode(lower)))
  return `0x${[...lower].map((c, i) => (parseInt(h[i] ?? '0', 16) >= 8 ? c.toUpperCase() : c)).join('')}`
}

const k1 = pub(1)
const k3 = pub(3)

export const EXAMPLE = {
  p2wpkh: bech32.encode('bc', [0, ...bech32.toWords(hash160(k1))]),
  p2wpkhHash: hex.encode(hash160(k1)),
  p2wpkhKey: hex.encode(k1),
  p2pkh: b58c.encode(Uint8Array.from([0x00, ...hash160(pub(2))])),
  p2pkhHash: hex.encode(hash160(pub(2))),
  // Untweaked x-only key as the witness program: display only.
  p2tr: bech32m.encode('bc', [1, ...bech32m.toWords(k3.slice(1))]),
  p2trKey: hex.encode(k3.slice(1)),
  p2sh: b58c.encode(Uint8Array.from([0x05, ...hash160(new TextEncoder().encode('pkx-design-example-script'))])),
  evm: checksumEvm(keccak_256(pub(4, false).slice(1)).slice(-20)),
  txid: hex.encode(sha256(new TextEncoder().encode('pkx-design-example-tx'))),
} as const
