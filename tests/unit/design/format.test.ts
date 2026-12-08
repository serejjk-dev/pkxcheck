import { describe, expect, it } from 'vitest'
import { formatBtc, groupsOf4, shortenMiddle } from '@/ui/format'

describe('formatBtc', () => {
  it.each([
    [42_100_000n, '0.4210'],
    [0n, '0.0000'],
    [1n, '0.00000001'],
    [12_345n, '0.00012345'],
    [100_000_000n, '1.0000'],
    [2_100_000_000_000_000n, '21,000,000.0000'],
    [123_456_789n, '1.23456789'],
  ])('%s sat → %s', (sats, text) => {
    expect(formatBtc(sats)).toBe(text)
  })

  it('rejects negative amounts', () => {
    expect(() => formatBtc(-1n)).toThrow()
  })
})

describe('groupsOf4', () => {
  it('splits into groups of 4 from the start', () => {
    expect(groupsOf4('bc1qar0srrr7xf')).toEqual(['bc1q', 'ar0s', 'rrr7', 'xf'])
  })
})

describe('shortenMiddle', () => {
  it('keeps the first and last 8 characters', () => {
    expect(shortenMiddle('bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq')).toEqual({ head: 'bc1qar0s', tail: 'zzwf5mdq' })
  })
  it('leaves short values whole', () => {
    expect(shortenMiddle('1234567890123456789')).toEqual({ head: '1234567890123456789', tail: '' })
  })
})

describe('EVM addresses', () => {
  const a = '0xdb94fd829ad7f37fcd8efb3464b1fe8779e3c623'
  it('keeps 0x as its own group', () => {
    expect(groupsOf4(a).slice(0, 3)).toEqual(['0x', 'db94', 'fd82'])
    expect(groupsOf4(a)).toHaveLength(11)
  })
  it('shortens after the prefix', () => {
    expect(shortenMiddle(a, 4)).toEqual({ head: '0xdb94', tail: 'c623' })
  })
})
