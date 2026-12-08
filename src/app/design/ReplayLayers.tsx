'use client'
import { useState } from 'react'
import { Button } from '@/ui/Button'
import { KeyLayers, type Layer } from '@/ui/KeyLayers'

export function ReplayLayers({ layers, caption }: { layers: readonly Layer[]; caption: string }) {
  const [run, setRun] = useState(0)
  return (
    <div className="flex flex-col gap-3">
      <KeyLayers key={run} layers={layers} caption={caption} />
      <div>
        <Button variant="quiet" onClick={() => setRun((n) => n + 1)}>Replay the reveal</Button>
      </div>
    </div>
  )
}
