import { describe, expect, it } from 'vitest'
import { sha256 } from '@noble/hashes/sha2.js'
import { ripemd160 } from '@noble/hashes/legacy.js'
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { createBase58check } from '@scure/base'
import { addressTargets, keyTargets, REVEAL_RULE, targetsFromRevealedKey } from '@/core/btc/classify'
import { esploraScripthash } from '@/core/btc/script'
import {
  BIP49_KEYHASH,
  BIP49_PUBKEY,
  BIP49_SCRIPTHASH,
  BIP84_ADDRESS,
  BIP84_PUBKEY,
  BIP86_ADDRESS,
  BIP86_INTERNAL_KEY,
  BIP86_SCRIPT,
  WIKI_P2SH,
  WIKI_V1_ADDRESS,
  WIKI_V1_HASH160,
  WIKI_V1_PRIVATE_KEY,
  WIKI_V1_PUBKEY,
} from '../../fixtures/vectors'

const b58 = createBase58check(sha256)
const byType = (ts: ReturnType<typeof keyTargets>) => Object.fromEntries(ts.map((t) => [t.type, t]))

describe('keyTargets (compressed)', () => {
  it('derives P2WPKH per BIP-84', () => {
    expect(byType(keyTargets(BIP84_PUBKEY)).p2wpkh?.address).toBe(BIP84_ADDRESS)
  })

  it('derives P2SH-P2WPKH per BIP-49', () => {
    const t = byType(keyTargets(BIP49_PUBKEY))['p2sh-p2wpkh']
    expect(t?.script).toBe(`a914${BIP49_SCRIPTHASH}87`)
    expect(bytesToHex(b58.decode(t?.address ?? '').subarray(1))).toBe(BIP49_SCRIPTHASH)
    expect(byType(keyTargets(BIP49_PUBKEY)).p2wpkh?.script).toBe(`0014${BIP49_KEYHASH}`)
  })

  it('derives BIP-86 P2TR from either parity of the internal key', () => {
    for (const prefix of ['02', '03']) {
      const t = byType(keyTargets(prefix + BIP86_INTERNAL_KEY)).p2tr
      expect(t?.address).toBe(BIP86_ADDRESS)
      expect(t?.script).toBe(BIP86_SCRIPT)
      expect(t?.role).toBe('derived')
      expect(t?.domain).toBe('taproot')
    }
  })

  it('derives P2PKH per the Bitcoin wiki example', () => {
    const t = byType(keyTargets(WIKI_V1_PUBKEY)).p2pkh
    expect(t?.address).toBe(WIKI_V1_ADDRESS)
    expect(t?.script).toBe(`76a914${WIKI_V1_HASH160}88ac`)
  })

  it('builds the bare P2PK output and queries it by Esplora script hash', () => {
    const t = byType(keyTargets(WIKI_V1_PUBKEY)).p2pk
    const script = `21${WIKI_V1_PUBKEY}ac`
    expect(t?.script).toBe(script)
    expect(t?.address).toBeNull()
    expect(t?.id).toBe(`p2pk:${WIKI_V1_PUBKEY}`)
    expect(t?.path).toBe(`scripthash/${bytesToHex(sha256(hexToBytes(script)))}`)
    expect(t?.domain).toBe('key')
  })

  it('returns five outputs, hash group as siblings and P2PK/P2TR as derived', () => {
    const ts = keyTargets(BIP84_PUBKEY)
    expect(ts.map((t) => [t.type, t.role])).toEqual([
      ['p2pkh', 'sibling'],
      ['p2wpkh', 'sibling'],
      ['p2sh-p2wpkh', 'sibling'],
      ['p2pk', 'derived'],
      ['p2tr', 'derived'],
    ])
    expect(ts.every((t) => t.role !== 'input')).toBe(true)
  })
})

describe('keyTargets (uncompressed)', () => {
  // Uncompressed form of the wiki example key, generated in code.
  const uncompressed = bytesToHex(secp256k1.getPublicKey(hexToBytes(WIKI_V1_PRIVATE_KEY), false))

  it('checks only P2PKH and P2PK (no SegWit or Taproot siblings)', () => {
    expect(keyTargets(uncompressed).map((t) => t.type)).toEqual(['p2pkh', 'p2pk'])
  })

  it('hashes the 65-byte form for P2PKH', () => {
    const h = bytesToHex(ripemd160(sha256(hexToBytes(uncompressed))))
    expect(h).not.toBe(WIKI_V1_HASH160)
    expect(byType(keyTargets(uncompressed)).p2pkh?.script).toBe(`76a914${h}88ac`)
  })
})

describe('addressTargets', () => {
  it('adds the two hash-group siblings to a P2WPKH address', () => {
    const ts = addressTargets('p2wpkh', BIP84_ADDRESS)
    expect(ts.map((t) => [t.type, t.role])).toEqual([
      ['p2wpkh', 'input'],
      ['p2pkh', 'sibling'],
      ['p2sh-p2wpkh', 'sibling'],
    ])
    const fromKey = byType(keyTargets(BIP84_PUBKEY))
    expect(ts[1]?.address).toBe(fromKey.p2pkh?.address)
    expect(ts[2]?.address).toBe(fromKey['p2sh-p2wpkh']?.address)
  })

  it('adds the two hash-group siblings to a P2PKH address', () => {
    const ts = addressTargets('p2pkh', WIKI_V1_ADDRESS)
    expect(ts.map((t) => t.type)).toEqual(['p2pkh', 'p2wpkh', 'p2sh-p2wpkh'])
    expect(ts[1]?.script).toBe(`0014${WIKI_V1_HASH160}`)
  })

  it('queries P2SH, P2WSH and P2TR addresses alone', () => {
    expect(addressTargets('p2sh', WIKI_P2SH).map((t) => [t.type, t.domain])).toEqual([['p2sh', 'script']])
    expect(addressTargets('p2tr', BIP86_ADDRESS).map((t) => [t.type, t.domain])).toEqual([['p2tr', 'taproot']])
  })

  it('uses the address path for Esplora', () => {
    expect(addressTargets('p2tr', BIP86_ADDRESS)[0]?.path).toBe(`address/${BIP86_ADDRESS}`)
  })
})

describe('targetsFromRevealedKey', () => {
  it('adds only P2PK and P2TR when the hash group is already known', () => {
    const known = addressTargets('p2wpkh', BIP84_ADDRESS)
    expect(targetsFromRevealedKey(BIP84_PUBKEY, known).map((t) => [t.type, t.role])).toEqual([
      ['p2pk', 'derived'],
      ['p2tr', 'derived'],
    ])
  })

  it('adds the hash group when the key came from a P2SH-P2WPKH spend', () => {
    const p2shAddress = byType(keyTargets(BIP49_PUBKEY))['p2sh-p2wpkh']?.address ?? ''
    const known = addressTargets('p2sh', p2shAddress)
    expect(targetsFromRevealedKey(BIP49_PUBKEY, known).map((t) => t.type)).toEqual(['p2pkh', 'p2wpkh', 'p2pk', 'p2tr'])
  })
})

describe('REVEAL_RULE', () => {
  it('matches the rules on /method', () => {
    expect(REVEAL_RULE).toEqual({
      p2pk: 'immediately',
      p2tr: 'immediately',
      p2pkh: 'after-spend',
      p2wpkh: 'after-spend',
      'p2sh-p2wpkh': 'after-spend',
      p2sh: 'script-after-spend',
      p2wsh: 'script-after-spend',
    })
  })
})

describe('esploraScripthash', () => {
  it('is sha256 of the script in natural byte order', () => {
    const script = hexToBytes(BIP86_SCRIPT)
    expect(esploraScripthash(script)).toBe(bytesToHex(sha256(script)))
  })
})
