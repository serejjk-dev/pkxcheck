'use client'
import { ArrowUpRight } from 'lucide-react'
import Link from 'next/link'
import type { BtcResult } from '@/core/btc/evaluate'
import { EVM_NETWORKS } from '@/core/evm/chains'
import type { EvmResult } from '@/core/evm/evaluate'
import type { FailureReason } from '@/core/types'
import { Address } from '@/ui/Address'
import { Button } from '@/ui/Button'
import { ChainProgress } from '@/ui/ChainProgress'
import { KeyLayers } from '@/ui/KeyLayers'
import { Notice } from '@/ui/Notice'
import { EVM_EMPTY_LABEL, StatusMark, type Verdict } from '@/ui/StatusMark'
import { formatBtc } from '@/ui/format'
import { AccordionItem, AccordionRoot } from '@/ui/primitives/Accordion'
import { actionPlan, btcExplanations, evmExplanations, failureText, LIMITS, NO_ONE, TOKENS_NOT_COUNTED, type ActionPlan } from './copy'
import { entryValue, formatNative, kindLabel, layersFor, outputTypeLabel, rowAmount, type EntryView } from './model'

export function verdictLabel(view: EntryView): string | undefined {
  if (view.run.status !== 'done') return undefined
  const { check } = view.run
  return check.chain === 'evm' && check.result.verdict === 'EXPOSED_EMPTY' ? EVM_EMPTY_LABEL : undefined
}

export function WhatToDo({ plan }: { plan: ActionPlan }) {
  return (
    <AccordionRoot type="single" collapsible {...(plan.open ? { defaultValue: 'todo' } : {})} className="border-t border-line">
      <AccordionItem value="todo" header={<span className="text-base font-medium">What to do</span>}>
        <div className="flex flex-col gap-3">
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-base marker:text-muted">
            {plan.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          {plan.note && <p className="text-sm text-muted">{plan.note}</p>}
          {plan.learnMore && (
            <p className="text-sm">
              {/* New tab: results live only in this page's memory. */}
              <Link
                href={plan.learnMore}
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-0.5 underline decoration-line underline-offset-4 hover:decoration-text"
              >
                Why this helps
                <ArrowUpRight aria-hidden="true" size={14} strokeWidth={1.5} />
                <span className="sr-only"> (opens in a new tab)</span>
              </Link>
            </p>
          )}
          <p className="text-sm text-muted">{NO_ONE}</p>
        </div>
      </AccordionItem>
    </AccordionRoot>
  )
}

export function Proof({ txid, example = false }: { txid: string; example?: boolean }) {
  const short = `${txid.slice(0, 4)}…${txid.slice(-4)}`
  if (example) {
    return (
      <p className="text-sm text-muted">
        Revealed by tx{' '}
        <span className="font-mono text-text" translate="no">
          {short}
        </span>{' '}
        (example, not on-chain)
      </p>
    )
  }
  return (
    <p className="text-sm text-muted">
      Revealed by tx{' '}
      <a
        href={`https://mempool.space/tx/${txid}`}
        target="_blank"
        rel="noreferrer noopener"
        className="inline-flex items-center gap-0.5 font-mono text-text underline decoration-line underline-offset-4 hover:decoration-text"
        translate="no"
      >
        {short}
        <ArrowUpRight aria-hidden="true" size={14} strokeWidth={1.5} />
        <span className="sr-only"> (opens mempool.space)</span>
      </a>
    </p>
  )
}

function FailureNotice({ sources, failures, onRetry }: { sources: string; failures: readonly FailureReason[]; onRetry: () => void }) {
  const first = failures[0]
  if (!first) return null
  return (
    <Notice
      tone="error"
      title={`${sources} ${failureText(first)}.`}
      action={
        <Button onClick={onRetry} disabled={!navigator.onLine && first === 'offline'}>
          Retry
        </Button>
      }
    >
      {first === 'rate-limited' ? 'Wait a minute, then retry.' : first === 'offline' ? 'We’ll retry when you’re back online.' : 'Retry to fill the gap.'}
    </Notice>
  )
}

function BtcOutputs({ r }: { r: BtcResult }) {
  if (r.outputs.length < 2) return null
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-base font-medium">Addresses of this key</h3>
      <ul className="flex flex-col divide-y divide-line border-y border-line text-sm">
        {r.outputs.map((o) => (
          <li key={o.target.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 py-2">
            <span className="min-w-0">
              {/* P2PK outputs have no address: show the key. */}
              <Address value={o.target.address ?? o.target.id.slice('p2pk:'.length)} className="text-sm" />
            </span>
            <span className={`text-right ${o.balance === null ? 'text-muted' : 'font-mono'}`}>
              {o.balance === null ? 'unknown' : `${formatBtc(o.balance)} BTC`}
            </span>
            <span className="text-muted">
              {outputTypeLabel(o.target.type)}
              {o.target.role === 'input' ? ' · entered' : o.target.role === 'derived' ? ' · separate output' : ''}
            </span>
            <span className={`text-right ${o.failure ? 'text-error' : o.exposed ? 'text-exposed' : 'text-muted'}`}>
              {o.failure ? 'Check failed' : o.exposed ? 'Key public' : o.used ? 'Key hidden' : 'Unused'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function EvmNetworks({ r }: { r: EvmResult }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-base font-medium">Networks</h3>
      <ul className="flex flex-col divide-y divide-line border-y border-line text-sm">
        {r.networks.map((n) => (
          <li key={n.network.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2">
            <span>
              {n.network.name}
              <span className="text-muted">
                {n.failure
                  ? ''
                  : n.kind === 'contract'
                    ? ' · contract'
                    : n.kind === 'delegated'
                      ? ' · delegated (EIP-7702)'
                      : ` · ${n.nonce === 0n ? 'no' : (n.nonce ?? 0n).toString()} sent ${n.nonce === 1n ? 'transaction' : 'transactions'}`}
              </span>
            </span>
            <span className={`text-right font-mono ${n.failure ? 'font-sans text-error' : ''}`}>
              {n.failure ? 'Check failed' : `${formatNative(n.balance ?? 0n)} ${n.network.symbol}`}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">{TOKENS_NOT_COUNTED}</p>
    </div>
  )
}

export function ResultDetails({
  view,
  example,
  instantReveal,
  onRetry,
}: {
  view: EntryView
  example: boolean
  /** The reveal already played for this row: show the key without animating again. */
  instantReveal: boolean
  onRetry: () => void
}) {
  const { entry, run } = view
  const check = run.status === 'done' ? run.check : null
  const verdict: Verdict | null = check ? check.result.verdict : null
  const amount = check ? rowAmount(check) : null
  const label = verdictLabel(view)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Address value={entryValue(entry)} full className="text-base" />
        <p className="text-sm text-muted">{kindLabel(entry)}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {verdict ? <StatusMark verdict={verdict} {...(label ? { label } : {})} /> : <span className="text-muted">Checking…</span>}
          {amount && check?.chain === 'btc' && <span className="font-mono text-base">{amount}</span>}
        </div>
      </div>

      <KeyLayers layers={layersFor(entry, check)} instant={instantReveal} />

      {run.status === 'running' && entry.kind === 'evm-address' && (
        <ChainProgress chains={EVM_NETWORKS.map((n) => ({ name: n.name, state: run.networks[n.id] ?? 'loading' }))} />
      )}

      {check && (
        <ul className="flex flex-col gap-2 text-base">
          {(check.chain === 'btc' ? btcExplanations(entry, check.result) : evmExplanations(check.result)).map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}

      {check?.chain === 'btc' && typeof check.result.proof === 'object' && check.result.proof && (
        <Proof txid={check.result.proof.txid} example={example} />
      )}
      {check?.chain === 'btc' && check.result.proof === 'not-loaded' && (
        <p className="text-sm text-muted">Proof not loaded: the revealing transaction isn’t in the part of the history we load.</p>
      )}

      {check && check.result.failures.length > 0 && (
        <FailureNotice
          sources={check.chain === 'btc' ? 'mempool.space and blockstream.info' : 'Some networks'}
          failures={check.result.failures}
          onRetry={onRetry}
        />
      )}

      {/* With no data at all, a list of failed outputs adds nothing. */}
      {check?.chain === 'btc' && check.result.verdict !== 'ERROR' && <BtcOutputs r={check.result} />}
      {check?.chain === 'evm' && check.result.networks.length > 0 && <EvmNetworks r={check.result} />}

      {check && (() => {
        const plan = actionPlan(check.chain, check.result)
        return plan ? <WhatToDo plan={plan} /> : null
      })()}

      {check && <p className="text-sm text-muted">{LIMITS}</p>}
    </div>
  )
}
