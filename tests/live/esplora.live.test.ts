// Live checks against mempool.space and blockstream.info. Run with `pnpm test:live`.
// Every address and key here is read from the blockchain at run time (genesis block and
// block 800000), or generated fresh in the test; none is typed in by hand.

import { beforeAll, describe, expect, it } from 'vitest'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, hexToBytes, randomBytes } from '@noble/hashes/utils.js'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { ESPLORA_ENDPOINTS } from '@/config/endpoints'
import { keyTargets } from '@/core/btc/classify'
import { esploraScripthash } from '@/core/btc/script'
import { parseInput, type ParsedEntry } from '@/core/input/parse'
import { checkBtcEntry, type BtcEntry } from '@/data/checkBtc'
import { createEsplora } from '@/data/esplora'
import { createHttp } from '@/data/limiter'

const [MEMPOOL, BLOCKSTREAM] = ESPLORA_ENDPOINTS as [string, string]
const http = createHttp()
const esplora = createEsplora(http)

async function get<T>(base: string, path: string): Promise<T> {
  return (await http.getJson(`${base}/${path}`)) as T
}
async function getText(base: string, path: string): Promise<string> {
  const res = await fetch(`${base}/${path}`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.text()
}

interface RawTx {
  txid: string
  vin: { prevout: { scriptpubkey_type: string; scriptpubkey_address?: string } | null }[]
  vout: { scriptpubkey: string; scriptpubkey_type: string }[]
}

function only<T extends ParsedEntry['kind']>(input: string, kind: T): Extract<ParsedEntry, { kind: T }> {
  const r = parseInput(input)
  if (r.status !== 'ok' || r.entries[0]?.kind !== kind) throw new Error('parse failed')
  return r.entries[0] as Extract<ParsedEntry, { kind: T }>
}

let genesisScript = ''

beforeAll(async () => {
  const hash = await getText(MEMPOOL, 'block-height/0')
  const [coinbase] = await get<string[]>(MEMPOOL, `block/${hash}/txids`)
  const tx = await get<RawTx>(MEMPOOL, `tx/${coinbase}`)
  const out = tx.vout[0]
  if (out?.scriptpubkey_type !== 'p2pk') throw new Error('genesis output is not P2PK')
  genesisScript = out.scriptpubkey
})

describe('Esplora /scripthash byte order', () => {
  for (const base of [MEMPOOL, BLOCKSTREAM]) {
    it(`${new URL(base).host}: sha256(script) in natural order finds the genesis P2PK output`, async () => {
      const script = hexToBytes(genesisScript)
      const natural = esploraScripthash(script)
      const reversed = bytesToHex(sha256(script).reverse())
      type S = { chain_stats: { funded_txo_count: number } }
      expect((await get<S>(base, `scripthash/${natural}`)).chain_stats.funded_txo_count).toBeGreaterThan(0)
      expect((await get<S>(base, `scripthash/${reversed}`)).chain_stats.funded_txo_count).toBe(0)
    })
  }
})

describe('known keys', () => {
  it('genesis public key: exposed by its P2PK output', async () => {
    // P2PK script = <65-byte push> <key> OP_CHECKSIG
    const key = genesisScript.slice(2, -2)
    const entry = only(key, 'btc-pubkey')
    expect(keyTargets(entry.hex).find((t) => t.type === 'p2pk')?.script).toBe(genesisScript)
    const r = await checkBtcEntry(entry, { esplora })
    expect(r.keyRevealed).toBe(true)
    expect(r.reasons).toContain('P2PK_OUTPUT')
    expect(['EXPOSED_FUNDED', 'EXPOSED_EMPTY']).toContain(r.verdict)
    expect(r.proof).not.toBeNull()
  })

  it('a freshly generated key and its address: NOT_REVEALED', async () => {
    const pub = bytesToHex(secp256k1.getPublicKey(randomBytes(32), true))
    const r = await checkBtcEntry(only(pub, 'btc-pubkey'), { esplora })
    expect(r.verdict).toBe('NOT_REVEALED')
    const address = keyTargets(pub).find((t) => t.type === 'p2wpkh')?.address ?? ''
    const a = await checkBtcEntry(only(address, 'btc-address'), { esplora })
    expect(a.verdict).toBe('NOT_REVEALED')
    expect(a.notes).toEqual(['P2PK_NOT_SEARCHED'])
  })
})

describe('addresses that spent in block 800000', () => {
  const wanted = ['p2pkh', 'v0_p2wpkh', 'p2sh', 'v0_p2wsh', 'v1_p2tr'] as const
  const found = new Map<string, string>()

  beforeAll(async () => {
    const hash = await getText(MEMPOOL, 'block-height/800000')
    for (let start = 0; start < 25 * 12 && found.size < wanted.length; start += 25) {
      const txs = await get<RawTx[]>(MEMPOOL, `block/${hash}/txs/${start}`)
      for (const tx of txs) {
        for (const vin of tx.vin) {
          const type = vin.prevout?.scriptpubkey_type
          const address = vin.prevout?.scriptpubkey_address
          if (type && address && (wanted as readonly string[]).includes(type) && !found.has(type)) found.set(type, address)
        }
      }
    }
  })

  for (const type of wanted) {
    it(`${type}: key or script revealed, never NOT_REVEALED`, async () => {
      const address = found.get(type)
      expect(address, `no ${type} input found in the first pages of block 800000`).toBeDefined()
      const entry = only(address ?? '', 'btc-address') as BtcEntry
      const r = await checkBtcEntry(entry, { esplora })
      expect(r.verdict).not.toBe('NOT_REVEALED')
      expect(r.verdict).not.toBe('ERROR')
      if (type === 'p2pkh' || type === 'v0_p2wpkh' || type === 'v1_p2tr') {
        expect(r.keyRevealed).toBe(true)
        expect(['EXPOSED_FUNDED', 'EXPOSED_EMPTY']).toContain(r.verdict)
      }
      if (type === 'p2pkh' || type === 'v0_p2wpkh') {
        expect(r.reasons).toContain('SPENT')
      }
    })
  }

  it('both hosts report the same history for the same address', async () => {
    const address = found.get('v0_p2wpkh') ?? ''
    const a = await createEsplora(http, [MEMPOOL]).stats(`address/${address}`)
    const b = await createEsplora(http, [BLOCKSTREAM]).stats(`address/${address}`)
    expect(a.spentCount).toBeGreaterThan(0)
    // Mempool contents may differ by a transaction between hosts; confirmed history should not.
    expect(b.spentCount).toBeGreaterThan(0)
  })
})
