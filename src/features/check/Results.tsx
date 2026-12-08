'use client'
import { useEffect, useMemo, useState } from 'react'
import { EVM_NETWORKS } from '@/core/evm/chains'
import { Button } from '@/ui/Button'
import { StatusGlyph, StatusMark } from '@/ui/StatusMark'
import { groupsOf4, shortenMiddle } from '@/ui/format'
import { AccordionItem, AccordionRoot } from '@/ui/primitives/Accordion'
import { ShareDialog } from '@/features/share/ShareDialog'
import { shareSummary } from '@/features/share/summary'
import { canRetry, chainLabel, entryValue, rowAmount, summaryText, type EntryView } from './model'
import { ResultDetails, verdictLabel } from './ResultDetails'

function Short({ value }: { value: string }) {
  const { head, tail } = shortenMiddle(value, 4)
  return (
    <span className="groups font-mono" translate="no">
      {groupsOf4(head).map((g, i) => (
        <span key={i}>{g}</span>
      ))}
      {tail && <span aria-hidden="true">…</span>}
      {tail && <span>{tail}</span>}
    </span>
  )
}

/** Static, muted placeholder: no spinner, the reveal stays the only animation. */
function PendingGlyph() {
  return (
    <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" className="shrink-0 text-muted">
      <circle cx="7" cy="7" r="5.25" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 2.6" />
    </svg>
  )
}

function RowSummary({ view }: { view: EntryView }) {
  const done = view.run.status === 'done' ? view.run : null
  const amount = done ? rowAmount(done.check) : null
  const label = verdictLabel(view)
  const netsDone = view.run.status === 'running' ? Object.keys(view.run.networks).length : 0
  return (
    <span className="grid grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5">
      {done ? <StatusGlyph verdict={done.check.result.verdict} /> : <PendingGlyph />}
      <span className="min-w-0 truncate">
        <Short value={entryValue(view.entry)} />
      </span>
      <span className="text-right font-mono text-sm whitespace-nowrap">{amount ?? ''}</span>
      <span className="col-start-2 col-end-4 flex flex-wrap items-baseline justify-between gap-x-3">
        {done ? (
          <StatusMark glyph={false} verdict={done.check.result.verdict} {...(label ? { label } : {})} />
        ) : (
          <span className="text-sm text-muted">
            Checking…{view.entry.kind === 'evm-address' ? ` ${netsDone} of ${EVM_NETWORKS.length} networks` : ''}
          </span>
        )}
        <span className="text-sm text-muted">{chainLabel(view.entry)}</span>
      </span>
    </span>
  )
}

export function Results({
  views,
  example,
  running,
  onRetry,
  onRetryFailed,
}: {
  views: readonly EntryView[]
  example: boolean
  running: boolean
  onRetry: (id: string) => void
  onRetryFailed: () => void
}) {
  // Wide screens: undefined = first row, null = closed with Esc. Narrow: open accordion item.
  const [selected, setSelected] = useState<string | null | undefined>(undefined)
  const [open, setOpen] = useState<string | undefined>(undefined)
  // Rows whose reveal already played; reopening them shows the key without animating again.
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set())

  const first = views[0]
  const defaultOpen = first && (views.length === 1 || (first.run.status === 'done' && first.run.check.result.verdict === 'EXPOSED_FUNDED')) ? first.id : ''
  const openId = open ?? defaultOpen
  const current = selected === null ? null : (views.find((v) => v.id === selected) ?? first ?? null)

  const markSeen = (id: string | undefined | null) => {
    if (id) setSeen((s) => (s.has(id) ? s : new Set(s).add(id)))
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Esc in an open dialog closes the dialog only.
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return
      setSelected(null)
      setOpen('')
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const retryable = !running && views.some(canRetry)
  const share = useMemo(() => shareSummary(views, example), [views, example])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-base font-medium" aria-live="polite">
          {summaryText(views)}
        </p>
        <div className="flex items-center gap-3">
          {example && <span className="rounded-sm border border-line px-1.5 text-sm text-muted">Example data</span>}
          {retryable && <Button onClick={onRetryFailed}>Retry failed checks</Button>}
          {share && <ShareDialog summary={share} />}
        </div>
      </div>

      {/* Narrow screens: accordion, details inline. */}
      <AccordionRoot
        type="single"
        collapsible
        value={openId}
        onValueChange={(v) => {
          markSeen(openId)
          setOpen(v)
        }}
        className="rounded-md border border-line bg-surface px-4 lg:hidden"
      >
        {views.map((v) => (
          <AccordionItem key={v.id} value={v.id} header={<RowSummary view={v} />}>
            <ResultDetails view={v} example={example} instantReveal={seen.has(v.id)} onRetry={() => onRetry(v.id)} />
          </AccordionItem>
        ))}
      </AccordionRoot>

      {/* Wide screens: list left, details right. */}
      <div className="hidden gap-6 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <ul aria-label="Checked addresses" className="self-start rounded-md border border-line bg-surface">
          {views.map((v) => (
            <li key={v.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                aria-current={v.id === current?.id ? 'true' : undefined}
                onClick={() => {
                  markSeen(current?.id)
                  setSelected(v.id)
                }}
                className="w-full px-4 py-3 text-left hover:bg-bg aria-[current=true]:bg-bg"
              >
                <RowSummary view={v} />
              </button>
            </li>
          ))}
        </ul>
        <section aria-label="Details" className="self-start rounded-md border border-line bg-surface p-5">
          {current ? (
            <ResultDetails
              key={current.id}
              view={current}
              example={example}
              instantReveal={seen.has(current.id)}
              onRetry={() => onRetry(current.id)}
            />
          ) : (
            <p className="text-sm text-muted">Select an address to see its details.</p>
          )}
        </section>
      </div>
    </div>
  )
}
