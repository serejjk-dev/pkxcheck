import type { ReactNode } from 'react'
import { lineErrorText, overLimitMessage } from '@/core/input/messages'
import type { ParseResult } from '@/core/input/parse'
import { Notice } from '@/ui/Notice'
import { chipLabel } from './model'

/** Type chip per line as you type, plus line-numbered problems and duplicates. */
export function DetectedLines({ parsed }: { parsed: ParseResult }) {
  if (parsed.status !== 'ok') return null
  type Item = { line: number; order: number; node: ReactNode }
  const items: Item[] = [
    ...parsed.entries.map((e) => ({
      line: e.line,
      order: 0,
      node: <span className="rounded-sm border border-line px-1.5 text-text">{chipLabel(e)}</span>,
    })),
    ...parsed.errors.map((e) => ({ line: e.line, order: 1, node: <span className="text-error">{lineErrorText(e.code)}</span> })),
    ...parsed.duplicates.map((d) => ({
      line: d.line,
      order: 2,
      node: <span className="text-muted">Repeats line {d.firstLine}. We check it once.</span>,
    })),
  ].sort((a, b) => a.line - b.line || a.order - b.order)

  return (
    <div className="flex flex-col gap-3">
      <ul aria-label="Detected lines" className="flex flex-col gap-1 text-sm">
        {items.map((it, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="w-6 shrink-0 text-right font-mono text-muted">
              <span className="sr-only">Line </span>
              {it.line}
            </span>
            {it.node}
          </li>
        ))}
      </ul>
      {parsed.overLimit > 0 && <Notice title="Only the first 20 addresses are checked.">{overLimitMessage(parsed.overLimit)}</Notice>}
    </div>
  )
}
