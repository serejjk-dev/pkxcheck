// Product copy for input results (English; verb + object, short, no scare words; see DESIGN.md).
import type { SecretKind } from './detectSecret'
import { MAX_ENTRIES } from './limits'
import type { InputErrorCode } from './parse'

/** Fixed wording, tested verbatim in tests/unit/input/messages.test.ts. */
export const SECRET_MESSAGE =
  'That looks like a private key or seed phrase. We cleared it. Never paste it into any website. If you pasted it elsewhere, move your funds.'

/** 64 hex can also be an x-only Taproot key; those are blocked too (owner decision). */
export const HEX_64_HINT = 'If this was a Taproot public key, paste its bc1p address instead.'

export function secretMessage(kind: SecretKind): string {
  return kind === 'HEX_64' ? `${SECRET_MESSAGE} ${HEX_64_HINT}` : SECRET_MESSAGE
}

export const XPUB_MESSAGE =
  'This is an extended public key (xpub). It reveals every address in your wallet, so we don’t accept it. Paste single addresses instead.'

const LINE_MESSAGES: Record<InputErrorCode, string> = {
  INVALID_CHECKSUM: 'The checksum doesn’t match. Check for a typo.',
  MIXED_CASE: 'This address mixes upper and lower case. Use one case.',
  INVALID_ADDRESS: 'This isn’t a valid Bitcoin address.',
  UNSUPPORTED_ADDRESS: 'We can’t check this address type yet.',
  TESTNET: 'Testnet addresses aren’t supported. Use a mainnet address.',
  INVALID_PUBKEY: 'This isn’t a valid public key. Use 66 (compressed) or 130 (uncompressed) hex characters.',
  XPUB: XPUB_MESSAGE,
  UNRECOGNIZED: 'This isn’t a Bitcoin or EVM address.',
}

/** Without the line number, for lists that already show it. */
export function lineErrorText(code: InputErrorCode): string {
  return LINE_MESSAGES[code]
}

export function lineErrorMessage(line: number, code: InputErrorCode): string {
  return `Line ${line}: ${LINE_MESSAGES[code]}`
}

export function duplicateMessage(line: number, firstLine: number): string {
  return `Line ${line} repeats line ${firstLine}. We check it once.`
}

export function overLimitMessage(dropped: number): string {
  return `You can check up to ${MAX_ENTRIES} addresses at a time. We kept the first ${MAX_ENTRIES} and skipped ${dropped}.`
}
