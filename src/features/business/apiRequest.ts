// API access request: the form on /business builds an email; the site sends nothing itself.
// No free-text "notes" field: the secret detector reads 12+ words as a seed phrase, so details
// go into the email the person edits in their own mail app.

export const USE_CASES = ['Wallet', 'Exchange', 'Custody or treasury', 'Security research', 'Other'] as const
export const NETWORKS = ['Bitcoin', 'EVM networks'] as const
export const VOLUMES = ['Under 1,000', '1,000 to 10,000', '10,000 to 100,000', 'Over 100,000'] as const

export type UseCase = (typeof USE_CASES)[number]
export type Network = (typeof NETWORKS)[number]
export type Volume = (typeof VOLUMES)[number]

export interface ApiRequest {
  company: string
  website: string
  useCase: UseCase | ''
  networks: readonly Network[]
  volume: Volume | ''
}

export type RequestField = 'company' | 'useCase' | 'networks' | 'volume'

export const EMPTY_REQUEST: ApiRequest = { company: '', website: '', useCase: '', networks: [], volume: '' }

/** Missing required fields, in form order (the first one gets focus). */
export function validateRequest(r: ApiRequest): RequestField[] {
  const missing: RequestField[] = []
  if (!r.company.trim()) missing.push('company')
  if (!r.useCase) missing.push('useCase')
  if (r.networks.length === 0) missing.push('networks')
  if (!r.volume) missing.push('volume')
  return missing
}

export function mailSubject(r: ApiRequest): string {
  return `API early access: ${r.company.trim()}`
}

const CRLF = '\r\n'

export function mailBody(r: ApiRequest): string {
  const networks = NETWORKS.filter((n) => r.networks.includes(n)).join(', ')
  return [
    `Company: ${r.company.trim()}`,
    `Website: ${r.website.trim() || 'not given'}`,
    `Use: ${r.useCase}`,
    `Networks: ${networks}`,
    `Addresses per month: ${r.volume}`,
    '',
    'What you want to check, and anything else:',
    '',
    '',
    'Please don’t include addresses or keys.',
  ].join(CRLF)
}

/** RFC 6068 mailto: percent-encoded, spaces as %20 and line breaks as %0D%0A. */
export function mailtoHref(to: string, r: ApiRequest): string {
  return `mailto:${to}?subject=${encodeURIComponent(mailSubject(r))}&body=${encodeURIComponent(mailBody(r))}`
}

/** Plain text for the "Copy the message" fallback when no mail app opens. */
export function mailText(to: string, r: ApiRequest): string {
  return [`To: ${to}`, `Subject: ${mailSubject(r)}`, '', mailBody(r)].join('\n').replaceAll('\r\n', '\n')
}
