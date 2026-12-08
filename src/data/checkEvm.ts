// Runs the EVM check for one address on every network in parallel and reports each
// network as it finishes (for the progress line), then hands the facts to evaluateEvm.

import { EVM_NETWORKS, type EvmNetwork, type EvmNetworkId } from '@/core/evm/chains'
import { evaluateEvm, type EvmResult, type NetworkFact } from '@/core/evm/evaluate'
import type { ParsedEntry } from '@/core/input/parse'
import { isAbort, RequestError } from './limiter'
import type { Rpc } from './rpc'

export type EvmEntry = Extract<ParsedEntry, { kind: 'evm-address' }>

export interface CheckEvmOptions {
  readonly rpc: Rpc
  readonly signal?: AbortSignal
  readonly networks?: readonly EvmNetwork[]
  readonly onNetwork?: (id: EvmNetworkId, status: 'done' | 'failed') => void
}

export async function checkEvmEntry(entry: EvmEntry, opts: CheckEvmOptions): Promise<EvmResult> {
  const networks = opts.networks ?? EVM_NETWORKS
  const facts = await Promise.all(
    networks.map(async (network): Promise<NetworkFact> => {
      try {
        const state = await opts.rpc.accountState(network.id, entry.address, opts.signal)
        opts.onNetwork?.(network.id, 'done')
        return { network, ok: true, state }
      } catch (e) {
        if (isAbort(e) || !(e instanceof RequestError)) throw e
        opts.onNetwork?.(network.id, 'failed')
        return { network, ok: false, reason: e.reason }
      }
    }),
  )
  return evaluateEvm(facts)
}
