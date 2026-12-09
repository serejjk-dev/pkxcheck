import { describe, expect, it } from 'vitest'
import { EMPTY_REQUEST, mailBody, mailSubject, mailtoHref, validateRequest, type ApiRequest } from '@/features/business/apiRequest'

const FILLED: ApiRequest = {
  company: '  Example Wallet  ',
  website: 'https://wallet.example',
  useCase: 'Wallet',
  networks: ['Bitcoin', 'EVM networks'],
  volume: '1,000 to 10,000',
}

describe('validateRequest', () => {
  it('lists every missing required field, in form order', () => {
    expect(validateRequest(EMPTY_REQUEST)).toEqual(['company', 'useCase', 'networks', 'volume'])
  })

  it('treats a blank company name as missing', () => {
    expect(validateRequest({ ...FILLED, company: '   ' })).toEqual(['company'])
  })

  it('accepts a complete request without a website', () => {
    expect(validateRequest({ ...FILLED, website: '' })).toEqual([])
  })
})

describe('mail text', () => {
  it('puts the trimmed company in the subject', () => {
    expect(mailSubject(FILLED)).toBe('API early access: Example Wallet')
  })

  it('lists the answers one per line, networks in a fixed order', () => {
    const body = mailBody({ ...FILLED, networks: ['EVM networks', 'Bitcoin'] })
    expect(body.split('\r\n').slice(0, 5)).toEqual([
      'Company: Example Wallet',
      'Website: https://wallet.example',
      'Use: Wallet',
      'Networks: Bitcoin, EVM networks',
      'Addresses per month: 1,000 to 10,000',
    ])
  })

  it('says when no website was given', () => {
    expect(mailBody({ ...FILLED, website: ' ' })).toContain('Website: not given')
  })

  it('asks for details but warns against addresses and keys', () => {
    const body = mailBody(FILLED)
    expect(body).toContain('What you want to check, and anything else:')
    expect(body).toContain('Please don’t include addresses or keys.')
  })
})

describe('mailtoHref', () => {
  it('addresses the mail and encodes subject and body (RFC 6068)', () => {
    const href = mailtoHref('business@pkxcheck.com', FILLED)
    expect(href.startsWith('mailto:business@pkxcheck.com?subject=')).toBe(true)
    const url = new URL(href)
    expect(url.searchParams.get('subject')).toBe(mailSubject(FILLED))
    expect(url.searchParams.get('body')).toBe(mailBody(FILLED))
    // Spaces as %20, not "+": some mail apps show "+" literally.
    expect(href).not.toContain('+')
    expect(href).toContain('%0D%0A')
  })
})
