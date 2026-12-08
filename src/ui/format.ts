// Display formatting. Amounts are BigInt satoshis end to end; no floats.

const SATS_PER_BTC = 100_000_000n
const groupFormat = new Intl.NumberFormat('en-US')

/** At least 4 decimals, up to 8: small balances are never rounded away to zero. */
export function formatBtc(sats: bigint): string {
  if (sats < 0n) throw new Error('negative amount')
  const whole = sats / SATS_PER_BTC
  const fraction = (sats % SATS_PER_BTC).toString().padStart(8, '0').replace(/0{1,4}$/, '')
  return `${groupFormat.format(whole)}.${fraction.padEnd(4, '0')}`
}

/** Groups of 4 for reading; an EVM "0x" prefix stands alone: 0x db94 fd82 … */
export function groupsOf4(value: string): string[] {
  if (/^0x/i.test(value)) return ['0x', ...(value.slice(2).match(/.{1,4}/g) ?? [])]
  return value.match(/.{1,4}/g) ?? []
}

/** Head and tail for a middle-truncated address; tail is empty when nothing is cut. The "0x" prefix doesn't count. */
export function shortenMiddle(value: string, keep = 8): { head: string; tail: string } {
  const prefix = /^0x/i.test(value) ? 2 : 0
  if (value.length - prefix <= keep * 2 + 3) return { head: value, tail: '' }
  return { head: value.slice(0, prefix + keep), tail: value.slice(-keep) }
}
