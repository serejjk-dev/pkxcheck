import { Check, X } from 'lucide-react'

export type ChainState = 'done' | 'loading' | 'failed'

const LABEL: Record<ChainState, string> = { done: 'checked', loading: 'checking', failed: 'failed' }

// "Ethereum ✓ Base …": results arrive network by network.
export function ChainProgress({ chains }: { chains: readonly { name: string; state: ChainState }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Networks">
      {chains.map(({ name, state }) => (
        <li key={name} className={`inline-flex items-center gap-1 ${state === 'failed' ? 'text-error' : state === 'done' ? 'text-text' : 'text-muted'}`}>
          <span>{name}</span>
          {state === 'done' && <Check aria-hidden="true" size={14} strokeWidth={1.5} />}
          {state === 'loading' && <span aria-hidden="true">…</span>}
          {state === 'failed' && <X aria-hidden="true" size={14} strokeWidth={1.5} />}
          <span className="sr-only">{LABEL[state]}</span>
        </li>
      ))}
    </ul>
  )
}
