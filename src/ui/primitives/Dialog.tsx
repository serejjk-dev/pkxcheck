'use client'
import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button } from '../Button'

// Native <dialog> with showModal(): focus stays inside, Esc closes, the page behind is inert,
// and focus returns to the trigger. Radix Dialog was dropped: its scroll lock injects a <style>
// element, which the CSP (style-src 'self') blocks. Scroll lock is CSS: html:has(dialog[open]).
export function Dialog({
  triggerLabel,
  title,
  children,
  wide = false,
}: {
  triggerLabel: string
  title: string
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const titleId = useId()

  useEffect(() => {
    if (open && ref.current && !ref.current.open) ref.current.showModal()
  }, [open])

  return (
    <>
      <Button onClick={() => setOpen(true)} aria-haspopup="dialog">
        {triggerLabel}
      </Button>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        // A click on the backdrop lands on the <dialog> itself; the content wrapper fills it.
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close()
        }}
        className={`m-auto max-h-[85dvh] overscroll-contain rounded-md border border-line bg-surface p-0 text-text backdrop:bg-bg/80 ${
          wide ? 'w-[min(94vw,880px)]' : 'w-[min(92vw,560px)]'
        }`}
      >
        {open && (
          <div className="flex flex-col gap-4 p-6">
            <div className="flex items-start justify-between gap-4">
              <h2 id={titleId} className="text-xl font-semibold">
                {title}
              </h2>
              <button type="button" aria-label="Close" onClick={() => ref.current?.close()} className="-m-2 rounded-sm p-2 text-muted hover:text-text">
                <X aria-hidden="true" size={18} strokeWidth={1.5} />
              </button>
            </div>
            <div className="flex flex-col gap-3 text-base text-text">{children}</div>
          </div>
        )}
      </dialog>
    </>
  )
}
