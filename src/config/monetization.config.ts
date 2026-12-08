// All partner links, sponsor slots and block flags live here.
// A disabled block is not rendered. A disabled partner gets no /go/* redirect.
// Money never changes a verdict or an action plan.

export interface PartnerLink {
  /** Path segment for /go/<slug>: lowercase letters, digits, dashes. */
  readonly slug: string
  /** Final https URL, including the affiliate parameters. */
  readonly url: string
  /** Visible label; the UI always marks it as an affiliate link. */
  readonly label: string
  readonly enabled: boolean
}

/**
 * Dummy value, to be replaced: only 1s (with 0x for EVM). Never shown while donations are off,
 * and a release build (PKX_RELEASE=1) fails while an enabled value is still one.
 */
export function isPlaceholder(value: string): boolean {
  return /^(0x)?1+$/.test(value)
}

export interface DonationTargets {
  readonly btc: string
  /** Lightning address (user@domain). */
  readonly lightning: string
  /** One EVM address, same on every network. */
  readonly evm: string
}

export interface MonetizationConfig {
  /** Shown on /support, which is built only when blocks.donations is true. */
  readonly donations: DonationTargets
  /** /business contact for API, widget and report requests. */
  readonly businessEmail: string
  readonly partners: readonly PartnerLink[]
  readonly blocks: {
    /** Recommendation slot below the action plan. Never inside a verdict or on the share card. */
    readonly recommendations: boolean
    readonly sponsor: boolean
    /** Off: /support isn't built or linked, and donation targets aren't needed for a release. */
    readonly donations: boolean
  }
}

// Donation targets are dummy 1s until real ones are set; donations are off meanwhile.
export const monetization: MonetizationConfig = {
  donations: {
    btc: '1111111111111111111111111111111111',
    lightning: '1111111111',
    evm: '0x1111111111111111111111111111111111111111',
  },
  businessEmail: 'business@pkxcheck.com',
  partners: [],
  blocks: { recommendations: false, sponsor: false, donations: false },
}

/** Config values that still hold a placeholder, by name. Empty when ready for release. */
export function placeholdersIn(config: MonetizationConfig): string[] {
  const donations: [string, string][] = config.blocks.donations
    ? [
        ['donations.btc', config.donations.btc],
        ['donations.lightning', config.donations.lightning],
        ['donations.evm', config.donations.evm],
      ]
    : []
  const values: [string, string][] = [
    ...donations,
    ['businessEmail', config.businessEmail],
    ...config.partners.map((p): [string, string] => [`partners.${p.slug}`, p.url]),
  ]
  return values.filter(([, v]) => isPlaceholder(v)).map(([k]) => k)
}
