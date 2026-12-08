import { bech32, createBase58check } from '@scure/base'
import { sha256 } from '@noble/hashes/sha2.js'
import { describe, expect, it } from 'vitest'
import { parseInput, type ParseOk } from '@/core/input/parse'
import * as v from '../../fixtures/vectors'

const ok = (raw: string): ParseOk => {
  const r = parseInput(raw)
  if (r.status !== 'ok') throw new Error(`expected ok, got ${r.status}`)
  return r
}
const single = (raw: string) => {
  const r = ok(raw)
  return { entry: r.entries[0], error: r.errors[0] }
}

// Generated vectors (no mainnet P2WSH or testnet base58 example in the sources above).
const b58c = createBase58check(sha256)
const P2WSH_MAINNET = bech32.encode('bc', [0, ...bech32.toWords(sha256(new TextEncoder().encode('pkx')))])
const TESTNET_P2PKH = b58c.encode(Uint8Array.from([0x6f, ...new Uint8Array(20).fill(7)]))
const flipLastChar = (s: string) => s.slice(0, -1) + (s.endsWith('2') ? '3' : '2')

describe('Bitcoin addresses', () => {
  it.each([
    [v.WIKI_P2PKH, 'p2pkh', v.WIKI_P2PKH],
    [v.WIKI_P2SH, 'p2sh', v.WIKI_P2SH],
    [v.WIKI_P2WPKH, 'p2wpkh', v.WIKI_P2WPKH],
    [v.BIP173_P2WPKH_UPPER, 'p2wpkh', v.BIP173_P2WPKH_UPPER.toLowerCase()],
    [P2WSH_MAINNET, 'p2wsh', P2WSH_MAINNET],
    [v.BIP350_P2TR, 'p2tr', v.BIP350_P2TR],
  ])('%s → %s', (input, type, normalized) => {
    expect(single(input).entry).toEqual({ kind: 'btc-address', type, address: normalized, line: 1 })
  })

  it.each([
    [v.BECH32_BAD_CHECKSUM, 'INVALID_CHECKSUM'],
    [v.BECH32_FOR_V1, 'INVALID_CHECKSUM'],
    [v.BECH32M_FOR_V0, 'INVALID_CHECKSUM'],
    [flipLastChar(v.WIKI_P2PKH), 'INVALID_CHECKSUM'],
    [flipLastChar(v.WIKI_P2SH), 'INVALID_CHECKSUM'],
    [v.BECH32_MIXED_CASE, 'MIXED_CASE'],
    [v.BIP173_P2WPKH_UPPER.slice(0, 10) + v.BIP173_P2WPKH_UPPER.slice(10).toLowerCase(), 'MIXED_CASE'],
    [v.BECH32_INVALID_CHAR, 'INVALID_ADDRESS'],
    [v.BECH32_BAD_VERSION, 'INVALID_ADDRESS'],
    [v.BECH32_PROGRAM_1_BYTE, 'INVALID_ADDRESS'],
    [v.BECH32_PROGRAM_41_BYTES, 'INVALID_ADDRESS'],
    [v.BECH32_V0_16_BYTES, 'INVALID_ADDRESS'],
    [v.BECH32_EXCESS_PADDING, 'INVALID_ADDRESS'],
    [v.BECH32_EMPTY_DATA, 'INVALID_ADDRESS'],
    [v.BIP350_V1_40_BYTES, 'UNSUPPORTED_ADDRESS'],
    [v.BIP350_V16, 'UNSUPPORTED_ADDRESS'],
    [v.BIP350_V2, 'UNSUPPORTED_ADDRESS'],
    [v.BIP173_TESTNET_P2WSH, 'TESTNET'],
    [v.BIP350_TESTNET_P2TR, 'TESTNET'],
    [TESTNET_P2PKH, 'TESTNET'],
  ])('%s → %s', (input, code) => {
    expect(single(input)).toEqual({ entry: undefined, error: { line: 1, code } })
  })
})

describe('EVM addresses (EIP-55)', () => {
  it.each([...v.EIP55_ALL_CAPS, ...v.EIP55_ALL_LOWER, ...v.EIP55_NORMAL])('%s is valid', (input) => {
    expect(single(input).entry).toEqual({ kind: 'evm-address', address: input.toLowerCase(), line: 1 })
  })

  it('rejects a broken checksum', () => {
    const broken = v.EIP55_NORMAL[0]!.replace('aAeb', 'aaeb')
    expect(single(broken).error).toEqual({ line: 1, code: 'INVALID_CHECKSUM' })
  })

  it.each(['0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAe', '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAedd', '0xZZ'])(
    'rejects wrong length or characters: %s',
    (input) => {
      expect(single(input).error?.code).toBe('UNRECOGNIZED')
    },
  )
})

describe('public keys', () => {
  it.each([
    [v.G_COMPRESSED, true],
    [v.G_COMPRESSED.toLowerCase(), true],
    [v.G_UNCOMPRESSED, false],
    [`0x${v.G_UNCOMPRESSED}`, false],
  ])('%s', (input, compressed) => {
    expect(single(input).entry).toEqual({
      kind: 'btc-pubkey',
      compressed,
      hex: input.replace(/^0x/, '').toLowerCase(),
      line: 1,
    })
  })

  it.each([
    ['x outside the field', `02${'ff'.repeat(32)}`],
    ['unknown prefix', `05${v.G_COMPRESSED.slice(2)}`],
    ['04 prefix on 33 bytes', `04${v.G_COMPRESSED.slice(2)}`],
    ['hybrid 06 prefix', `06${v.G_UNCOMPRESSED.slice(2)}`],
    ['point not on the curve', v.G_UNCOMPRESSED.slice(0, -1) + (v.G_UNCOMPRESSED.endsWith('8') ? '9' : '8')],
  ])('rejects %s', (_, input) => {
    expect(single(input).error).toEqual({ line: 1, code: 'INVALID_PUBKEY' })
  })

  it('blocks a 64-hex string as a possible private key, even if it is an x-only Taproot key', () => {
    expect(parseInput(v.G_COMPRESSED.slice(2))).toEqual({ status: 'secret', secret: 'HEX_64' })
  })
})

describe('other input', () => {
  it('rejects an xpub with its own code', () => {
    expect(single(v.BIP32_XPUB).error).toEqual({ line: 1, code: 'XPUB' })
  })

  it('stops at any secret before parsing anything else', () => {
    expect(parseInput(`${v.WIKI_P2PKH}\n${v.BIP39_12}`)).toEqual({ status: 'secret', secret: 'SEED_PHRASE' })
    expect(parseInput(`${v.WIKI_P2PKH}\n${v.BIP32_XPRV}`)).toEqual({ status: 'secret', secret: 'XPRV' })
  })

  it('returns nothing for empty input', () => {
    expect(parseInput(' \n\t\n')).toEqual({ status: 'empty' })
  })

  it('rejects unknown text with the line number', () => {
    expect(ok(`${v.WIKI_P2PKH}\nhello`).errors).toEqual([{ line: 2, code: 'UNRECOGNIZED' }])
  })
})

describe('batches', () => {
  it('reads one address per line and also splits on commas and spaces, keeping line numbers', () => {
    const r = ok(`${v.WIKI_P2PKH}, ${v.WIKI_P2SH}\n\n  ${v.EIP55_NORMAL[0]}  `)
    expect(r.entries.map((e) => e.line)).toEqual([1, 1, 3])
  })

  it('reports duplicates after normalising case and keeps the first', () => {
    const r = ok(
      [v.BIP173_P2WPKH_UPPER, v.EIP55_NORMAL[0], v.BIP173_P2WPKH_UPPER.toLowerCase(), v.EIP55_NORMAL[0]!.toLowerCase()].join('\n'),
    )
    expect(r.entries.map((e) => e.line)).toEqual([1, 2])
    expect(r.duplicates).toEqual([
      { line: 3, firstLine: 1 },
      { line: 4, firstLine: 2 },
    ])
  })

  it('keeps the first 20 entries and counts the rest', () => {
    const many = Array.from({ length: 23 }, (_, i) => b58c.encode(Uint8Array.from([0x00, ...new Uint8Array(20).fill(i)])))
    const r = ok(many.join('\n'))
    expect(r.entries).toHaveLength(20)
    expect(r.overLimit).toBe(3)
  })

  it('never puts the input text into errors', () => {
    const r = ok(`${flipLastChar(v.WIKI_P2PKH)}\nnot-an-address`)
    expect(JSON.stringify(r)).not.toContain('not-an-address')
    expect(JSON.stringify(r)).not.toContain(v.WIKI_P2PKH.slice(0, 10))
  })
})
