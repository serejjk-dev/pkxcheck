// Mocked public APIs for e2e. Addresses come from keys generated in code from fixed strings;
// they belong to no one. Answers follow the Esplora and JSON-RPC formats used by src/data.

import type { BrowserContext, Page, Route } from '@playwright/test'
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { keccak_256 } from '@noble/hashes/sha3.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { ESPLORA_ENDPOINTS, EVM_RPC } from '../../src/config/endpoints.ts'
import { keyTargets, type BtcTarget } from '../../src/core/btc/classify.ts'
import type { EvmNetworkId } from '../../src/core/evm/chains.ts'

const enc = new TextEncoder()
const priv = (label: string) => sha256(enc.encode(`pkx-e2e-${label}`))
export const pubHex = (label: string, compressed = true) => bytesToHex(secp256k1.getPublicKey(priv(label), compressed))
export const txid = (label: string) => bytesToHex(sha256(enc.encode(`pkx-e2e-tx-${label}`)))

export function btcTarget(label: string, type: string): BtcTarget {
  const t = keyTargets(pubHex(label)).find((x) => x.type === type)
  if (!t) throw new Error(type)
  return t
}

export function evmAddress(label: string): string {
  return `0x${bytesToHex(keccak_256(secp256k1.getPublicKey(priv(label), false).subarray(1)).subarray(-20))}`
}

const counts = (funded: number, fundedSum: bigint, spent: number, spentSum: bigint) =>
  `{"funded_txo_count":${funded},"funded_txo_sum":${fundedSum},"spent_txo_count":${spent},"spent_txo_sum":${spentSum},"tx_count":${funded + spent}}`

export const statsJson = (funded = 0, fundedSum = 0n, spent = 0, spentSum = 0n) =>
  `{"chain_stats":${counts(funded, fundedSum, spent, spentSum)},"mempool_stats":${counts(0, 0n, 0, 0n)}}`

/** An Esplora transaction spending a P2WPKH output of `label`'s key. */
export function wpkhSpendJson(label: string): string {
  const t = btcTarget(label, 'p2wpkh')
  return JSON.stringify([
    {
      txid: txid(label),
      vin: [{ is_coinbase: false, scriptsig: '', witness: ['30'.repeat(71), pubHex(label)], prevout: { scriptpubkey: t.script, value: 1000 } }],
      vout: [{ scriptpubkey: '6a', value: 0 }],
      status: { confirmed: true },
    },
  ])
}

export interface EsploraPlan {
  /** Path after /api/ → body. Unlisted stats are unused, unlisted txs are empty. */
  readonly bodies?: Record<string, string>
  /** Answer every request with this status instead. */
  readonly status?: number
}

export interface Recorder {
  readonly api: string[]
}

/** Mocks both Esplora hosts. Returns a recorder of every API URL the page asked for. */
export async function mockEsplora(target: Page | BrowserContext, plan: () => EsploraPlan, rec: Recorder = { api: [] }): Promise<Recorder> {
  for (const base of ESPLORA_ENDPOINTS) {
    await target.route(`${base}/**`, async (route: Route) => {
      const url = route.request().url()
      rec.api.push(url)
      const p = plan()
      if (p.status) return route.fulfill({ status: p.status, headers: { 'retry-after': '0', 'access-control-allow-origin': '*' }, body: '' })
      const path = url.slice(base.length + 1)
      const body = p.bodies?.[path] ?? (path.includes('/txs') ? '[]' : statsJson())
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body })
    })
  }
  return rec
}

export interface RpcAccount {
  readonly nonce?: bigint
  readonly balance?: bigint
  readonly code?: string
}

/** Mocks every RPC. `plan(network)` returns the account state or an HTTP status to fail with. */
export async function mockRpc(
  target: Page | BrowserContext,
  plan: (network: EvmNetworkId) => RpcAccount | number,
  rec: Recorder = { api: [] },
): Promise<Recorder> {
  for (const [network, urls] of Object.entries(EVM_RPC) as [EvmNetworkId, readonly string[]][]) {
    for (const url of urls) {
      await target.route(url, async (route: Route) => {
        rec.api.push(url)
        if (route.request().method() === 'OPTIONS') {
          return route.fulfill({
            status: 204,
            headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST' },
          })
        }
        const p = plan(network)
        if (typeof p === 'number') return route.fulfill({ status: p, headers: { 'access-control-allow-origin': '*' }, body: '' })
        const hex = (n: bigint) => `0x${n.toString(16)}`
        const body = [
          { jsonrpc: '2.0', id: 1, result: p.code ?? '0x' },
          { jsonrpc: '2.0', id: 2, result: hex(p.nonce ?? 0n) },
          { jsonrpc: '2.0', id: 3, result: hex(p.balance ?? 0n) },
        ]
        return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) })
      })
    }
  }
  return rec
}
