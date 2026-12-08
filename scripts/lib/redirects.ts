import type { PartnerLink } from '../../src/config/monetization.config.ts'

/** Builds Cloudflare _redirects lines for /go/* partner links (302, static). */
export function buildRedirectsFile(partners: readonly PartnerLink[]): string {
  const seen = new Set<string>()
  const lines: string[] = []
  for (const p of partners) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) throw new Error(`Partner slug "${p.slug}" is not url-safe`)
    if (seen.has(p.slug)) throw new Error(`Duplicate partner slug "${p.slug}"`)
    seen.add(p.slug)
    if (!p.enabled) continue
    if (!/^https:\/\/\S+$/.test(p.url) || new URL(p.url).protocol !== 'https:') {
      throw new Error(`Partner "${p.slug}" URL must be https without spaces`)
    }
    lines.push(`/go/${p.slug} ${p.url} 302`)
  }
  return lines.map((l) => `${l}\n`).join('')
}

/**
 * RFC 9116 security.txt, from src/config/site.ts so the domain lives in one place.
 * Expires one year after the build: a stale file is worse than none.
 */
export function buildSecurityTxt(site: { domain: string; repoUrl: string }, now: Date = new Date()): string {
  const expires = new Date(now.getTime() + 365 * 24 * 3600 * 1000)
  return [
    `Contact: ${site.repoUrl}/security/advisories/new`,
    `Expires: ${expires.toISOString().replace(/\.\d{3}Z$/, '.000Z')}`,
    'Preferred-Languages: en',
    `Canonical: https://${site.domain}/.well-known/security.txt`,
    `Policy: https://${site.domain}/report`,
    '',
  ].join('\n')
}
