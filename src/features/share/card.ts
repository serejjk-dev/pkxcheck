// Draws the share card (1600×900, DESIGN.md "Share card") on any 2D context. Pure drawing: the only input
// is a ShareSummary, which holds no addresses, balances, keys or txids.

import { headline, type KeyState, type ShareSummary } from './summary'

export const CARD_W = 1600
export const CARD_H = 900

/** Dark theme tokens (src/styles/tokens.css); the card is always dark. */
export const CARD_COLORS = {
  bg: '#101418',
  surface: '#171d23',
  line: '#2a333d',
  text: '#e8edf2',
  muted: '#93a1af',
  exposed: '#ffb02e',
  hidden: '#7fb2d9',
} as const

/** The part of CanvasRenderingContext2D the card uses; lets tests record every call. */
export interface CardContext {
  fillStyle: string | CanvasGradient | CanvasPattern
  strokeStyle: string | CanvasGradient | CanvasPattern
  lineWidth: number
  font: string
  textBaseline: CanvasTextBaseline
  fillRect(x: number, y: number, w: number, h: number): void
  fillText(text: string, x: number, y: number): void
  measureText(text: string): { width: number }
  save(): void
  restore(): void
  beginPath(): void
  rect(x: number, y: number, w: number, h: number): void
  clip(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  stroke(): void
}

export interface CardFonts {
  readonly sans: string
  readonly mono: string
}

/** Dense 135° hatching, as on the site: 1 px lines every 3.5 px (scaled ×2 for the card). */
function hatch(ctx: CardContext, x: number, y: number, w: number, h: number, color: string) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.fillStyle = CARD_COLORS.bg
  ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let d = -h; d < w + h; d += 7) {
    ctx.moveTo(x + d, y + h)
    ctx.lineTo(x + d + h, y)
  }
  ctx.stroke()
  ctx.restore()
}

function keySegment(ctx: CardContext, state: KeyState, x: number, y: number, w: number, h: number) {
  if (state === 'revealed') {
    ctx.fillStyle = CARD_COLORS.exposed
    ctx.fillRect(x, y, w, h)
  } else {
    hatch(ctx, x, y, w, h, state === 'hidden' ? CARD_COLORS.hidden : CARD_COLORS.muted)
  }
}

/** One row of key layers: address → hash → key. */
function layerBar(ctx: CardContext, state: KeyState, x: number, y: number, w: number, h: number) {
  const gap = Math.max(6, Math.round(h * 0.35))
  const addr = Math.round(w * 0.36)
  const hash = Math.round(w * 0.22)
  const key = w - addr - hash - gap * 2
  ctx.fillStyle = CARD_COLORS.line
  ctx.fillRect(x, y, addr, h)
  ctx.fillRect(x + addr + gap, y, hash, h)
  keySegment(ctx, state, x + addr + hash + gap * 2, y, key, h)
}

function wrap(ctx: CardContext, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

export function drawShareCard(ctx: CardContext, s: ShareSummary, fonts: CardFonts): void {
  const pad = 96
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = CARD_COLORS.bg
  ctx.fillRect(0, 0, CARD_W, CARD_H)

  // Logo: two solid bars and a hatched key plate, then the wordmark.
  ctx.fillStyle = CARD_COLORS.text
  ctx.fillRect(pad, pad, 12, 26)
  ctx.fillRect(pad + 16, pad, 12, 26)
  hatch(ctx, pad + 32, pad, 26, 26, CARD_COLORS.exposed)
  ctx.font = `600 34px ${fonts.sans}`
  ctx.fillText('PKX', pad + 74, pad + 25)

  // Headline: the count is the one big thing on the card.
  const h = headline(s)
  const left = 680
  ctx.fillStyle = s.exposed > 0 ? CARD_COLORS.exposed : CARD_COLORS.text
  ctx.font = `600 132px ${fonts.sans}`
  ctx.fillText(h.big, pad, 330)
  ctx.fillStyle = CARD_COLORS.text
  ctx.font = `400 46px ${fonts.sans}`
  wrap(ctx, h.rest, left - pad).forEach((l, i) => ctx.fillText(l, pad, 410 + i * 58))

  // Legend: shape and label, never color alone.
  const legend: [KeyState, string][] = [
    ['revealed', 'Key public'],
    ['hidden', 'Not revealed'],
    ['unknown', 'Can’t tell'],
  ]
  ctx.font = `400 26px ${fonts.sans}`
  legend.forEach(([state, label], i) => {
    const y = 580 + i * 44
    keySegment(ctx, state, pad, y - 20, 40, 22)
    ctx.fillStyle = CARD_COLORS.muted
    ctx.fillText(label, pad + 56, y)
  })

  // Footer: domain and date; "Example data" when it is.
  ctx.fillStyle = CARD_COLORS.text
  ctx.font = `500 30px ${fonts.mono}`
  ctx.fillText(s.domain, pad, CARD_H - pad)
  const domainWidth = ctx.measureText(s.domain).width
  ctx.fillStyle = CARD_COLORS.muted
  ctx.font = `400 26px ${fonts.sans}`
  const dateText = s.example ? `${s.date} · Example data` : s.date
  ctx.fillText(dateText, pad + domainWidth + 28, CARD_H - pad)

  // Key layers: one bar per checked address.
  const bx = 800
  const bw = CARD_W - pad - bx
  const top = pad
  const avail = CARD_H - pad * 2
  const n = Math.max(1, s.keys.length)
  const pitch = Math.min(72, avail / n)
  const bh = Math.max(10, Math.round(pitch * 0.55))
  const start = top + (avail - pitch * n) / 2
  s.keys.forEach((k, i) => layerBar(ctx, k, bx, Math.round(start + i * pitch + (pitch - bh) / 2), bw, bh))
}
