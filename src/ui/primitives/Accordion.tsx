'use client'
import * as A from '@radix-ui/react-accordion'
import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'

export const AccordionRoot = A.Root

export function AccordionItem({ value, header, children }: { value: string; header: ReactNode; children: ReactNode }) {
  return (
    <A.Item value={value} className="border-b border-line last:border-b-0">
      <A.Header asChild>
        <div>
          <A.Trigger className="group flex w-full items-center justify-between gap-3 py-3 text-left">
            <span className="min-w-0 flex-1">{header}</span>
            <ChevronDown aria-hidden="true" size={16} strokeWidth={1.5} className="shrink-0 text-muted transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none" />
          </A.Trigger>
        </div>
      </A.Header>
      <A.Content className="pb-4">{children}</A.Content>
    </A.Item>
  )
}
