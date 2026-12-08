// EVM networks checked for every EVM address. Pure data.
// Chain ids and native symbols from ethereum-lists/chains (fetched 2026-12-08):
// https://github.com/ethereum-lists/chains/tree/master/_data/chains (eip155-<id>.json)

export type EvmNetworkId = 'ethereum' | 'base' | 'arbitrum' | 'optimism' | 'bnb' | 'polygon'

export interface EvmNetwork {
  readonly id: EvmNetworkId
  readonly name: string
  readonly chainId: number
  /** Native coin; all six use 18 decimals. */
  readonly symbol: string
}

export const EVM_NETWORKS: readonly EvmNetwork[] = [
  { id: 'ethereum', name: 'Ethereum', chainId: 1, symbol: 'ETH' },
  { id: 'base', name: 'Base', chainId: 8453, symbol: 'ETH' },
  { id: 'arbitrum', name: 'Arbitrum', chainId: 42161, symbol: 'ETH' },
  { id: 'optimism', name: 'Optimism', chainId: 10, symbol: 'ETH' },
  { id: 'bnb', name: 'BNB Chain', chainId: 56, symbol: 'BNB' },
  { id: 'polygon', name: 'Polygon', chainId: 137, symbol: 'POL' },
]

export const NATIVE_DECIMALS = 18
