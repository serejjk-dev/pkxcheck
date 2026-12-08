'use client'
import * as T from '@radix-ui/react-tabs'
import type { ReactNode } from 'react'

export function Tabs({ label, tabs }: { label: string; tabs: readonly { id: string; title: string; content: ReactNode }[] }) {
  return (
    <T.Root defaultValue={tabs[0]?.id} className="flex flex-col gap-4">
      <T.List aria-label={label} className="flex gap-6 border-b border-line">
        {tabs.map((t) => (
          <T.Trigger
            key={t.id}
            value={t.id}
            className="-mb-px border-b-2 border-transparent pb-2 text-base text-muted hover:text-text data-[state=active]:border-text data-[state=active]:text-text"
          >
            {t.title}
          </T.Trigger>
        ))}
      </T.List>
      {tabs.map((t) => (
        <T.Content key={t.id} value={t.id}>
          {t.content}
        </T.Content>
      ))}
    </T.Root>
  )
}
