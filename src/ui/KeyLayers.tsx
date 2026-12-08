import { Fragment } from 'react'
import { groupsOf4, shortenMiddle } from './format'

// The signature element (DESIGN.md): address → hash → public key.
// shown: public by nature (address, hash). hidden: not on-chain (hatched plate).
// revealed: the plate slides away once and shows the key. unknown: can't tell (muted plate).
export type LayerState = 'shown' | 'hidden' | 'revealed' | 'unknown'

export interface Layer {
  readonly label: string
  readonly value?: string
  /** Shown instead of a value we don't have (an EVM key, a script summary). */
  readonly note?: string
  readonly state: LayerState
}

const PLATE_TONE: Record<LayerState, string> = {
  shown: '',
  hidden: 'text-hidden',
  revealed: 'text-exposed',
  unknown: 'text-muted',
}

const PLATE_TEXT: Record<LayerState, string> = {
  shown: '',
  hidden: 'not on-chain',
  revealed: '',
  unknown: 'unknown',
}

function Value({ value }: { value: string }) {
  const { head, tail } = shortenMiddle(value, 4)
  return (
    <span className="groups font-mono" translate="no">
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
    </span>
  )
}

function LayerCell({ layer, instant }: { layer: Layer; instant: boolean }) {
  const covered = layer.state === 'hidden' || layer.state === 'unknown'
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-sm text-muted">{layer.label}</span>
      <div
        data-state={layer.state}
        data-instant={instant || undefined}
        className={`layer h-8 truncate px-1 text-sm leading-8 ${
          layer.state === 'revealed' ? 'border-b-2 border-exposed text-exposed' : 'border-b border-line'
        }`}
      >
        {layer.value && !covered && <Value value={layer.value} />}
        {!layer.value && layer.note && !covered && <span>{layer.note}</span>}
        {covered && <span className="sr-only">{PLATE_TEXT[layer.state]}</span>}
        {layer.state !== 'shown' && (
          <span aria-hidden="true" className={`layer-plate hatch bg-surface ${PLATE_TONE[layer.state]}`} />
        )}
      </div>
    </div>
  )
}

export function KeyLayers({ layers, caption, instant = false }: { layers: readonly Layer[]; caption?: string; instant?: boolean }) {
  return (
    <figure className="flex flex-col gap-2">
      <div className="flex items-end">
        {layers.map((layer, i) => (
          <Fragment key={layer.label}>
            {i > 0 && (
              <span aria-hidden="true" className="block h-8 w-3 shrink-0 sm:w-4">
                <span className="mt-[15px] block h-px bg-line" />
              </span>
            )}
            <LayerCell layer={layer} instant={instant} />
          </Fragment>
        ))}
      </div>
      {caption && <figcaption className="text-sm text-muted">{caption}</figcaption>}
    </figure>
  )
}
