'use client'
import { useEffect, useState } from 'react'
import { groupsOf4, shortenMiddle } from './format'
import { Tooltip } from './primitives/Tooltip'

// Monospace, groups of 4, middle shortened; a click copies the full value.
export function Address({ value, full = false, className = '' }: { value: string; full?: boolean; className?: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(t)
  }, [copied])

  const { head, tail } = full ? { head: value, tail: '' } : shortenMiddle(value)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      // Clipboard can be denied; the full value stays selectable in the details view.
    }
  }

  return (
    <Tooltip content={copied ? 'Copied' : 'Copy full address'}>
      <button
        type="button"
        onClick={copy}
        className={`groups min-w-0 rounded-sm text-left font-mono break-all hover:underline hover:decoration-line hover:underline-offset-4 ${className}`}
        translate="no"
      >
        <span className="sr-only">Copy </span>
        {groupsOf4(head).map((g, i) => (
          <span key={i}>{g}</span>
        ))}
        {tail && (
          <>
            <span aria-hidden="true">…</span>
            {groupsOf4(tail).map((g, i) => (
              <span key={`t${i}`}>{g}</span>
            ))}
          </>
        )}
        <span className="sr-only" aria-live="polite">
          {copied ? 'Copied' : ''}
        </span>
      </button>
    </Tooltip>
  )
}
