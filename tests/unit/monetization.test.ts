import { describe, expect, it } from 'vitest'
import { isPlaceholder, monetization, placeholdersIn, type MonetizationConfig } from '@/config/monetization.config'

describe('monetization config', () => {
  it('donations are off and the business email is set, so a release build passes', () => {
    expect(monetization.blocks.donations).toBe(false)
    expect(monetization.businessEmail).toBe('business@pkxcheck.com')
    expect(placeholdersIn(monetization)).toEqual([])
  })

  it('turning donations on with the dummy targets fails a release', () => {
    const on: MonetizationConfig = { ...monetization, blocks: { ...monetization.blocks, donations: true } }
    expect(placeholdersIn(on)).toEqual(['donations.btc', 'donations.lightning', 'donations.evm'])
    const real: MonetizationConfig = { ...on, donations: { btc: 'bc1qabc', lightning: 'pay@pkx.test', evm: '0xabc' } }
    expect(placeholdersIn(real)).toEqual([])
  })

  it('treats only all-1 values as dummies', () => {
    for (const v of [monetization.donations.btc, monetization.donations.lightning, monetization.donations.evm]) {
      expect(isPlaceholder(v)).toBe(true)
    }
    expect(isPlaceholder('business@pkxcheck.com')).toBe(false)
    expect(isPlaceholder('0xabc1')).toBe(false)
  })
})
