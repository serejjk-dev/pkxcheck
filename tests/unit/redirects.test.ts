import { describe, expect, it } from 'vitest'
import { buildRedirectsFile } from '../../scripts/lib/redirects.ts'

const partner = (over: Partial<{ slug: string; url: string; enabled: boolean }> = {}) => ({
  slug: 'hw-wallet',
  url: 'https://vendor.example/shop?ref=pkx',
  label: 'Vendor',
  enabled: true,
  ...over,
})

describe('buildRedirectsFile', () => {
  it('writes one 302 line per enabled partner', () => {
    expect(buildRedirectsFile([partner(), partner({ slug: 'off', enabled: false })])).toBe(
      '/go/hw-wallet https://vendor.example/shop?ref=pkx 302\n',
    )
  })
  it('writes an empty file when no partner is enabled', () => {
    expect(buildRedirectsFile([])).toBe('')
  })
  it.each([
    partner({ slug: 'Bad Slug' }),
    partner({ slug: '../x' }),
    partner({ url: 'http://vendor.example' }),
    partner({ url: 'https://vendor.example/a b' }),
  ])('rejects unsafe entries', (p) => {
    expect(() => buildRedirectsFile([p])).toThrow()
  })
  it('rejects duplicate slugs', () => {
    expect(() => buildRedirectsFile([partner(), partner()])).toThrow(/duplicate/i)
  })
})

describe('buildSecurityTxt', () => {
  it('follows RFC 9116 with the configured domain and a one-year expiry', async () => {
    const { buildSecurityTxt } = await import('../../scripts/lib/redirects.ts')
    const txt = buildSecurityTxt({ domain: 'pkx.test', repoUrl: 'https://github.com/o/r' }, new Date('2026-12-08T10:00:00Z'))
    expect(txt).toBe(
      [
        'Contact: https://github.com/o/r/security/advisories/new',
        'Expires: 2027-12-08T10:00:00.000Z',
        'Preferred-Languages: en',
        'Canonical: https://pkx.test/.well-known/security.txt',
        'Policy: https://pkx.test/report',
        '',
      ].join('\n'),
    )
  })
})
