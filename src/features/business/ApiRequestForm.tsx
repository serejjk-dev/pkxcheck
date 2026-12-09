'use client'
import { useEffect, useRef, useState, type ClipboardEvent, type ReactNode } from 'react'
import { detectSecret, type SecretKind } from '@/core/input/detectSecret'
import { secretMessage } from '@/core/input/messages'
import { Button } from '@/ui/Button'
import { Notice } from '@/ui/Notice'
import {
  EMPTY_REQUEST,
  mailText,
  mailtoHref,
  NETWORKS,
  USE_CASES,
  validateRequest,
  VOLUMES,
  type ApiRequest,
  type Network,
  type RequestField,
  type UseCase,
  type Volume,
} from './apiRequest'

const ERROR_TEXT: Record<RequestField, string> = {
  company: 'Enter your company or project name.',
  useCase: 'Choose what you’d use the API for.',
  networks: 'Choose at least one network.',
  volume: 'Choose how many addresses a month.',
}

const FIELD_ID: Record<RequestField, string> = {
  company: 'api-company',
  useCase: 'api-use',
  networks: 'api-network-0',
  volume: 'api-volume',
}

const control = 'h-10 w-full rounded-sm border border-muted bg-surface px-3 text-base aria-invalid:border-error'

function Field({ id, label, optional, error, children }: { id: string; label: string; optional?: boolean; error?: string | undefined; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-base">
        {label}
        {optional && <span className="text-muted"> (optional)</span>}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm text-error">
          {error}
        </p>
      )}
    </div>
  )
}

export function ApiRequestForm({ to }: { to: string }) {
  const [req, setReq] = useState<ApiRequest>(EMPTY_REQUEST)
  const [shown, setShown] = useState(false)
  const [secret, setSecret] = useState<SecretKind | null>(null)
  const [opened, setOpened] = useState(false)
  const [copied, setCopied] = useState(false)
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(t)
  }, [copied])

  const missing = shown ? validateRequest(req) : []
  const errorOf = (f: RequestField) => (missing.includes(f) ? ERROR_TEXT[f] : undefined)
  const invalid = (f: RequestField) => (missing.includes(f) ? { 'aria-invalid': true, 'aria-describedby': `${FIELD_ID[f]}-error` } : {})

  const update = (patch: Partial<ApiRequest>) => {
    setReq((r) => ({ ...r, ...patch }))
    setOpened(false)
  }

  // Free-text fields pass the same secret detector as the check field, before anything else.
  const text = (key: 'company' | 'website') => ({
    value: req[key],
    onChange: (e: { target: { value: string } }) => {
      const kind = detectSecret(e.target.value)
      if (kind) {
        setSecret(kind)
        update({ [key]: '' })
        return
      }
      update({ [key]: e.target.value })
    },
    onPaste: (e: ClipboardEvent<HTMLInputElement>) => {
      const kind = detectSecret(e.clipboardData.getData('text'))
      if (!kind) return
      e.preventDefault()
      setSecret(kind)
      update({ [key]: '' })
    },
  })

  const toggleNetwork = (n: Network) =>
    update({ networks: req.networks.includes(n) ? req.networks.filter((x) => x !== n) : [...req.networks, n] })

  const href = mailtoHref(to, req)

  return (
    <form
      ref={form}
      noValidate
      aria-label="Request API access"
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        setShown(true)
        const first = validateRequest(req)[0]
        if (first) {
          form.current?.querySelector<HTMLElement>(`#${FIELD_ID[first]}`)?.focus()
          return
        }
        setOpened(true)
        window.location.href = href
      }}
    >
      {secret && <Notice role="alert" tone="error" title={secretMessage(secret)} />}

      <Field id="api-company" label="Company or project" error={errorOf('company')}>
        <input id="api-company" name="company" type="text" autoComplete="organization" maxLength={100} className={control} {...invalid('company')} {...text('company')} />
      </Field>

      <Field id="api-website" label="Website" optional>
        <input
          id="api-website"
          name="website"
          type="url"
          inputMode="url"
          autoComplete="url"
          spellCheck={false}
          maxLength={200}
          placeholder="https://…"
          className={`${control} placeholder:text-muted`}
          {...text('website')}
        />
      </Field>

      <Field id="api-use" label="What you’d use it for" error={errorOf('useCase')}>
        <select id="api-use" name="use" value={req.useCase} className={control} {...invalid('useCase')} onChange={(e) => update({ useCase: e.target.value as UseCase })}>
          <option value="" disabled>
            Choose one
          </option>
          {USE_CASES.map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
      </Field>

      <fieldset className="flex flex-col gap-1" {...(missing.includes('networks') ? { 'aria-describedby': 'api-network-0-error' } : {})}>
        <legend className="mb-1 text-base">Networks</legend>
        <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
          {NETWORKS.map((n, i) => (
            <label key={n} className="inline-flex items-center gap-2 text-base">
              <input
                id={`api-network-${i}`}
                type="checkbox"
                name="networks"
                value={n}
                checked={req.networks.includes(n)}
                className="size-4 accent-text"
                aria-invalid={missing.includes('networks') || undefined}
                onChange={() => toggleNetwork(n)}
              />
              {n}
            </label>
          ))}
        </div>
        {errorOf('networks') && (
          <p id="api-network-0-error" className="text-sm text-error">
            {errorOf('networks')}
          </p>
        )}
      </fieldset>

      <Field id="api-volume" label="Addresses a month" error={errorOf('volume')}>
        <select id="api-volume" name="volume" value={req.volume} className={control} {...invalid('volume')} onChange={(e) => update({ volume: e.target.value as Volume })}>
          <option value="" disabled>
            Choose one
          </option>
          {VOLUMES.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </Field>

      <div className="flex flex-col gap-2">
        <div>
          <Button variant="primary" type="submit">
            Write the request
          </Button>
        </div>
        <p className="text-sm text-muted">This opens your email app with a ready message to {to}. Nothing is sent until you send it.</p>
      </div>

      {opened && (
        <Notice
          title="Your email app should open with the request."
          action={
            <Button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(mailText(to, req))
                  setCopied(true)
                } catch {
                  // Clipboard blocked: the "open it again" link still works.
                }
              }}
            >
              {copied ? 'Copied' : 'Copy the message'}
            </Button>
          }
        >
          If it didn’t, <a href={href} className="underline decoration-line underline-offset-4 hover:decoration-text">open it again</a> or copy the message and send it to {to}.
        </Notice>
      )}
    </form>
  )
}
