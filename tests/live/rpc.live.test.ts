// Live checks of the EVM RPC list. Run with `pnpm test:live`.
// Addresses come from recent Ethereum blocks at run time or are generated fresh; none is typed in.

import { beforeAll, describe, expect, it } from 'vitest'
import { bytesToHex, randomBytes } from '@noble/hashes/utils.js'
import { keccak_256 } from '@noble/hashes/sha3.js'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { EVM_RPC } from '@/config/endpoints'
import { EVM_NETWORKS } from '@/core/evm/chains'
import { accountKind } from '@/core/evm/evaluate'
import { checkEvmEntry, type EvmEntry } from '@/data/checkEvm'
import { createHttp } from '@/data/limiter'
import { createRpc } from '@/data/rpc'

const http = createHttp()
const rpc = createRpc(http)
const ORIGIN = 'https://pkxcheck.com'
const ETH = EVM_RPC.ethereum[0] as string

const entry = (address: string): EvmEntry => ({ kind: 'evm-address', address: address.toLowerCase(), line: 1 })

async function call<T>(url: string, method: string, params: unknown[]): Promise<T> {
  const r = (await http.postJson(url, { jsonrpc: '2.0', id: 1, method, params })) as { result: T }
  return r.result
}

describe('every configured RPC', () => {
  for (const n of EVM_NETWORKS) {
    for (const url of EVM_RPC[n.id]) {
      it(`${n.name} ${new URL(url).host}: CORS preflight, chain id, batch`, async () => {
        const pre = await fetch(url, {
          method: 'OPTIONS',
          headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
        })
        expect(pre.ok).toBe(true)
        expect(['*', ORIGIN]).toContain(pre.headers.get('access-control-allow-origin'))
        expect((pre.headers.get('access-control-allow-headers') ?? '').toLowerCase()).toMatch(/content-type|\*/)

        expect(Number(await call<string>(url, 'eth_chainId', []))).toBe(n.chainId)

        const single = createRpc(http, { ...EVM_RPC, [n.id]: [url] })
        const s = await single.accountState(n.id, '0x' + '00'.repeat(19) + '01')
        expect(typeof s.nonce).toBe('bigint')
      })
    }
  }
})

interface Tx {
  from: string
  to: string | null
  type: string
}

describe('addresses from recent Ethereum blocks', () => {
  let sender = ''
  let contract = ''
  let delegated = ''

  beforeAll(async () => {
    let block = BigInt(await call<string>(ETH, 'eth_blockNumber', []))
    for (let i = 0; i < 20 && !(sender && contract && delegated); i++, block--) {
      const b = await call<{ transactions: Tx[] }>(ETH, 'eth_getBlockByNumber', ['0x' + block.toString(16), true])
      for (const tx of b.transactions) {
        if (!sender && tx.type === '0x2') sender = tx.from
        if (!contract && tx.to) {
          const code = await call<string>(ETH, 'eth_getCode', [tx.to, 'latest'])
          if (accountKind(code.toLowerCase()) === 'contract') contract = tx.to
        }
        if (!delegated && tx.type === '0x4') {
          for (const a of [tx.from, tx.to]) {
            if (a && accountKind((await call<string>(ETH, 'eth_getCode', [a, 'latest'])).toLowerCase()) === 'delegated') delegated = a
          }
        }
      }
    }
  })

  it('a transaction sender: key exposed on all networks', async () => {
    expect(sender).not.toBe('')
    const r = await checkEvmEntry(entry(sender), { rpc })
    expect(r.keyRevealed).toBe(true)
    expect(r.reasons).toContain('SENT_TRANSACTIONS')
    expect(r.evidence).toContain('ethereum')
  })

  it('a contract: INCONCLUSIVE, contract account', async () => {
    expect(contract).not.toBe('')
    const r = await checkEvmEntry(entry(contract), { rpc })
    expect(r.verdict).toBe('INCONCLUSIVE')
    expect(r.reasons).toContain('CONTRACT')
  })

  it('an EIP-7702 delegated account: exposed', async (ctx) => {
    if (!delegated) ctx.skip('no type-4 sender or recipient with a delegation in the last 20 blocks')
    const r = await checkEvmEntry(entry(delegated), { rpc })
    expect(r.keyRevealed).toBe(true)
    expect(r.reasons).toContain('DELEGATED_7702')
  })

  it('a freshly generated address: NOT_REVEALED on all six networks', async () => {
    const pub = secp256k1.getPublicKey(randomBytes(32), false)
    const address = '0x' + bytesToHex(keccak_256(pub.subarray(1)).subarray(-20))
    const seen: string[] = []
    const r = await checkEvmEntry(entry(address), { rpc, onNetwork: (id, s) => seen.push(`${id}:${s}`) })
    expect(seen.filter((s) => s.endsWith(':done'))).toHaveLength(6)
    expect(r.verdict).toBe('NOT_REVEALED')
  })
})
