'use client'
import { ArrowUpRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/ui/Button'
import { Dialog } from '@/ui/primitives/Dialog'
import { CARD_H, CARD_W, drawShareCard, type CardFonts } from './card'
import { postUrl, type ShareSummary } from './summary'

/** The self-hosted Plex families next/font registered, with their fallbacks. */
function pageFonts(): CardFonts {
  const root = getComputedStyle(document.documentElement)
  return {
    sans: getComputedStyle(document.body).fontFamily || 'sans-serif',
    mono: root.getPropertyValue('--font-plex-mono').trim() || 'monospace',
  }
}

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'))
}

function CardPreview({ summary }: { summary: ShareSummary }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState('')

  useEffect(() => {
    let cancelled = false
    const fonts = pageFonts()
    // Draw once the fonts are ready, so the image never falls back to a system font.
    Promise.all([document.fonts.load(`600 132px ${fonts.sans}`), document.fonts.load(`500 30px ${fonts.mono}`)])
      .catch(() => undefined)
      .then(() => {
        const ctx = canvas.current?.getContext('2d')
        if (ctx && !cancelled) drawShareCard(ctx, summary, fonts)
      })
    return () => {
      cancelled = true
    }
  }, [summary])

  const download = async () => {
    if (!canvas.current) return
    const url = URL.createObjectURL(await toBlob(canvas.current))
    const a = document.createElement('a')
    a.href = url
    a.download = 'pkx-check.png'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setStatus('Downloaded pkx-check.png.')
  }

  const copy = async () => {
    const c = canvas.current
    if (!c || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      setStatus('Your browser can’t copy images. Use Download PNG.')
      return
    }
    try {
      // A promise inside ClipboardItem keeps Safari's user-gesture requirement satisfied.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': toBlob(c) })])
      setStatus('Image copied.')
    } catch {
      setStatus('Your browser can’t copy images. Use Download PNG.')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <canvas
        ref={canvas}
        width={CARD_W}
        height={CARD_H}
        role="img"
        aria-label={`Share image: ${summary.exposed} of ${summary.checked} checked addresses have a public key on-chain. No addresses or amounts.`}
        className="h-auto w-full rounded-sm border border-line"
      />
      <p className="text-sm text-muted">The image shows counts only: no addresses, amounts, keys or transactions. It is made in your browser and isn’t uploaded.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={download}>
          Download PNG
        </Button>
        <Button onClick={copy}>Copy image</Button>
        <a
          href={postUrl(summary)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center gap-1 rounded-sm border border-muted px-4 text-base hover:bg-bg"
        >
          Post on X
          <ArrowUpRight aria-hidden="true" size={16} strokeWidth={1.5} />
          <span className="sr-only"> (opens x.com; attach the image yourself)</span>
        </a>
      </div>
      <p className="text-sm text-muted" aria-live="polite">
        {status || 'Post on X opens a text-only draft. Attach the image yourself.'}
      </p>
    </div>
  )
}

export function ShareDialog({ summary }: { summary: ShareSummary }) {
  return (
    <Dialog title="Share your result" triggerLabel="Share" wide>
      <CardPreview summary={summary} />
    </Dialog>
  )
}
