// Runs one parsed entry against public APIs (or demo fixtures) and returns its result.

import type { EvmNetworkId } from '@/core/evm/chains'
import type { ParsedEntry } from '@/core/input/parse'
import { checkBtcEntry } from '@/data/checkBtc'
import { checkEvmEntry } from '@/data/checkEvm'
import { createEsplora, type Esplora } from '@/data/esplora'
import { createHttp } from '@/data/limiter'
import { createRpc, type Rpc } from '@/data/rpc'
import type { CheckResult } from './model'

export interface CheckDeps {
  readonly esplora: Esplora
  readonly rpc: Rpc
}

let live: CheckDeps | null = null

/** One HTTP limiter for the whole page, so parallel entries share the per-host cap. */
export function liveDeps(): CheckDeps {
  if (!live) {
    const http = createHttp()
    live = { esplora: createEsplora(http), rpc: createRpc(http) }
  }
  return live
}

export async function runEntry(
  entry: ParsedEntry,
  deps: CheckDeps,
  signal: AbortSignal,
  onNetwork: (id: EvmNetworkId, status: 'done' | 'failed') => void,
): Promise<CheckResult> {
  if (entry.kind === 'evm-address') {
    return { chain: 'evm', result: await checkEvmEntry(entry, { rpc: deps.rpc, signal, onNetwork }) }
  }
  return { chain: 'btc', result: await checkBtcEntry(entry, { esplora: deps.esplora, signal }) }
}
