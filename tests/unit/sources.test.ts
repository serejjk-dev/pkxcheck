import { describe, expect, it } from 'vitest'
import { LAST_REVIEWED, SOURCES, formatReviewed } from '@/content/sources'

describe('sources', () => {
  it('are https, unique and described', () => {
    const urls = Object.values(SOURCES).map((s) => s.url)
    expect(new Set(urls).size).toBe(urls.length)
    for (const s of Object.values(SOURCES)) {
      expect(new URL(s.url).protocol).toBe('https:')
      expect(s.note.length).toBeGreaterThan(10)
    }
  })

  it('formats the review date', () => {
    expect(LAST_REVIEWED).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(formatReviewed('2026-12-08')).toBe('8 December 2026')
  })
})
