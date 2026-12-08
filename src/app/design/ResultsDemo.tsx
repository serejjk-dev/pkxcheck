'use client'
import { useState, type ReactNode } from 'react'
import { AccordionItem, AccordionRoot } from '@/ui/primitives/Accordion'
import { StatusGlyph, StatusMark, type Verdict } from '@/ui/StatusMark'
import { groupsOf4, shortenMiddle } from '@/ui/format'

export interface DemoRow {
  id: string
  verdict: Verdict
  label?: string
  address: string
  chain: string
  amount?: string
  details: ReactNode
}

function Short({ value }: { value: string }) {
  const { head, tail } = shortenMiddle(value, 4)
  return (
    <span className="groups font-mono" translate="no">
      {groupsOf4(head).map((g, i) => <span key={i}>{g}</span>)}
      {tail && <span aria-hidden="true">…</span>}
      {tail && <span>{tail}</span>}
    </span>
  )
}

function RowSummary({ row }: { row: DemoRow }) {
  return (
    <span className="grid grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5">
      <StatusGlyph verdict={row.verdict} />
      <span className="flex min-w-0 items-baseline gap-3">
        <Short value={row.address} />
        <span className="text-sm text-muted">{row.chain}</span>
      </span>
      <span className="text-right font-mono text-sm">{row.amount ?? ''}</span>
      <span className="col-start-2 col-end-4">
        <StatusMark glyph={false} verdict={row.verdict} {...(row.label ? { label: row.label } : {})} />
      </span>
    </span>
  )
}

export function ResultsDemo({ rows, summary }: { rows: readonly DemoRow[]; summary: string }) {
  const [selected, setSelected] = useState(rows[0]?.id ?? '')
  const current = rows.find((r) => r.id === selected)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-base font-medium" aria-live="polite">{summary}</p>
        <span className="rounded-sm border border-line px-1.5 text-sm text-muted">Example data</span>
      </div>
      {/* Narrow screens: accordion, details inline. */}
      <AccordionRoot type="single" collapsible className="rounded-md border border-line bg-surface px-4 lg:hidden">
        {rows.map((row) => (
          <AccordionItem key={row.id} value={row.id} header={<RowSummary row={row} />}>
            {row.details}
          </AccordionItem>
        ))}
      </AccordionRoot>
      {/* Wide screens: list left, details right. */}
      <div className="hidden gap-6 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <ul className="self-start rounded-md border border-line bg-surface">
          {rows.map((row) => (
            <li key={row.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                aria-current={row.id === selected ? 'true' : undefined}
                onClick={() => setSelected(row.id)}
                className="w-full px-4 py-3 text-left hover:bg-bg aria-[current=true]:bg-bg"
              >
                <RowSummary row={row} />
              </button>
            </li>
          ))}
        </ul>
        <section aria-label="Details" className="rounded-md border border-line bg-surface p-5">
          {current?.details}
        </section>
      </div>
    </div>
  )
}
