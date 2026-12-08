// Esplora client: mempool.space first, blockstream.info as fallback (src/config/endpoints.ts).

import { ESPLORA_ENDPOINTS } from '@/config/endpoints'
import type { AddressStats } from '@/core/btc/evaluate'
import type { TxView } from '@/core/btc/spend'
import type { FailureReason } from '@/core/types'
import { isAbort, RequestError, type Http } from './limiter'
import { esploraStatsSchema, esploraTxListSchema, quoteAmounts, type EsploraStats, type EsploraTx } from './schemas'

/** Confirmed transactions per page of /txs and /txs/chain/:last_seen_txid. */
export const CONFIRMED_PAGE_SIZE = 25

export interface TxPage {
  readonly txs: readonly TxView[]
  /** Last confirmed txid on this page, for the next page; null when there are no more. */
  readonly next: string | null
}

export interface Esplora {
  /** `path` is `address/<a>` or `scripthash/<h>` (BtcTarget.path). */
  stats(path: string, signal?: AbortSignal): Promise<AddressStats>
  /** Newest first. `after` is TxPage.next of the previous page. */
  txs(path: string, after: string | null, signal?: AbortSignal): Promise<TxPage>
}

export function toAddressStats(s: EsploraStats): AddressStats {
  const c = s.chain_stats
  const m = s.mempool_stats
  const balance =
    BigInt(c.funded_txo_sum) - BigInt(c.spent_txo_sum) + BigInt(m.funded_txo_sum) - BigInt(m.spent_txo_sum)
  if (balance < 0n) throw new RequestError('invalid-response')
  return {
    fundedCount: c.funded_txo_count + m.funded_txo_count,
    spentCount: c.spent_txo_count + m.spent_txo_count,
    balance,
  }
}

export function toTxView(tx: EsploraTx): TxView {
  return {
    txid: tx.txid,
    inputs: tx.vin.map((v) => ({
      scriptsig: v.scriptsig,
      witness: v.witness ?? [],
      prevoutScript: v.prevout?.scriptpubkey ?? null,
    })),
    outputScripts: tx.vout.map((o) => o.scriptpubkey),
  }
}

/** Which failure to report when every host failed: rate limiting and offline say the most. */
const PRIORITY: readonly FailureReason[] = ['offline', 'rate-limited', 'timeout', 'network', 'http', 'invalid-response']

export function createEsplora(http: Http, endpoints: readonly string[] = ESPLORA_ENDPOINTS): Esplora {
  if (endpoints.length === 0) throw new Error('No Esplora endpoints')

  async function get<T>(path: string, parse: (text: string) => T, signal?: AbortSignal): Promise<T> {
    const reasons: FailureReason[] = []
    for (const base of endpoints) {
      try {
        const text = await http.getText(`${base}/${path}`, signal)
        try {
          return parse(text)
        } catch (e) {
          if (e instanceof RequestError) throw e
          throw new RequestError('invalid-response')
        }
      } catch (e) {
        if (isAbort(e) || !(e instanceof RequestError)) throw e
        reasons.push(e.reason)
        // Offline means every host fails the same way.
        if (e.reason === 'offline') break
      }
    }
    throw new RequestError(PRIORITY.find((r) => reasons.includes(r)) ?? 'network')
  }

  return {
    stats: (path, signal) => get(path, (text) => toAddressStats(esploraStatsSchema.parse(JSON.parse(quoteAmounts(text)))), signal),

    txs: (path, after, signal) =>
      get(
        after === null ? `${path}/txs` : `${path}/txs/chain/${after}`,
        (text) => {
          const list = esploraTxListSchema.parse(JSON.parse(text))
          const confirmed = list.filter((tx) => tx.status.confirmed)
          const last = confirmed.at(-1)
          const full = confirmed.length >= CONFIRMED_PAGE_SIZE
          return { txs: list.map(toTxView), next: full && last ? last.txid : null }
        },
        signal,
      ),
  }
}
