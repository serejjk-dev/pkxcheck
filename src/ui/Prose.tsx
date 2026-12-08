import Link from 'next/link'
import type { ReactNode } from 'react'
import { SOURCES, formatReviewed, type SourceId } from '@/content/sources'
import { SiteHeader } from './SiteHeader'

// Text pages (/method, /learn, /privacy, /disclosure): one 720 px column, sentence case,
// links to primary sources. No decoration: the tool page carries the visual identity.

export function TextPage({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="px-4 py-10 sm:px-6">
        <article className="mx-auto flex max-w-column flex-col gap-10">
          <header className="flex flex-col gap-3">
            <h1 className="text-2xl font-semibold">{title}</h1>
            {lead && <p className="text-lg text-muted">{lead}</p>}
          </header>
          {children}
        </article>
      </main>
    </>
  )
}

export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="scroll-mt-6 text-xl font-semibold">
        <a href={`#${id}`} className="hover:underline hover:decoration-line hover:underline-offset-4">
          {title}
        </a>
      </h2>
      {children}
    </section>
  )
}

export function P({ children }: { children: ReactNode }) {
  return <p className="text-base">{children}</p>
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>
}

const linkClass = 'underline decoration-line underline-offset-4 hover:decoration-text'

export function A({ href, children }: { href: string; children: ReactNode }) {
  if (href.startsWith('/')) {
    return (
      <Link href={href} className={linkClass}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} rel="noreferrer" className={linkClass}>
      {children}
    </a>
  )
}

export function Code({ children }: { children: ReactNode }) {
  return (
    <code className="font-mono text-[0.95em]" translate="no">
      {children}
    </code>
  )
}

/** Primary sources for a section, with the date they were last read. */
export function Sources({ ids }: { ids: readonly SourceId[] }) {
  return (
    <div className="flex flex-col gap-1 border-l border-line pl-4 text-sm text-muted">
      <p>Sources, last reviewed {formatReviewed()}:</p>
      <ul className="flex flex-col gap-1">
        {ids.map((id) => {
          const s = SOURCES[id]
          return (
            <li key={id}>
              <a href={s.url} rel="noreferrer" className={`${linkClass} text-text`}>
                {s.title}
              </a>
              <span>, {s.publisher}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function Table({ head, rows, caption }: { head: readonly string[]; rows: readonly (readonly ReactNode[])[]; caption: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-muted">
            {head.map((h) => (
              <th key={h} scope="col" className="py-2 pr-4 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line align-top">
              {r.map((c, j) => (
                <td key={j} className="py-2 pr-4">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
