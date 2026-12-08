// Every host the browser may contact. CSP connect-src is generated from this list
// (scripts/lib/csp.ts), so a request to any other host is blocked by the browser.
//
// Self-hosting: the public build has no field for a custom node.
// A self-hoster replaces the lists at build time instead (README "Self-host"):
//   PKX_ESPLORA="https://esplora.example/api"                    replaces the Esplora list
//   PKX_EVM_RPC="ethereum=https://eth.example base=https://b.example"  replaces those networks
// next.config.ts inlines both into the client bundle; scripts/postbuild.ts reads the same
// variables, so the CSP lists exactly the hosts the app will call. Invalid values fail the build.

import type { EvmNetworkId } from '@/core/evm/chains'

export const PUBLIC_ESPLORA: readonly string[] = ['https://mempool.space/api', 'https://blockstream.info/api']

// Public JSON-RPC, at least two operators per network, tried in order. Taken from
// ethereum-lists/chains; each one checked on 2026-12-08 for CORS preflight (POST +
// content-type), the right eth_chainId and JSON-RPC batch support (tests/live/rpc.live.test.ts).
// cloudflare-eth.com was dropped: it fails batch requests.
export const PUBLIC_EVM_RPC: Readonly<Record<EvmNetworkId, readonly string[]>> = {
  ethereum: ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://mainnet.gateway.tenderly.co'],
  base: ['https://mainnet.base.org', 'https://base-rpc.publicnode.com', 'https://base.gateway.tenderly.co'],
  arbitrum: ['https://arb1.arbitrum.io/rpc', 'https://arbitrum-one-rpc.publicnode.com'],
  optimism: ['https://mainnet.optimism.io', 'https://optimism-rpc.publicnode.com', 'https://optimism.drpc.org'],
  bnb: ['https://bsc-dataseed1.bnbchain.org', 'https://bsc-rpc.publicnode.com', 'https://bsc-dataseed2.bnbchain.org'],
  polygon: ['https://polygon-bor-rpc.publicnode.com', 'https://polygon.drpc.org', 'https://polygon.gateway.tenderly.co'],
}

/** An https URL with no credentials, query or fragment. CSP upgrades http anyway. */
function endpointUrl(value: string, name: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`${name}: "${value}" is not a URL`)
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error(`${name}: "${value}" must be a plain https URL (no login, query or #)`)
  }
  return value.replace(/\/+$/, '')
}

const words = (v: string | undefined) => (v ?? '').split(/[\s,]+/).filter(Boolean)

/** PKX_ESPLORA: space-separated Esplora API base URLs, tried in order. Empty = public list. */
export function esploraFrom(value: string | undefined): readonly string[] {
  const urls = words(value).map((v) => endpointUrl(v, 'PKX_ESPLORA'))
  return urls.length > 0 ? urls : PUBLIC_ESPLORA
}

/** PKX_EVM_RPC: space-separated network=url pairs; listed networks use only these URLs. */
export function evmRpcFrom(value: string | undefined): Readonly<Record<EvmNetworkId, readonly string[]>> {
  const out: Partial<Record<EvmNetworkId, string[]>> = {}
  for (const pair of words(value)) {
    const i = pair.indexOf('=')
    const network = pair.slice(0, i) as EvmNetworkId
    if (i < 1 || !(network in PUBLIC_EVM_RPC)) {
      throw new Error(`PKX_EVM_RPC: "${pair}" must be network=url, network one of ${Object.keys(PUBLIC_EVM_RPC).join(', ')}`)
    }
    ;(out[network] ??= []).push(endpointUrl(pair.slice(i + 1), 'PKX_EVM_RPC'))
  }
  return { ...PUBLIC_EVM_RPC, ...out }
}

export const ESPLORA_ENDPOINTS: readonly string[] = esploraFrom(process.env.PKX_ESPLORA)

export const EVM_RPC: Readonly<Record<EvmNetworkId, readonly string[]>> = evmRpcFrom(process.env.PKX_EVM_RPC)

export const EVM_RPC_ENDPOINTS: readonly string[] = Object.values(EVM_RPC).flat()

export const API_ENDPOINTS: readonly string[] = [...ESPLORA_ENDPOINTS, ...EVM_RPC_ENDPOINTS]

/** True when this build talks to someone's own nodes instead of the public list. */
export const SELF_HOSTED = Boolean(process.env.PKX_ESPLORA || process.env.PKX_EVM_RPC)
