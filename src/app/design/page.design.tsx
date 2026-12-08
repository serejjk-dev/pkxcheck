import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { lineErrorText, overLimitMessage, secretMessage } from '@/core/input/messages'
import { parseInput } from '@/core/input/parse'
import { Address } from '@/ui/Address'
import { Button } from '@/ui/Button'
import { ChainProgress } from '@/ui/ChainProgress'
import { ClientOnly } from '@/ui/ClientOnly'
import { KeyLayers } from '@/ui/KeyLayers'
import { Logo } from '@/ui/Logo'
import { Notice } from '@/ui/Notice'
import { SiteHeader } from '@/ui/SiteHeader'
import { EVM_EMPTY_LABEL, StatusMark, VERDICT_LABEL, type Verdict } from '@/ui/StatusMark'
import { formatBtc } from '@/ui/format'
import { Dialog } from '@/ui/primitives/Dialog'
import { Tabs } from '@/ui/primitives/Tabs'
import { TooltipProvider } from '@/ui/primitives/Tooltip'
import { LIMITS } from '@/features/check/copy'
import { Proof, WhatToDo } from '@/features/check/ResultDetails'
import { EXAMPLE } from './examples'
import { ReplayLayers } from './ReplayLayers'
import { ResultsDemo, type DemoRow } from './ResultsDemo'

export const metadata: Metadata = {
  title: 'Design system',
  robots: { index: false, follow: false },
}

const VERDICTS: Verdict[] = ['EXPOSED_FUNDED', 'EXPOSED_EMPTY', 'NOT_REVEALED', 'INCONCLUSIVE', 'ERROR']
const TOKENS = ['bg', 'surface', 'line', 'text', 'muted', 'exposed', 'hidden', 'error'] as const
const SWATCH: Record<(typeof TOKENS)[number], string> = {
  bg: 'bg-bg',
  surface: 'bg-surface',
  line: 'bg-line',
  text: 'bg-text',
  muted: 'bg-muted',
  exposed: 'bg-exposed',
  hidden: 'bg-hidden',
  error: 'bg-error',
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5 border-t border-line pt-8">
      <h2 id={id} className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function DetailsHeader({ address, kind, verdict, label, amount }: { address: string; kind: string; verdict: Verdict; label?: string; amount?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <Address value={address} full className="text-base" />
      <p className="text-sm text-muted">{kind}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusMark verdict={verdict} {...(label ? { label } : {})} />
        {amount && <span className="font-mono text-base">{amount}</span>}
      </div>
    </div>
  )
}

const BTC_FUNDED_STEPS = [
  'Create a new, never-used bc1q address in your own wallet. Not bc1p: a Taproot address shows its key from the start.',
  'Check that address on your device screen.',
  'Send the whole balance to it.',
  'Don’t reuse that address after you spend from it.',
]

const rows: DemoRow[] = [
  {
    id: 'funded',
    verdict: 'EXPOSED_FUNDED',
    address: EXAMPLE.p2wpkh,
    chain: 'BTC',
    amount: `${formatBtc(42_100_000n)} BTC`,
    details: (
      <div className="flex flex-col gap-5">
        <DetailsHeader address={EXAMPLE.p2wpkh} kind="Native SegWit (P2WPKH)" verdict="EXPOSED_FUNDED" amount={`${formatBtc(42_100_000n)} BTC`} />
        <KeyLayers
          layers={[
            { label: 'Address', value: EXAMPLE.p2wpkh, state: 'shown' },
            { label: 'Hash', value: EXAMPLE.p2wpkhHash, state: 'shown' },
            { label: 'Public key', value: EXAMPLE.p2wpkhKey, state: 'revealed' },
          ]}
        />
        <Proof txid={EXAMPLE.txid} example />
        <p className="text-sm text-muted">
          The same key also controls <Address value={EXAMPLE.p2pkh} className="text-sm text-text" /> (P2PKH) and its P2SH-wrapped address. A spend from any of them reveals the key for all three.
        </p>
        <WhatToDo plan={{ open: true, steps: BTC_FUNDED_STEPS, note: 'This lowers the risk; it doesn’t remove it. BIP-360 (P2MR) is still a draft, so there is no new address type to move to yet.' }} />
        <p className="text-sm text-muted">{LIMITS}</p>
      </div>
    ),
  },
  {
    id: 'empty',
    verdict: 'EXPOSED_EMPTY',
    address: EXAMPLE.p2tr,
    chain: 'BTC',
    amount: `${formatBtc(0n)} BTC`,
    details: (
      <div className="flex flex-col gap-5">
        <DetailsHeader address={EXAMPLE.p2tr} kind="Taproot (P2TR)" verdict="EXPOSED_EMPTY" amount={`${formatBtc(0n)} BTC`} />
        <KeyLayers
          layers={[
            { label: 'Address', value: EXAMPLE.p2tr, state: 'shown' },
            { label: 'Output key', value: EXAMPLE.p2trKey, state: 'revealed' },
          ]}
          caption="Taproot addresses contain the (tweaked) public key itself, so it is visible from the start."
        />
        <WhatToDo plan={{ open: false, steps: ['Don’t send new funds to this address.'] }} />
      </div>
    ),
  },
  {
    id: 'inconclusive',
    verdict: 'INCONCLUSIVE',
    address: EXAMPLE.evm,
    chain: '6 networks',
    details: (
      <div className="flex flex-col gap-5">
        <DetailsHeader address={EXAMPLE.evm} kind="EVM account" verdict="INCONCLUSIVE" />
        <ChainProgress
          chains={[
            { name: 'Ethereum', state: 'done' },
            { name: 'Base', state: 'done' },
            { name: 'Arbitrum', state: 'done' },
            { name: 'Optimism', state: 'done' },
            { name: 'BNB Chain', state: 'failed' },
            { name: 'Polygon', state: 'done' },
          ]}
        />
        <Notice tone="error" title="BNB Chain didn’t respond." action={<Button>Retry BNB Chain</Button>}>
          No transactions on the other five networks. Without BNB Chain we can’t tell.
        </Notice>
      </div>
    ),
  },
  {
    id: 'error',
    verdict: 'ERROR',
    address: EXAMPLE.p2sh,
    chain: 'BTC',
    details: (
      <div className="flex flex-col gap-5">
        <DetailsHeader address={EXAMPLE.p2sh} kind="Script address (P2SH)" verdict="ERROR" />
        <Notice tone="error" title="mempool.space and blockstream.info didn’t answer." action={<Button>Retry</Button>}>
          We have no data for this address, so there is no verdict.
        </Notice>
      </div>
    ),
  },
  {
    id: 'hidden',
    verdict: 'NOT_REVEALED',
    address: EXAMPLE.p2pkh,
    chain: 'BTC',
    amount: `${formatBtc(1_250_000n)} BTC`,
    details: (
      <div className="flex flex-col gap-5">
        <DetailsHeader address={EXAMPLE.p2pkh} kind="Legacy (P2PKH)" verdict="NOT_REVEALED" amount={`${formatBtc(1_250_000n)} BTC`} />
        <KeyLayers
          layers={[
            { label: 'Address', value: EXAMPLE.p2pkh, state: 'shown' },
            { label: 'Hash', value: EXAMPLE.p2pkhHash, state: 'shown' },
            { label: 'Public key', state: 'hidden' },
          ]}
          caption="No spend from this address or its sibling addresses yet."
        />
        <WhatToDo plan={{ open: false, steps: ['Don’t reuse this address after you spend from it.'] }} />
      </div>
    ),
  },
]

const parsedSample = parseInput(
  [EXAMPLE.p2wpkh, EXAMPLE.evm, `${EXAMPLE.p2pkh.slice(0, -1)}${EXAMPLE.p2pkh.endsWith('2') ? '3' : '2'}`, EXAMPLE.p2wpkh].join('\n'),
)

export default function DesignPage() {
  return (
    <TooltipProvider>
      <SiteHeader />
      <main id="main" className="mx-auto flex max-w-wide flex-col gap-12 px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold">Design system</h1>
          <p className="max-w-column text-base text-muted">
            Every component and status in one place, for review. All addresses and amounts below are example data generated for this page.
          </p>
        </div>

        <Section id="tokens" title="Color">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {TOKENS.map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span className={`size-8 shrink-0 rounded-sm border border-line ${SWATCH[t]}`} />
                <span className="text-sm">{t}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted">Color only carries status: exposed, hidden, error. Everything else is text, muted and line.</p>
        </Section>

        <Section id="type" title="Type">
          <div className="flex flex-col gap-2">
            <p className="text-2xl font-semibold">32 · Is your public key already on-chain?</p>
            <p className="text-xl font-semibold">22 · What to do</p>
            <p className="text-lg">17 · 3 addresses checked</p>
            <p className="text-base">15 · Public addresses only. Never a seed or private key.</p>
            <p className="text-sm text-muted">13 · Tokens not counted</p>
            <p className="font-mono text-base" translate="no">IBM Plex Mono · 0.4210 BTC · {EXAMPLE.txid.slice(0, 16)}</p>
          </div>
        </Section>

        <Section id="logo" title="Logo">
          <div className="flex items-center gap-8">
            <Logo />
            <span className="text-sm text-muted">Address, hash, then the key plate.</span>
          </div>
        </Section>

        <Section id="status" title="Status">
          <ul className="flex flex-col gap-3">
            {VERDICTS.map((v) => (
              <li key={v} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <StatusMark verdict={v} />
                <code className="font-mono text-sm text-muted">{v}</code>
              </li>
            ))}
            <li className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <StatusMark verdict="EXPOSED_EMPTY" label={EVM_EMPTY_LABEL} />
              <code className="font-mono text-sm text-muted">EXPOSED_EMPTY (EVM)</code>
            </li>
          </ul>
        </Section>

        <Section id="layers" title="Key layers">
          <div className="flex max-w-column flex-col gap-8">
            <ClientOnly>
              <ReplayLayers
                caption="Revealed: the plate slides away once (450 ms). Instant with reduced motion."
                layers={[
                  { label: 'Address', value: EXAMPLE.p2wpkh, state: 'shown' },
                  { label: 'Hash', value: EXAMPLE.p2wpkhHash, state: 'shown' },
                  { label: 'Public key', value: EXAMPLE.p2wpkhKey, state: 'revealed' },
                ]}
              />
            </ClientOnly>
            <KeyLayers
              caption="Not revealed: the key stays under the plate."
              layers={[
                { label: 'Address', value: EXAMPLE.p2pkh, state: 'shown' },
                { label: 'Hash', value: EXAMPLE.p2pkhHash, state: 'shown' },
                { label: 'Public key', state: 'hidden' },
              ]}
            />
            <KeyLayers
              caption="Can’t tell: a script address before its first spend."
              layers={[
                { label: 'Address', value: EXAMPLE.p2sh, state: 'shown' },
                { label: 'Script', state: 'unknown' },
                { label: 'Public keys', state: 'unknown' },
              ]}
            />
          </div>
        </Section>

        <Section id="input" title="Input">
          <div className="flex max-w-column flex-col gap-10">
            <form className="flex flex-col gap-3" aria-label="Check addresses (empty)">
              <p className="text-2xl font-semibold">Is your public key already on-chain?</p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                <label htmlFor="demo-empty" className="sr-only">Addresses or public keys</label>
                <textarea
                  id="demo-empty"
                  name="addresses"
                  rows={3}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  placeholder="Paste BTC or EVM addresses, one per line…"
                  className="min-h-24 w-full resize-y rounded-sm border border-muted bg-surface px-3 py-2 font-mono text-base placeholder:font-sans placeholder:text-muted"
                />
                <Button variant="primary" type="button" className="sm:w-28">Check</Button>
              </div>
              <p className="text-sm text-muted">Public addresses only. Never a seed or private key.</p>
              <div>
                <Button variant="quiet">Try an example</Button>
              </div>
            </form>

            <div className="flex flex-col gap-3">
              <h3 className="text-lg font-medium">Lines detected as you type</h3>
              {parsedSample.status === 'ok' && (
                <ul className="flex flex-col gap-1 text-sm">
                  {parsedSample.entries.map((e) => (
                    <li key={e.line} className="flex items-center gap-3">
                      <span className="w-5 text-right font-mono text-muted">{e.line}</span>
                      <span className="rounded-sm border border-line px-1.5 text-text">
                        {e.kind === 'evm-address' ? 'EVM' : e.kind === 'btc-pubkey' ? 'Public key' : `BTC · ${e.type.toUpperCase()}`}
                      </span>
                    </li>
                  ))}
                  {parsedSample.errors.map((e) => (
                    <li key={`e${e.line}`} className="flex items-center gap-3 text-error">
                      <span className="w-5 text-right font-mono">{e.line}</span>
                      <span>{lineErrorText(e.code)}</span>
                    </li>
                  ))}
                  {parsedSample.duplicates.map((d) => (
                    <li key={`d${d.line}`} className="flex items-center gap-3 text-muted">
                      <span className="w-5 text-right font-mono">{d.line}</span>
                      <span>Repeats line {d.firstLine}. We check it once.</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <Notice role="alert" tone="error" title={secretMessage('SEED_PHRASE')} />
            <Notice role="alert" tone="error" title={secretMessage('HEX_64')} />
            <Notice title="Only the first 20 addresses are checked.">{overLimitMessage(3)}</Notice>
          </div>
        </Section>

        <Section id="results" title="Results">
          <p className="text-sm text-muted">Wide screens: list left, details right. Narrow screens: tap a row to open it. Riskiest first.</p>
          <ClientOnly fallback={<p className="text-sm text-muted">Loading…</p>}>
            <ResultsDemo rows={rows} summary="5 addresses checked · 1 needs action" />
          </ClientOnly>
        </Section>

        <Section id="states" title="Loading and failures">
          <div className="flex max-w-column flex-col gap-4">
            <div className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4">
              <p className="text-base font-medium">Checking {EXAMPLE.evm.slice(0, 6)}…{EXAMPLE.evm.slice(-4)}</p>
              <ChainProgress
                chains={[
                  { name: 'Ethereum', state: 'done' },
                  { name: 'Base', state: 'done' },
                  { name: 'Arbitrum', state: 'loading' },
                  { name: 'Optimism', state: 'loading' },
                  { name: 'BNB Chain', state: 'loading' },
                  { name: 'Polygon', state: 'loading' },
                ]}
              />
            </div>
            <Notice title="mempool.space is limiting requests." action={<Button disabled>Retrying…</Button>}>
              We’ll try again automatically in a few seconds.
            </Notice>
            <Notice title="You’re offline.">Checks will continue when you’re back online.</Notice>
            <Notice tone="exposed" title="2-of-3 multisig. 1 of 3 keys is public.">
              One public key is not enough to spend: this wallet needs 2 signatures.
            </Notice>
            <Notice title="Off-chain signatures can also reveal a key.">
              Permits, orders and logins can reveal a key. We can’t see those. This may also be a smart-contract wallet that hasn’t been deployed yet.
            </Notice>
          </div>
        </Section>

        <Section id="primitives" title="Primitives">
          <div className="flex max-w-column flex-col gap-8">
            <div className="flex flex-wrap items-center gap-4">
              <Button variant="primary">Check</Button>
              <Button>Retry</Button>
              <Button variant="quiet">Try an example</Button>
              <Button variant="primary" disabled>Check</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-base">
              <span className="text-sm text-muted">Address, click to copy:</span>
              <Address value={EXAMPLE.p2wpkh} />
            </div>
            <div>
              <Dialog triggerLabel="Who sees my addresses?" title="Who sees my addresses?">
                <p>Your browser queries public block explorers directly. They can see your IP and the addresses you check.</p>
                <p className="text-sm text-muted">We don’t store addresses, put them in the URL or send them to analytics.</p>
              </Dialog>
            </div>
            <ClientOnly>
              <Tabs
                label="Method"
                tabs={[
                  { id: 'btc', title: 'Bitcoin', content: <p className="text-base">P2PKH and P2WPKH reveal the key at the first spend. P2TR shows it from the start.</p> },
                  { id: 'evm', title: 'EVM', content: <p className="text-base">Any outgoing transaction on any network reveals the key for all networks.</p> },
                ]}
              />
            </ClientOnly>
            <ClientOnly>
              <WhatToDo plan={{ open: false, steps: BTC_FUNDED_STEPS }} />
            </ClientOnly>
          </div>
        </Section>

        <p className="border-t border-line pt-6 text-sm text-muted">Labels in use: {Object.values(VERDICT_LABEL).join(' / ')}.</p>
      </main>
    </TooltipProvider>
  )
}
