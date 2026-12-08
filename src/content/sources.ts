// Primary sources cited on /learn and /method. Each one was opened and read on LAST_REVIEWED;
// the note says what we took from it. Change the date when the pages are reviewed again.

export const LAST_REVIEWED = '2026-12-08'

export interface Source {
  readonly title: string
  readonly publisher: string
  readonly url: string
  /** What the page relies on this source for. */
  readonly note: string
}

export const SOURCES = {
  jointStatement: {
    title: 'Joint Statement on Recent Advances in Cryptographic and Cybersecurity Capabilities (2 December 2026)',
    publisher: 'ONCD, NSA and CISA',
    url: 'https://www.whitehouse.gov/wp-content/uploads/2026/12/Encryption-Statement.pdf',
    note: 'AI companies disclosed discoveries affecting some cryptography in use; assessed as no immediate and widespread threat; no algorithm named.',
  },
  nistIr8547: {
    title: 'NIST IR 8547: Transition to Post-Quantum Cryptography Standards (October 2026)',
    publisher: 'NIST',
    url: 'https://csrc.nist.gov/pubs/ir/8547/final',
    note: 'NIST’s plan for moving from quantum-vulnerable algorithms to post-quantum signatures and key establishment.',
  },
  shor: {
    title: 'Polynomial-Time Algorithms for Prime Factorization and Discrete Logarithms on a Quantum Computer',
    publisher: 'Peter W. Shor, arXiv:quant-ph/9508027',
    url: 'https://arxiv.org/abs/quant-ph/9508027',
    note: 'A quantum computer can solve discrete logarithms, the problem behind elliptic-curve keys.',
  },
  bip360: {
    title: 'BIP-360: Pay-to-Merkle-Root (P2MR)',
    publisher: 'bitcoin/bips',
    url: 'https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki',
    note: 'Status Draft. Defines long and short exposure attacks; lists which output types expose keys at rest.',
  },
  bip16: {
    title: 'BIP-16: Pay to Script Hash',
    publisher: 'bitcoin/bips',
    url: 'https://github.com/bitcoin/bips/blob/master/bip-0016.mediawiki',
    note: 'A P2SH spend carries the serialized redeem script.',
  },
  bip141: {
    title: 'BIP-141: Segregated Witness',
    publisher: 'bitcoin/bips',
    url: 'https://github.com/bitcoin/bips/blob/master/bip-0141.mediawiki',
    note: 'P2WPKH spends carry <signature> <pubkey>; P2WSH spends carry the witness script.',
  },
  bip341: {
    title: 'BIP-341: Taproot',
    publisher: 'bitcoin/bips',
    url: 'https://github.com/bitcoin/bips/blob/master/bip-0341.mediawiki',
    note: 'The witness program of a Taproot output is the 32-byte output key.',
  },
  bip86: {
    title: 'BIP-86: Key Derivation for Single Key P2TR Outputs',
    publisher: 'bitcoin/bips',
    url: 'https://github.com/bitcoin/bips/blob/master/bip-0086.mediawiki',
    note: 'How a wallet turns one public key into a key-path-only Taproot output.',
  },
  yellowPaper: {
    title: 'Ethereum Yellow Paper, Appendix F: Signing Transactions',
    publisher: 'ethereum/yellowpaper',
    url: 'https://ethereum.github.io/yellowpaper/paper.pdf',
    note: 'The sender’s public key is recovered from a transaction’s signature (ECDSARECOVER).',
  },
  eip7702: {
    title: 'EIP-7702: Set Code for EOAs',
    publisher: 'ethereum/EIPs',
    url: 'https://eips.ethereum.org/EIPS/eip-7702',
    note: 'A signed authorization sets the account’s code to 0xef0100 || address.',
  },
  eip161: {
    title: 'EIP-161: State trie clearing',
    publisher: 'ethereum/EIPs',
    url: 'https://eips.ethereum.org/EIPS/eip-161',
    note: 'Contracts start at nonce 1, so a contract’s nonce says nothing about a key.',
  },
} as const satisfies Record<string, Source>

export type SourceId = keyof typeof SOURCES

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export function formatReviewed(iso: string = LAST_REVIEWED): string {
  return DATE.format(new Date(`${iso}T00:00:00Z`))
}
