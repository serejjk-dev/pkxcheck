// Product copy rules (DESIGN.md "Copy"): no em dashes, "…" not "...", no banned words.
// Scans UI source with comments removed; spread syntax (...x) is not text.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '../../src')
const DIRS = ['app', 'features', 'ui', 'core/input']

function files(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.(ts|tsx)$/.test(e.name))
    .map((e) => join(e.parentPath, e.name))
}

const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

const sources = DIRS.flatMap(files).map((f) => ({ f: f.slice(ROOT.length + 1), code: strip(readFileSync(f, 'utf8')) }))

describe('product copy', () => {
  it('has no em dashes', () => {
    expect(sources.filter((s) => s.code.includes('—')).map((s) => s.f)).toEqual([])
  })

  it('uses … instead of ...', () => {
    expect(sources.filter((s) => /\.\.\.(?=[\s'"`<)]|$)/m.test(s.code)).map((s) => s.f)).toEqual([])
  })

  it('has no banned phrases', () => {
    const banned = /secure your future|ai-powered|\bguaranteed\b|\bhack(ed)? proof\b/i
    expect(sources.filter((s) => banned.test(s.code)).map((s) => s.f)).toEqual([])
  })

  it('says "safe" or "secure" only in the quoted warning or as a negation', () => {
    const hits = sources.flatMap((s) =>
      [...s.code.matchAll(/[^\n]*\b(safe|secure)\b[^\n]*/gi)].map((m) => `${s.f}: ${m[0].trim()}`),
    )
    const allowed = [/‘secure’/, /None of them means “safe”/]
    expect(hits.filter((h) => !allowed.some((a) => a.test(h)))).toEqual([])
  })
})
