// Status = color + shape + text, always together (DESIGN.md).
import type { Verdict } from '@/core/types'

export type { Verdict }

export const VERDICT_LABEL: Record<Verdict, string> = {
  EXPOSED_FUNDED: 'Key public · funds here',
  EXPOSED_EMPTY: 'Key public · empty',
  NOT_REVEALED: 'Not revealed on-chain',
  INCONCLUSIVE: 'Can’t tell',
  ERROR: 'Check failed',
}
export const EVM_EMPTY_LABEL = 'Key public · no native balance'

export const VERDICT_TONE: Record<Verdict, string> = {
  EXPOSED_FUNDED: 'text-exposed',
  EXPOSED_EMPTY: 'text-exposed',
  NOT_REVEALED: 'text-hidden',
  INCONCLUSIVE: 'text-muted',
  ERROR: 'text-error',
}

export function StatusGlyph({ verdict, className = '' }: { verdict: Verdict; className?: string }) {
  return (
    <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" className={`shrink-0 ${VERDICT_TONE[verdict]} ${className}`}>
      {verdict === 'EXPOSED_FUNDED' && <circle cx="7" cy="7" r="6" fill="currentColor" />}
      {verdict === 'EXPOSED_EMPTY' && (
        <>
          <circle cx="7" cy="7" r="5.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="7" cy="7" r="2" fill="currentColor" />
        </>
      )}
      {verdict === 'NOT_REVEALED' && <circle cx="7" cy="7" r="5.25" fill="none" stroke="currentColor" strokeWidth="1.5" />}
      {verdict === 'INCONCLUSIVE' && (
        <>
          <circle cx="7" cy="7" r="5.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M7 1.75a5.25 5.25 0 0 0 0 10.5z" fill="currentColor" />
        </>
      )}
      {verdict === 'ERROR' && (
        <>
          <rect x="1.75" y="1.75" width="10.5" height="10.5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M4.75 4.75l4.5 4.5M9.25 4.75l-4.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}

export function StatusMark({ verdict, label, glyph = true }: { verdict: Verdict; label?: string; glyph?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 ${VERDICT_TONE[verdict]}`}>
      {glyph && <StatusGlyph verdict={verdict} />}
      <span className="text-sm font-medium">{label ?? VERDICT_LABEL[verdict]}</span>
    </span>
  )
}
