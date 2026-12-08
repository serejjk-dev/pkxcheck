import { createBase58check } from '@scure/base'
import { sha256 } from '@noble/hashes/sha2.js'
import { describe, expect, it } from 'vitest'
import { detectSecret } from '@/core/input/detectSecret'
import * as v from '../../fixtures/vectors'

// WIF vectors are generated: the Bitcoin wiki only shows a placeholder key.
const b58c = createBase58check(sha256)
const key = Uint8Array.from({ length: 32 }, (_, i) => i + 1)
const wif = (version: number, compressed: boolean) =>
  b58c.encode(Uint8Array.from([version, ...key, ...(compressed ? [1] : [])]))
const WIF_MAIN = wif(0x80, false)
const WIF_MAIN_COMPRESSED = wif(0x80, true)
const WIF_TEST = wif(0xef, false)
const WIF_TEST_COMPRESSED = wif(0xef, true)
const HEX64 = Array.from(key, (b) => b.toString(16).padStart(2, '0')).join('')

describe('detectSecret: seed phrases', () => {
  it.each([
    ['12 words', v.BIP39_12],
    ['24 words', v.BIP39_24],
    ['one word per line', v.BIP39_12.split(' ').join('\n')],
    ['numbered list', v.BIP39_12.split(' ').map((w, i) => `${i + 1}. ${w}`).join('\n')],
    ['comma separated, capitalised', v.BIP39_12.split(' ').map((w) => w[0]?.toUpperCase() + w.slice(1)).join(', ')],
    ['mixed with addresses', `${v.WIKI_P2PKH}\n${v.BIP39_12}\n${v.WIKI_P2SH}`],
    ['non-English words', Array(12).fill('ábaco').join(' ')],
    ['Japanese, ideographic spaces', Array(12).fill('あいこくしん').join('　')],
    ['Chinese, no spaces', '的'.repeat(12)],
  ])('%s', (_, input) => {
    expect(detectSecret(input)).toBe('SEED_PHRASE')
  })

  it('ignores fewer than 12 words', () => {
    expect(detectSecret(v.BIP39_12.split(' ').slice(0, 11).join(' '))).toBeNull()
  })
})

describe('detectSecret: private keys', () => {
  it.each([
    ['WIF mainnet', WIF_MAIN],
    ['WIF mainnet compressed', WIF_MAIN_COMPRESSED],
    ['WIF testnet', WIF_TEST],
    ['WIF testnet compressed', WIF_TEST_COMPRESSED],
    ['WIF with a typo', WIF_MAIN_COMPRESSED.slice(0, -1) + (WIF_MAIN_COMPRESSED.endsWith('a') ? 'b' : 'a')],
    ['WIF inside text', `key=${WIF_MAIN};`],
  ])('%s → WIF', (_, input) => {
    expect(detectSecret(input)).toBe('WIF')
  })

  it.each([
    ['64 hex', HEX64],
    ['64 hex upper case', HEX64.toUpperCase()],
    ['0x + 64 hex', `0x${HEX64}`],
    ['64 hex inside text', `privkey:${HEX64}\n`],
  ])('%s → HEX_64', (_, input) => {
    expect(detectSecret(input)).toBe('HEX_64')
  })

  it.each([
    ['xprv', v.BIP32_XPRV],
    ['tprv/yprv/zprv prefixes', v.BIP32_XPRV.replace(/^xprv/, 'zprv')],
    ['xprv inside text', `backup: ${v.BIP32_XPRV}`],
  ])('%s → XPRV', (_, input) => {
    expect(detectSecret(input)).toBe('XPRV')
  })
})

describe('detectSecret: no false positives on public data', () => {
  const publicData = [
    v.WIKI_P2PKH,
    v.WIKI_P2SH,
    v.WIKI_P2WPKH,
    v.BIP173_P2WPKH_UPPER,
    v.BIP350_P2TR,
    v.BIP350_V1_40_BYTES,
    v.BIP173_TESTNET_P2WSH,
    v.BIP350_TESTNET_P2TR,
    ...v.EIP55_ALL_CAPS,
    ...v.EIP55_ALL_LOWER,
    ...v.EIP55_NORMAL,
    v.G_COMPRESSED,
    v.G_UNCOMPRESSED,
    v.G_COMPRESSED.toLowerCase(),
    `0x${v.G_UNCOMPRESSED}`,
    v.BIP32_XPUB,
  ]

  it.each(publicData)('%s', (input) => {
    expect(detectSecret(input)).toBeNull()
  })

  it('a batch of 20 addresses', () => {
    const batch = Array.from({ length: 20 }, (_, i) => publicData[i % publicData.length]).join('\n')
    expect(detectSecret(batch)).toBeNull()
  })

  it('a short note next to an address', () => {
    expect(detectSecret(`${v.WIKI_P2WPKH} my cold storage wallet`)).toBeNull()
  })

  it.each([
    ['63 hex', HEX64.slice(1)],
    ['65 hex', `${HEX64}a`],
  ])('%s is not a 64-hex key', (_, input) => {
    expect(detectSecret(input)).toBeNull()
  })
})

describe('detectSecret module', () => {
  it('imports nothing, so it runs synchronously on input and keeps crypto out of the main bundle', async () => {
    const { readFile } = await import('node:fs/promises')
    const source = await readFile(new URL('../../../src/core/input/detectSecret.ts', import.meta.url), 'utf8')
    expect(source).not.toMatch(/^\s*import\s/m)
  })
})
