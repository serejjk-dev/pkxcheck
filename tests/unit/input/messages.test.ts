import { describe, expect, it } from 'vitest'
import {
  HEX_64_HINT,
  SECRET_MESSAGE,
  duplicateMessage,
  lineErrorMessage,
  overLimitMessage,
  secretMessage,
} from '@/core/input/messages'
import type { InputErrorCode } from '@/core/input/parse'

const CODES: InputErrorCode[] = [
  'INVALID_CHECKSUM',
  'MIXED_CASE',
  'INVALID_ADDRESS',
  'UNSUPPORTED_ADDRESS',
  'TESTNET',
  'INVALID_PUBKEY',
  'XPUB',
  'UNRECOGNIZED',
]

describe('input messages', () => {
  it('uses the exact secret warning', () => {
    expect(SECRET_MESSAGE).toBe(
      'That looks like a private key or seed phrase. We cleared it. Never paste it into any website. If you pasted it elsewhere, move your funds.',
    )
    for (const kind of ['SEED_PHRASE', 'WIF', 'XPRV'] as const) expect(secretMessage(kind)).toBe(SECRET_MESSAGE)
  })

  it('points Taproot users to the bc1p address when 64 hex is blocked', () => {
    expect(secretMessage('HEX_64')).toBe(`${SECRET_MESSAGE} ${HEX_64_HINT}`)
    expect(HEX_64_HINT).toContain('bc1p')
  })

  it('names the line in every line error', () => {
    for (const code of CODES) expect(lineErrorMessage(7, code)).toMatch(/^Line 7: \S/)
  })

  it('never uses the words safe or secure', () => {
    const all = [SECRET_MESSAGE, HEX_64_HINT, ...CODES.map((c) => lineErrorMessage(1, c)), duplicateMessage(2, 1), overLimitMessage(3)]
    for (const text of all) expect(text).not.toMatch(/\b(safe|secure)/i)
  })
})
