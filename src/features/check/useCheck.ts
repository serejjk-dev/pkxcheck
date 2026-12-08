'use client'
// Check screen state. Addresses live only in React state: never in the URL, storage or logs.
// A secret is detected before the text is stored and is never kept.

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import type { EvmNetworkId } from '@/core/evm/chains'
import { detectSecret, type SecretKind } from '@/core/input/detectSecret'
import type { ParsedEntry, ParseResult } from '@/core/input/parse'
import { entryId, failedCheck, sortByRisk, type CheckResult, type EntryView } from './model'

// Crypto, validation and network code load lazily (performance budget): the parser when the browser is
// idle or the user starts typing, the check code on the first Check. detectSecret has no
// dependencies and stays in the main bundle, so a secret is still caught before anything else.
type Parse = (raw: string) => ParseResult
let parseModule: Promise<Parse> | null = null
const loadParse = () => (parseModule ??= import('@/core/input/parse').then((m) => m.parseInput))
const loadRun = () => import('./run')
const loadDemo = () => import('./demo')
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

export interface CheckState {
  readonly text: string
  /** Changes when the field must be remounted (drops the browser's undo history after a secret). */
  readonly fieldKey: number
  readonly secret: SecretKind | null
  readonly parsed: ParseResult
  /** Rows in display order: input order until a run finishes, then riskiest first. */
  readonly views: readonly EntryView[]
  readonly running: boolean
  readonly demo: boolean
  readonly online: boolean
}

export interface CheckActions {
  setText(value: string): void
  /** Called on paste with the pasted text; true when it was a secret and was dropped. */
  rejectSecretPaste(pasted: string): boolean
  check(): void
  tryExample(): void
  retry(id: string): void
  retryFailed(): void
}

const EMPTY: ParseResult = { status: 'empty' }

interface Rows {
  readonly views: readonly EntryView[]
  readonly order: readonly string[]
}

type RowAction =
  | { type: 'start'; entries: readonly ParsedEntry[] }
  | { type: 'rerun'; ids: ReadonlySet<string> }
  | { type: 'network'; id: string; net: EvmNetworkId; status: 'done' | 'failed' }
  | { type: 'done'; id: string; check: CheckResult }

const runningRun = { status: 'running', networks: {} } as const

export function rowsReducer(state: Rows, a: RowAction): Rows {
  switch (a.type) {
    case 'start': {
      const views = a.entries.map((entry) => ({ id: entryId(entry), entry, run: runningRun }))
      return { views, order: views.map((v) => v.id) }
    }
    case 'rerun':
      return { ...state, views: state.views.map((v) => (a.ids.has(v.id) ? { ...v, run: runningRun } : v)) }
    case 'network':
      return {
        ...state,
        views: state.views.map((v) =>
          v.id === a.id && v.run.status === 'running' ? { ...v, run: { status: 'running', networks: { ...v.run.networks, [a.net]: a.status } } } : v,
        ),
      }
    case 'done': {
      const views = state.views.map((v) => (v.id === a.id ? { ...v, run: { status: 'done' as const, check: a.check } } : v))
      // Re-sort only when nothing is running, so rows don't jump while results arrive.
      const settled = views.every((v) => v.run.status === 'done')
      return { views, order: settled ? sortByRisk(views).map((v) => v.id) : state.order }
    }
  }
}

export function useCheck(): CheckState & CheckActions {
  const [text, setTextState] = useState('')
  const [fieldKey, setFieldKey] = useState(0)
  const [secret, setSecret] = useState<SecretKind | null>(null)
  const [rows, dispatch] = useReducer(rowsReducer, { views: [], order: [] })
  const [demo, setDemo] = useState(false)
  const [online, setOnline] = useState(true)
  const controller = useRef<AbortController | null>(null)
  const [parse, setParse] = useState<Parse | null>(null)
  const [demoText, setDemoText] = useState<string | null>(null)

  const parsed = useMemo(() => (text && parse ? parse(text) : EMPTY), [text, parse])

  const ensureParse = useCallback(() => loadParse().then((p) => (setParse(() => p), p)), [])

  // Load the parser once the page is idle, so type chips are ready when typing starts.
  useEffect(() => {
    let alive = true
    const go = () => void loadParse().then((p) => alive && setParse(() => p))
    const id = typeof requestIdleCallback === 'function' ? requestIdleCallback(go, { timeout: 3000 }) : window.setTimeout(go, 200)
    return () => {
      alive = false
      if (typeof cancelIdleCallback === 'function') cancelIdleCallback(id)
      else window.clearTimeout(id)
    }
  }, [])

  const dropSecret = useCallback((kind: SecretKind) => {
    setTextState('')
    setSecret(kind)
    setFieldKey((k) => k + 1)
  }, [])

  const setText = useCallback(
    (value: string) => {
      // Secrets first, on the raw value, before anything is stored or parsed.
      const kind = value ? detectSecret(value) : null
      if (kind) return dropSecret(kind)
      setSecret(null)
      setTextState(value)
      if (!parse) void ensureParse()
    },
    [dropSecret, parse, ensureParse],
  )

  const rejectSecretPaste = useCallback(
    (pasted: string) => {
      const kind = detectSecret(pasted)
      if (!kind) return false
      dropSecret(kind)
      return true
    },
    [dropSecret],
  )

  const launch = useCallback(async (entries: readonly ParsedEntry[], useDemo: boolean, signal: AbortSignal) => {
    const { runEntry, liveDeps } = await loadRun()
    const deps = useDemo ? (await loadDemo()).demoDeps : liveDeps()
    if (signal.aborted) return
    for (const entry of entries) {
      const id = entryId(entry)
      runEntry(entry, deps, signal, (net, status) => {
        if (!signal.aborted) dispatch({ type: 'network', id, net, status })
      })
        // An unexpected error is a failed check, never a silent row or NOT_REVEALED.
        .catch((e: unknown): CheckResult | null => (isAbort(e) ? null : failedCheck(entry)))
        .then((check) => {
          if (check && !signal.aborted) dispatch({ type: 'done', id, check })
        })
    }
  }, [])

  const start = useCallback(
    (entries: readonly ParsedEntry[], useDemo: boolean) => {
      controller.current?.abort()
      const ctrl = new AbortController()
      controller.current = ctrl
      dispatch({ type: 'start', entries })
      setDemo(useDemo)
      void launch(entries, useDemo, ctrl.signal)
    },
    [launch],
  )

  const check = useCallback(() => {
    if (!text) return
    // Example data stays example data only while the example text is unchanged.
    const useDemo = demo && text === demoText
    void ensureParse().then((p) => {
      const r = p(text)
      if (r.status === 'ok' && r.entries.length > 0) start(r.entries, useDemo)
    })
  }, [text, start, demo, demoText, ensureParse])

  const tryExample = useCallback(() => {
    setSecret(null)
    void Promise.all([loadDemo(), ensureParse()]).then(([{ DEMO_TEXT }, p]) => {
      setDemoText(DEMO_TEXT)
      setTextState(DEMO_TEXT)
      const r = p(DEMO_TEXT)
      if (r.status === 'ok') start(r.entries, true)
    })
  }, [start, ensureParse])

  const rerun = useCallback(
    (targets: readonly EntryView[]) => {
      const ctrl = controller.current
      if (!ctrl || ctrl.signal.aborted || targets.length === 0) return
      dispatch({ type: 'rerun', ids: new Set(targets.map((t) => t.id)) })
      void launch(
        targets.map((t) => t.entry),
        demo,
        ctrl.signal,
      )
    },
    [launch, demo],
  )

  const failed = useCallback(
    (only?: (v: EntryView) => boolean) =>
      rows.views.filter((v) => v.run.status === 'done' && v.run.check.result.failures.length > 0 && (only ? only(v) : true)),
    [rows.views],
  )

  const retry = useCallback((id: string) => rerun(failed((v) => v.id === id)), [rerun, failed])
  const retryFailed = useCallback(() => rerun(failed()), [rerun, failed])

  // Offline: say so; when the connection comes back, retry what failed because of it.
  const backOnline = useRef<() => void>(() => {})
  useEffect(() => {
    backOnline.current = () =>
      rerun(failed((v) => v.run.status === 'done' && v.run.check.result.failures.includes('offline')))
  }, [rerun, failed])
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine)
    const back = () => {
      sync()
      backOnline.current()
    }
    sync()
    window.addEventListener('offline', sync)
    window.addEventListener('online', back)
    return () => {
      window.removeEventListener('offline', sync)
      window.removeEventListener('online', back)
    }
  }, [])

  useEffect(() => () => controller.current?.abort(), [])

  const views = useMemo(() => {
    const byId = new Map(rows.views.map((v) => [v.id, v]))
    return rows.order.flatMap((id) => byId.get(id) ?? [])
  }, [rows])

  return {
    text,
    fieldKey,
    secret,
    parsed,
    views,
    running: rows.views.some((v) => v.run.status === 'running'),
    demo,
    online,
    setText,
    rejectSecretPaste,
    check,
    tryExample,
    retry,
    retryFailed,
  }
}
