import type { ReactNode } from 'react'

type Tone = 'neutral' | 'error' | 'exposed'

const TONE: Record<Tone, string> = {
  neutral: 'border-line',
  error: 'border-error',
  exposed: 'border-exposed',
}

// Inline message under the input or inside a result. Never a full-screen alarm.
export function Notice({
  tone = 'neutral',
  title,
  children,
  action,
  role = 'status',
}: {
  tone?: Tone
  title: string
  children?: ReactNode
  action?: ReactNode
  role?: 'status' | 'alert'
}) {
  return (
    <div role={role} className={`flex flex-col gap-3 rounded-sm border-l-2 bg-surface px-4 py-3 sm:flex-row sm:items-start sm:justify-between ${TONE[tone]}`}>
      <div className="flex min-w-0 flex-col gap-1">
        <p className={`text-base ${children ? 'font-medium ' : ''}${tone === 'error' ? 'text-error' : tone === 'exposed' ? 'text-exposed' : 'text-text'}`}>{title}</p>
        {children && <div className="text-sm text-muted">{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
