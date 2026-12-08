import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// WCAG 2.2 relative luminance and contrast ratio: https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

const css = readFileSync(new URL('../../../src/styles/tokens.css', import.meta.url), 'utf8')
const themeBlocks = { dark: css.split('@media')[0] ?? '', light: css.split('@media')[1] ?? '' }
const tokens = (block: string) =>
  Object.fromEntries([...block.matchAll(/--([a-z]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]])) as Record<
    string,
    string
  >

// The design token values (DESIGN.md), so a typo in tokens.css cannot slip through.
const DESIGN_TOKENS = {
  dark: { bg: '#101418', surface: '#171d23', line: '#2a333d', text: '#e8edf2', muted: '#93a1af', exposed: '#ffb02e', hidden: '#7fb2d9', error: '#ff7a70' },
  light: { bg: '#f4f6f8', surface: '#ffffff', line: '#d5dce3', text: '#131a21', muted: '#55636f', exposed: '#8a5300', hidden: '#1f5f8b', error: '#b3261e' },
}

describe.each(['dark', 'light'] as const)('%s theme', (theme) => {
  const t = tokens(themeBlocks[theme])

  it('matches DESIGN.md', () => {
    expect(t).toEqual(DESIGN_TOKENS[theme])
  })

  it.each(['text', 'muted', 'exposed', 'hidden', 'error'])('%s text passes WCAG AA (4.5:1) on bg and surface', (fg) => {
    expect(contrast(t[fg]!, t.bg!)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(t[fg]!, t.surface!)).toBeGreaterThanOrEqual(4.5)
  })

  it('control borders use muted (3:1 for UI components), because line is too faint', () => {
    expect(contrast(t.muted!, t.surface!)).toBeGreaterThanOrEqual(3)
    expect(contrast(t.line!, t.bg!)).toBeLessThan(3)
  })

  it('the inverted Check button (bg on text) passes AA', () => {
    expect(contrast(t.bg!, t.text!)).toBeGreaterThanOrEqual(4.5)
  })
})
