// What the share card may show (DESIGN.md "Share card"): counts, key-layer states, domain, date.
// Built from verdicts only, so addresses, balances, keys and txids can't reach the image.

import type { Verdict } from '@/core/types'
import { SITE } from '@/config/site'
import type { EntryView } from '@/features/check/model'

export type KeyState = 'revealed' | 'hidden' | 'unknown'

export interface ShareSummary {
  readonly checked: number
  /** Key public: funds or not (funds are not shown). */
  readonly exposed: number
  /** One per checked address, key-public first. Order carries no input information. */
  readonly keys: readonly KeyState[]
  /** e.g. "8 December 2026", in UTC so the card doesn't reveal a time zone. */
  readonly date: string
  readonly domain: string
  readonly example: boolean
}

const KEY_STATE: Readonly<Record<Verdict, KeyState>> = {
  EXPOSED_FUNDED: 'revealed',
  EXPOSED_EMPTY: 'revealed',
  NOT_REVEALED: 'hidden',
  INCONCLUSIVE: 'unknown',
  ERROR: 'unknown',
}

const ORDER: Readonly<Record<KeyState, number>> = { revealed: 0, unknown: 1, hidden: 2 }

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** null until every check has finished. */
export function shareSummary(views: readonly EntryView[], example: boolean, now: Date = new Date()): ShareSummary | null {
  if (views.length === 0 || views.some((v) => v.run.status !== 'done')) return null
  const keys = views
    .map((v) => (v.run.status === 'done' ? KEY_STATE[v.run.check.result.verdict] : 'unknown'))
    .sort((a, b) => ORDER[a] - ORDER[b])
  return {
    checked: keys.length,
    exposed: keys.filter((k) => k === 'revealed').length,
    keys,
    date: DATE.format(now),
    domain: SITE.domain,
    example,
  }
}

export function headline(s: Pick<ShareSummary, 'checked' | 'exposed'>): { big: string; rest: string } {
  return {
    big: `${s.exposed} of ${s.checked}`,
    rest: `${s.checked === 1 ? 'address has' : 'addresses have'} a public key on-chain`,
  }
}

/** Text for the X intent: counts and the site only. */
export function postText(s: ShareSummary): string {
  const h = headline(s)
  return `I checked my addresses with PKX: ${h.big} ${h.rest}. Check yours: https://${s.domain}`
}

export function postUrl(s: ShareSummary): string {
  return `https://x.com/intent/post?text=${encodeURIComponent(postText(s))}`
}
