// Validation of public API responses. Anything that does not match is 'invalid-response':
// a malformed or hostile answer must never turn into a verdict.

import { z } from 'zod'

const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)
const hex = z.string().regex(/^(?:[0-9a-f]{2})*$/)
const txid = z.string().regex(/^[0-9a-f]{64}$/)

/** Satoshi amount as exact decimal digits (see quoteAmounts). */
const amount = z.string().regex(/^\d{1,20}$/)

// https://github.com/Blockstream/esplora/blob/master/API.md#get-addressaddress
const esploraCounts = z.object({
  funded_txo_count: count,
  funded_txo_sum: amount,
  spent_txo_count: count,
  spent_txo_sum: amount,
  tx_count: count,
})

/**
 * Cumulative sums of busy addresses exceed 2^53 sat (seen live: 1.8e16), so JSON.parse would
 * round them. Quote the four *_txo_sum numbers in the raw text before parsing; BigInt reads them.
 */
export function quoteAmounts(json: string): string {
  return json.replace(/"(funded_txo_sum|spent_txo_sum)"\s*:\s*(\d+)(?=\s*[,}])/g, '"$1":"$2"')
}

export const esploraStatsSchema = z.object({
  chain_stats: esploraCounts,
  mempool_stats: esploraCounts,
})

// https://github.com/Blockstream/esplora/blob/master/API.md#transaction-format
const esploraVout = z.object({ scriptpubkey: hex, value: count })

const esploraVin = z.object({
  is_coinbase: z.boolean(),
  scriptsig: hex,
  witness: z.array(hex).optional(),
  prevout: esploraVout.nullable(),
})

export const esploraTxSchema = z.object({
  txid,
  vin: z.array(esploraVin),
  vout: z.array(esploraVout),
  status: z.object({ confirmed: z.boolean() }),
})

// Up to 50 mempool + 25 confirmed per page.
export const esploraTxListSchema = z.array(esploraTxSchema).max(75)

export type EsploraStats = z.infer<typeof esploraStatsSchema>
export type EsploraTx = z.infer<typeof esploraTxSchema>

// JSON-RPC 2.0 batch answers (https://www.jsonrpc.org/specification#batch). Order is not
// guaranteed, so answers are matched by id. A per-call error fails the whole network attempt.
const rpcAnswer = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.number().int(),
  result: z.string().optional(),
  error: z.object({ code: z.number(), message: z.string() }).optional(),
})
export const rpcBatchSchema = z.array(rpcAnswer).max(16)

/** Execution API QUANTITY: 0x followed by hex digits. Lenient on leading zeros. */
export const rpcQuantity = z.string().regex(/^0x[0-9a-fA-F]{1,64}$/)
/** Execution API DATA: 0x followed by whole bytes. */
export const rpcData = z.string().regex(/^0x(?:[0-9a-fA-F]{2})*$/)
