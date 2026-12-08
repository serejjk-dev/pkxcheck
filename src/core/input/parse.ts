// Parses user input into checkable entries: BTC addresses, BTC public keys, EVM addresses.
// Pure, no React or DOM. Errors carry only a line number and a code, never the input text.

import { keccak_256 } from '@noble/hashes/sha3.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { bech32, bech32m, createBase58check } from '@scure/base'
import { detectSecret, type SecretKind } from './detectSecret'
import { MAX_ENTRIES } from './limits'

export { MAX_ENTRIES }

export type BtcAddressType = 'p2pkh' | 'p2sh' | 'p2wpkh' | 'p2wsh' | 'p2tr'

export type ParsedEntry =
  | { readonly kind: 'btc-address'; readonly type: BtcAddressType; readonly address: string; readonly line: number }
  | { readonly kind: 'btc-pubkey'; readonly compressed: boolean; readonly hex: string; readonly line: number }
  | { readonly kind: 'evm-address'; readonly address: string; readonly line: number }

export type InputErrorCode =
  | 'INVALID_CHECKSUM'
  | 'MIXED_CASE'
  | 'INVALID_ADDRESS'
  | 'UNSUPPORTED_ADDRESS'
  | 'TESTNET'
  | 'INVALID_PUBKEY'
  | 'XPUB'
  | 'UNRECOGNIZED'

export interface InputError {
  readonly line: number
  readonly code: InputErrorCode
}

export interface Duplicate {
  readonly line: number
  readonly firstLine: number
}

export interface ParseOk {
  readonly status: 'ok'
  /** At most MAX_ENTRIES, in input order, without duplicates. */
  readonly entries: readonly ParsedEntry[]
  readonly errors: readonly InputError[]
  readonly duplicates: readonly Duplicate[]
  /** Valid entries dropped because of MAX_ENTRIES. */
  readonly overLimit: number
}

export type ParseResult =
  | ParseOk
  | { readonly status: 'secret'; readonly secret: SecretKind }
  | { readonly status: 'empty' }

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never
type EntryData = DistributiveOmit<ParsedEntry, 'line'>
type Classified = { entry: EntryData } | { error: InputErrorCode }

const base58check = createBase58check(sha256)

const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
const BECH32_RE = new RegExp(`^(bc|tb|bcrt)1([${BECH32_CHARSET}]+)$`)
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{25,35}$/
const HEX_RE = /^[0-9a-fA-F]+$/
const XPUB_RE = /^(?:[xyztuv]|[YZUV])pub[1-9A-HJ-NP-Za-km-z]{20,}$/
const TOKEN_SPLIT_RE = /[\s,;]+/

function classifyBech32(token: string): Classified | null {
  const lower = token.toLowerCase()
  if (!/^(bc|tb|bcrt)1/.test(lower)) return null
  // BIP-173: a valid address is all lower or all upper case.
  if (token !== lower && token !== token.toUpperCase()) return { error: 'MIXED_CASE' }
  const m = BECH32_RE.exec(lower)
  if (!m || lower.length > 90) return { error: 'INVALID_ADDRESS' }
  if (m[1] !== 'bc') return { error: 'TESTNET' }
  // Charset and length are fine here, so a decode failure means the checksum is wrong.
  const asBech32 = bech32.decodeUnsafe(lower)
  const asBech32m = bech32m.decodeUnsafe(lower)
  const decoded = asBech32 ?? asBech32m
  if (!decoded) return { error: 'INVALID_CHECKSUM' }
  const [version, ...data] = decoded.words
  if (version === undefined || version > 16) return { error: 'INVALID_ADDRESS' }
  // BIP-350: version 0 uses Bech32, versions 1–16 use Bech32m.
  if ((version === 0) !== (asBech32 !== undefined)) return { error: 'INVALID_CHECKSUM' }
  const program = bech32.fromWordsUnsafe(data)
  if (!program || program.length < 2 || program.length > 40) return { error: 'INVALID_ADDRESS' }
  if (version === 0) {
    if (program.length === 20) return { entry: { kind: 'btc-address', type: 'p2wpkh', address: lower } }
    if (program.length === 32) return { entry: { kind: 'btc-address', type: 'p2wsh', address: lower } }
    return { error: 'INVALID_ADDRESS' }
  }
  if (version === 1 && program.length === 32) return { entry: { kind: 'btc-address', type: 'p2tr', address: lower } }
  return { error: 'UNSUPPORTED_ADDRESS' }
}

function classifyBase58(token: string): Classified | null {
  if (!BASE58_RE.test(token)) return null
  let payload: Uint8Array
  try {
    payload = base58check.decode(token)
  } catch {
    return { error: 'INVALID_CHECKSUM' }
  }
  if (payload.length !== 21) return { error: 'INVALID_ADDRESS' }
  switch (payload[0]) {
    case 0x00:
      return { entry: { kind: 'btc-address', type: 'p2pkh', address: token } }
    case 0x05:
      return { entry: { kind: 'btc-address', type: 'p2sh', address: token } }
    case 0x6f:
    case 0xc4:
      return { error: 'TESTNET' }
    default:
      return { error: 'INVALID_ADDRESS' }
  }
}

const textEncoder = new TextEncoder()

/** EIP-55: hex digit i is upper case iff nibble i of keccak256(lowercase hex) is >= 8. */
function hasValidEip55Checksum(body: string): boolean {
  const lower = body.toLowerCase()
  const hash = keccak_256(textEncoder.encode(lower))
  for (let i = 0; i < 40; i++) {
    const c = body[i] ?? ''
    if (!/[a-fA-F]/.test(c)) continue
    const byte = hash[i >> 1] ?? 0
    const nibble = i % 2 === 0 ? byte >> 4 : byte & 0x0f
    if ((nibble >= 8) !== (c !== c.toLowerCase())) return false
  }
  return true
}

function classifyEvm(token: string): Classified | null {
  if (!/^0[xX]/.test(token)) return null
  const body = token.slice(2)
  if (body.length !== 40 || !HEX_RE.test(body)) return null
  const singleCase = body === body.toLowerCase() || body === body.toUpperCase()
  if (!singleCase && !hasValidEip55Checksum(body)) return { error: 'INVALID_CHECKSUM' }
  return { entry: { kind: 'evm-address', address: `0x${body.toLowerCase()}` } }
}

function classifyPubkey(token: string): Classified | null {
  const hex = token.replace(/^0[xX]/, '').toLowerCase()
  if (!HEX_RE.test(hex) || hex.length < 50) return null
  const compressed = hex.length === 66 && (hex.startsWith('02') || hex.startsWith('03'))
  const uncompressed = hex.length === 130 && hex.startsWith('04')
  if (!compressed && !uncompressed) return { error: 'INVALID_PUBKEY' }
  try {
    secp256k1.Point.fromHex(hex).assertValidity()
  } catch {
    return { error: 'INVALID_PUBKEY' }
  }
  return { entry: { kind: 'btc-pubkey', compressed, hex } }
}

function classify(token: string): Classified {
  if (XPUB_RE.test(token)) return { error: 'XPUB' }
  return (
    classifyEvm(token) ??
    classifyBech32(token) ??
    classifyPubkey(token) ??
    classifyBase58(token) ?? { error: 'UNRECOGNIZED' }
  )
}

function dedupeKey(entry: EntryData): string {
  return entry.kind === 'btc-pubkey' ? `${entry.kind}:${entry.hex}` : `${entry.kind}:${entry.address}`
}

export function parseInput(raw: string): ParseResult {
  // Secrets first, on the raw text, before anything else touches it.
  const secret = detectSecret(raw)
  if (secret) return { status: 'secret', secret }

  const entries: ParsedEntry[] = []
  const errors: InputError[] = []
  const duplicates: Duplicate[] = []
  const firstLineByKey = new Map<string, number>()
  let overLimit = 0
  let sawToken = false

  raw.split(/\r\n|\r|\n/).forEach((text, index) => {
    const line = index + 1
    for (const token of text.split(TOKEN_SPLIT_RE)) {
      if (token.length === 0) continue
      sawToken = true
      const result = classify(token)
      if ('error' in result) {
        errors.push({ line, code: result.error })
        continue
      }
      const key = dedupeKey(result.entry)
      const firstLine = firstLineByKey.get(key)
      if (firstLine !== undefined) {
        duplicates.push({ line, firstLine })
        continue
      }
      firstLineByKey.set(key, line)
      if (entries.length >= MAX_ENTRIES) {
        overLimit++
        continue
      }
      entries.push({ ...result.entry, line })
    }
  })

  if (!sawToken) return { status: 'empty' }
  return { status: 'ok', entries, errors, duplicates, overLimit }
}
