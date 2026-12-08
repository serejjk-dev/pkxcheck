// EVM JSON-RPC client: one batch (code, nonce, balance) per network, next RPC on failure.

import { EVM_RPC } from '@/config/endpoints'
import type { EvmNetworkId } from '@/core/evm/chains'
import type { AccountState } from '@/core/evm/evaluate'
import type { FailureReason } from '@/core/types'
import { isAbort, RequestError, type Http } from './limiter'
import { rpcBatchSchema, rpcData, rpcQuantity } from './schemas'

export interface Rpc {
  /** `address` is lower-case 0x-hex (ParsedEntry). */
  accountState(network: EvmNetworkId, address: string, signal?: AbortSignal): Promise<AccountState>
}

export function batchFor(address: string): unknown[] {
  return [
    { jsonrpc: '2.0', id: 1, method: 'eth_getCode', params: [address, 'latest'] },
    { jsonrpc: '2.0', id: 2, method: 'eth_getTransactionCount', params: [address, 'pending'] },
    { jsonrpc: '2.0', id: 3, method: 'eth_getBalance', params: [address, 'latest'] },
  ]
}

export function parseBatch(json: unknown): AccountState {
  const answers = rpcBatchSchema.parse(json)
  const result = (id: number): string => {
    const a = answers.find((x) => x.id === id)
    if (!a || a.error || a.result === undefined) throw new RequestError('invalid-response')
    return a.result
  }
  return {
    code: rpcData.parse(result(1)).toLowerCase(),
    nonce: BigInt(rpcQuantity.parse(result(2))),
    balance: BigInt(rpcQuantity.parse(result(3))),
  }
}

const PRIORITY: readonly FailureReason[] = ['offline', 'rate-limited', 'timeout', 'network', 'http', 'invalid-response']

export function createRpc(http: Http, endpoints: Readonly<Record<EvmNetworkId, readonly string[]>> = EVM_RPC): Rpc {
  return {
    async accountState(network, address, signal) {
      const reasons: FailureReason[] = []
      for (const url of endpoints[network]) {
        try {
          const json = await http.postJson(url, batchFor(address), signal)
          try {
            return parseBatch(json)
          } catch (e) {
            if (e instanceof RequestError) throw e
            throw new RequestError('invalid-response')
          }
        } catch (e) {
          if (isAbort(e) || !(e instanceof RequestError)) throw e
          reasons.push(e.reason)
          if (e.reason === 'offline') break
        }
      }
      throw new RequestError(PRIORITY.find((r) => reasons.includes(r)) ?? 'network')
    },
  }
}
