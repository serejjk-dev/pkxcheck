// "Try an example": fixed example inputs answered from fixtures, run through the
// same check logic, shown as "Example data". No network. The keys are derived from fixed strings,
// so the addresses belong to no one; the statuses and amounts are made up for the demo.

import { secp256k1 } from '@noble/curves/secp256k1.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { keccak_256 } from '@noble/hashes/sha3.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { OutScript, Script } from '@scure/btc-signer'
import { keyTargets, type BtcTarget } from '@/core/btc/classify'
import type { AddressStats } from '@/core/btc/evaluate'
import { hash160, scriptToAddress } from '@/core/btc/script'
import type { TxView } from '@/core/btc/spend'
import type { Esplora, TxPage } from '@/data/esplora'
import type { Rpc } from '@/data/rpc'
import type { CheckDeps } from './run'

const enc = new TextEncoder()
const priv = (n: number) => sha256(enc.encode(`pkx-example-key-${n}`))
const pub = (n: number, compressed = true) => secp256k1.getPublicKey(priv(n), compressed)
const fakeTxid = (n: number) => bytesToHex(sha256(enc.encode(`pkx-example-tx-${n}`)))

function target(key: string, type: string): BtcTarget {
  const t = keyTargets(key).find((x) => x.type === type)
  if (!t) throw new Error(type)
  return t
}

// 1. Native SegWit that has spent and still holds funds → Key public · funds here.
const keyA = bytesToHex(pub(1))
const wpkh = target(keyA, 'p2wpkh')
// 3. Script address that has spent; its transaction is not in the fixtures → Can’t tell.
const p2shAddress = scriptToAddress(OutScript.encode({ type: 'sh', hash: hash160(enc.encode('pkx-example-script')) }))
// 4. Taproot, used and emptied → Key public · empty.
const taproot = target(bytesToHex(pub(4)), 'p2tr')
const evmAddress = `0x${bytesToHex(keccak_256(pub(2, false).subarray(1)).subarray(-20))}`

// 2. EVM account with no transactions → Not revealed on-chain.
export const DEMO_TEXT = [wpkh.address, evmAddress, p2shAddress, taproot.address].join('\n')

const STATS: Record<string, AddressStats> = {
  [wpkh.path]: { fundedCount: 3, spentCount: 1, balance: 42_100_000n },
  [`address/${p2shAddress}`]: { fundedCount: 2, spentCount: 2, balance: 0n },
  [taproot.path]: { fundedCount: 1, spentCount: 1, balance: 0n },
}

const spendA: TxView = {
  txid: fakeTxid(1),
  inputs: [{ scriptsig: '', witness: [bytesToHex(new Uint8Array(71).fill(0x30)), keyA], prevoutScript: wpkh.script }],
  outputScripts: [bytesToHex(Script.encode(['RETURN']))],
}

const PAGES: Record<string, TxPage> = {
  [wpkh.path]: { txs: [spendA], next: null },
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })
}

const ZERO: AddressStats = { fundedCount: 0, spentCount: 0, balance: 0n }

const esplora: Esplora = {
  async stats(path, signal) {
    await wait(350, signal)
    return STATS[path] ?? ZERO
  },
  async txs(path, _after, signal) {
    await wait(250, signal)
    return PAGES[path] ?? { txs: [], next: null }
  },
}

const NETWORK_DELAY: Record<string, number> = { ethereum: 300, base: 450, arbitrum: 600, optimism: 700, bnb: 850, polygon: 1000 }

const rpc: Rpc = {
  async accountState(network, _address, signal) {
    await wait(NETWORK_DELAY[network] ?? 500, signal)
    return { code: '0x', nonce: 0n, balance: network === 'base' ? 12_500_000_000_000_000n : 0n }
  },
}

export const demoDeps: CheckDeps = { esplora, rpc }
