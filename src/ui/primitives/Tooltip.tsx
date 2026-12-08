'use client'
import * as T from '@radix-ui/react-tooltip'
import type { ReactNode } from 'react'

export const TooltipProvider = T.Provider

export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  return (
    <T.Root delayDuration={300}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content sideOffset={6} className="z-20 rounded-sm border border-line bg-surface px-2 py-1 text-sm text-text">
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  )
}
