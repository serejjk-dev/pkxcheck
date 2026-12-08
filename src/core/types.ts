// Shared result types. Pure, no React or DOM.

/** Statuses, as listed on /method. A network failure never becomes NOT_REVEALED. */
export type Verdict = 'EXPOSED_FUNDED' | 'EXPOSED_EMPTY' | 'NOT_REVEALED' | 'INCONCLUSIVE' | 'ERROR'

/**
 * Why a request to a public API failed. Carries no URL, address or response text.
 * offline: the browser reports no connection. network: the request failed for another reason
 * (DNS, TLS, CORS, connection reset).
 */
export type FailureReason = 'rate-limited' | 'offline' | 'network' | 'timeout' | 'http' | 'invalid-response'
