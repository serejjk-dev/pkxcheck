'use client'
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { secretMessage } from '@/core/input/messages'
import { Button } from '@/ui/Button'
import { Notice } from '@/ui/Notice'
import { PRIVACY_NOTE } from './copy'
import { DetectedLines } from './DetectedLines'
import type { CheckActions, CheckState } from './useCheck'

type Props = Pick<CheckState, 'text' | 'fieldKey' | 'secret' | 'parsed' | 'running'> &
  Pick<CheckActions, 'setText' | 'rejectSecretPaste' | 'check' | 'tryExample'>

const isTyping = (el: Element | null) =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable)

export function CheckForm(p: Props) {
  const field = useRef<HTMLTextAreaElement>(null)

  // "/" focuses the field from anywhere on the page.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || isTyping(document.activeElement)) return
      e.preventDefault()
      field.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // Keep focus in the field after a secret remounts it.
  useEffect(() => {
    if (p.fieldKey > 0) field.current?.focus()
  }, [p.fieldKey])

  // Enter checks a single line; Cmd/Ctrl+Enter checks several lines.
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
    if (e.metaKey || e.ctrlKey || !p.text.includes('\n')) {
      e.preventDefault()
      p.check()
    }
  }

  const problems = p.parsed.status === 'ok' && p.parsed.errors.length > 0

  return (
    <form
      noValidate
      aria-labelledby="check-title"
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        p.check()
      }}
    >
      <h1 id="check-title" className="text-2xl font-semibold">
        Is your public key already on-chain?
      </h1>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <label htmlFor="addresses" className="sr-only">
          Bitcoin or EVM addresses, or Bitcoin public keys, one per line
        </label>
        <textarea
          key={p.fieldKey}
          ref={field}
          id="addresses"
          name="addresses"
          rows={3}
          value={p.text}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          enterKeyHint="go"
          aria-describedby="addresses-hint addresses-lines"
          aria-invalid={problems || undefined}
          placeholder="Paste BTC or EVM addresses, one per line…"
          className="field-sizing-content max-h-80 min-h-24 w-full resize-y rounded-sm border border-muted bg-surface px-3 py-2 font-mono text-base placeholder:font-sans placeholder:text-muted"
          onChange={(e) => p.setText(e.target.value)}
          onPaste={(e) => {
            // Checked before the browser inserts it: a secret never lands in the field.
            if (p.rejectSecretPaste(e.clipboardData.getData('text'))) e.preventDefault()
          }}
          onKeyDown={onKeyDown}
        />
        <Button variant="primary" type="submit" disabled={p.running} className="sm:w-28">
          {p.running ? 'Checking…' : 'Check'}
        </Button>
      </div>
      <p id="addresses-hint" className="text-sm text-muted">
        Public addresses only. Never a seed or private key.
        <span className="hidden sm:inline"> Enter checks one line; Ctrl or ⌘ + Enter checks several.</span>
      </p>
      {p.secret && <Notice role="alert" tone="error" title={secretMessage(p.secret)} />}
      <div id="addresses-lines">
        <DetectedLines parsed={p.parsed} />
      </div>
      <div className="flex flex-col gap-2">
        <div>
          <Button variant="quiet" onClick={p.tryExample}>
            Try an example
          </Button>
        </div>
        <p className="text-sm text-muted">{PRIVACY_NOTE}</p>
      </div>
    </form>
  )
}
