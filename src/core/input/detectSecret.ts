// Runs on every input/paste event BEFORE any other processing: a secret must never reach anything else.
// No dependencies, so it stays synchronous and cheap. It returns only the kind of secret,
// never the matched text, so nothing secret can leak into state, logs or errors.
//
// Detection is by shape, not by checksum: a private key with a typo is still a private key.

export type SecretKind = 'SEED_PHRASE' | 'WIF' | 'HEX_64' | 'XPRV'

const B58 = '1-9A-HJ-NP-Za-km-z'

// BIP-32 private extended keys and SLIP-132 variants (xprv, yprv, zprv, Yprv, Zprv and the
// testnet tprv, uprv, vprv, Uprv, Vprv). 20+ base58 chars after the prefix also catches a
// truncated key.
const XPRV_RE = new RegExp(`(?<![${B58}])(?:[xyztuv]|[YZUV])prv[${B58}]{20,}`)

// WIF: base58check of 0x80 (mainnet) or 0xef (testnet) + 32-byte key (+ 0x01 if compressed).
// Mainnet: 51 chars starting with 5, or 52 starting with K/L. Testnet: 51 starting with 9, 52 with c.
const WIF_RE = new RegExp(`^(?:[59][${B58}]{50}|[KLc][${B58}]{51})$`)

// Exactly 64 hex characters (optionally 0x-prefixed) not adjacent to more hex: a raw private
// key, but also a txid or an x-only Taproot key. All are blocked (owner decision).
const HEX64_RE = /(?<![0-9a-fA-F])[0-9a-fA-F]{64}(?![0-9a-fA-F])/

const TOKEN_SPLIT_RE = /[\s,;:'"`()[\]{}<>=|]+/
const WORD_RE = /^\p{L}+$/u
const NUMBERING_RE = /^#?\d+[.)]?$/
const HAN_RUN_RE = /\p{Script=Han}{12,}/u

/** BIP-39 phrases have 12–24 words; 12 is the shortest. */
export const SEED_MIN_WORDS = 12

export function detectSecret(raw: string): SecretKind | null {
  if (XPRV_RE.test(raw)) return 'XPRV'

  const tokens = raw.split(TOKEN_SPLIT_RE).filter((t) => t.length > 0)
  if (tokens.some((t) => WIF_RE.test(t))) return 'WIF'

  if (HEX64_RE.test(raw)) return 'HEX_64'

  // Any 12+ letter-only words. Valid input (addresses, keys) always contains digits, so this
  // never fires on it. Counting letters instead of the English wordlist also covers the other
  // BIP-39 languages and phrases with typos. Chinese phrases may be written without spaces.
  const words = tokens.filter((t) => !NUMBERING_RE.test(t) && WORD_RE.test(t))
  if (words.length >= SEED_MIN_WORDS || HAN_RUN_RE.test(raw)) return 'SEED_PHRASE'

  return null
}
