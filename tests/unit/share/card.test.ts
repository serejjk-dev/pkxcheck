import { describe, expect, it } from 'vitest'
import { evaluateBtc } from '@/core/btc/evaluate'
import { addressTargets, keyTargets } from '@/core/btc/classify'
import type { Verdict } from '@/core/types'
import type { EntryView } from '@/features/check/model'
import { drawShareCard, CARD_H, CARD_W, type CardContext } from '@/features/share/card'
import { headline, postText, postUrl, shareSummary } from '@/features/share/summary'
import { hex, pubkey } from '../../fixtures/btc'

const K = hex(pubkey(11))
const wpkh = keyTargets(K).find((t) => t.type === 'p2wpkh')!
const TXID = 'c'.repeat(64)

/** A funded, exposed result carrying an address, a key, a txid and a balance: none may reach the card. */
function view(id: string, verdict: Verdict): EntryView {
  const result = evaluateBtc(
    addressTargets('p2wpkh', wpkh.address!).map((t, i) => ({
      target: t,
      stats: { ok: true as const, stats: { fundedCount: 1, spentCount: i === 0 ? 1 : 0, balance: 123_456_789n } },
      ...(i === 0 ? { proof: { status: 'found' as const, proof: { txid: TXID, reveal: { kind: 'key' as const, pubkey: K } } } } : {}),
    })),
  )
  return {
    id,
    entry: { kind: 'btc-address', type: 'p2wpkh', address: wpkh.address!, line: 1 },
    run: { status: 'done', check: { chain: 'btc', result: { ...result, verdict } } },
  }
}

const SECRETS = [wpkh.address!, K, TXID, '123456789', '1.2345', '1.23456789']

function recorder() {
  const texts: string[] = []
  const ctx: CardContext = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textBaseline: 'alphabetic',
    fillRect: () => {},
    fillText: (t) => void texts.push(t),
    measureText: (t) => ({ width: t.length * 20 }),
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    rect: () => {},
    clip: () => {},
    moveTo: () => {},
    lineTo: () => {},
    stroke: () => {},
  }
  return { ctx, texts }
}

const views = [view('1', 'EXPOSED_FUNDED'), view('2', 'NOT_REVEALED'), view('3', 'INCONCLUSIVE'), view('4', 'EXPOSED_EMPTY')]
const fixed = new Date('2026-12-08T23:30:00Z')

describe('shareSummary', () => {
  it('waits for every check', () => {
    const running: EntryView = { ...views[0]!, run: { status: 'running', networks: {} } }
    expect(shareSummary([running, views[1]!], false)).toBeNull()
    expect(shareSummary([], false)).toBeNull()
  })

  it('keeps counts and key states only, key-public first, UTC date', () => {
    const s = shareSummary(views, false, fixed)!
    expect(s).toEqual({
      checked: 4,
      exposed: 2,
      keys: ['revealed', 'revealed', 'unknown', 'hidden'],
      date: '8 December 2026',
      domain: 'pkxcheck.com',
      example: false,
    })
    const json = JSON.stringify(s)
    for (const secret of SECRETS) expect(json).not.toContain(secret)
  })
})

describe('drawShareCard', () => {
  it('writes only the allowed text: no address, key, txid or amount', () => {
    const s = shareSummary(views, false, fixed)!
    const { ctx, texts } = recorder()
    drawShareCard(ctx, s, { sans: 'sans-serif', mono: 'monospace' })
    const h = headline(s)
    const allowed = new Set(['PKX', h.big, 'Key public', 'Not revealed', 'Can’t tell', 'pkxcheck.com', '8 December 2026'])
    for (const t of texts) {
      const ok = allowed.has(t) || h.rest.includes(t)
      expect(ok, `unexpected text on card: ${t}`).toBe(true)
      for (const secret of SECRETS) expect(t).not.toContain(secret)
    }
    expect(texts).toContain('2 of 4')
  })

  it('marks example data', () => {
    const { ctx, texts } = recorder()
    drawShareCard(ctx, shareSummary(views, true, fixed)!, { sans: 'a', mono: 'b' })
    expect(texts).toContain('8 December 2026 · Example data')
  })

  it('is 1600×900', () => {
    expect([CARD_W, CARD_H]).toEqual([1600, 900])
  })
})

describe('post on X', () => {
  it('is text only: counts and the site, no address', () => {
    const s = shareSummary(views, false, fixed)!
    expect(postText(s)).toBe('I checked my addresses with PKX: 2 of 4 addresses have a public key on-chain. Check yours: https://pkxcheck.com')
    const url = new URL(postUrl(s))
    expect(url.origin + url.pathname).toBe('https://x.com/intent/post')
    expect([...url.searchParams.keys()]).toEqual(['text'])
    for (const secret of SECRETS) expect(decodeURIComponent(postUrl(s))).not.toContain(secret)
  })

  it('reads well for one address', () => {
    expect(headline({ checked: 1, exposed: 0 })).toEqual({ big: '0 of 1', rest: 'address has a public key on-chain' })
  })
})
