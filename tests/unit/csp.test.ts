import { describe, expect, it } from 'vitest'
import {
  buildCsp,
  buildHeadersFile,
  extractInlineScripts,
  findInlineStyles,
  hashInlineScript,
  htmlPathToRoute,
  parseExtraOrigins,
} from '../../scripts/lib/csp.ts'

describe('hashInlineScript', () => {
  it('matches the CSP3 spec example', () => {
    // https://www.w3.org/TR/CSP3/#grammardef-hash-source (example for "alert('Hello, world.');")
    expect(hashInlineScript("alert('Hello, world.');")).toBe(
      "'sha256-qznLcsROx4GACP2dm0UCKCzCG+HiZ1guq6ZZDob/Tng='",
    )
  })
})

describe('extractInlineScripts', () => {
  it('returns inline script bodies exactly and skips external scripts', () => {
    const html =
      '<script src="/_next/a.js" async=""></script>' +
      '<script>self.__next_f.push([1,"x"])</script>' +
      '<script id="b" type="text/javascript">\n  a()\n</script>' +
      '<SCRIPT SRC="/b.js"></SCRIPT>'
    expect(extractInlineScripts(html)).toEqual(['self.__next_f.push([1,"x"])', '\n  a()\n'])
  })
})

describe('parseExtraOrigins', () => {
  it('returns normalized origins', () => {
    expect(parseExtraOrigins(' https://node.example:3000  http://192.168.1.5:3002 ')).toEqual([
      'https://node.example:3000',
      'http://192.168.1.5:3002',
    ])
  })
  it('returns nothing for empty input', () => {
    expect(parseExtraOrigins(undefined)).toEqual([])
    expect(parseExtraOrigins('  ')).toEqual([])
  })
  it.each([
    'https://node.example/api',
    'https://*.example',
    "https://a.example';script-src *",
    'https://a.example;',
    'wss://a.example',
    'javascript:alert(1)',
    'node.example',
  ])('rejects %s', (bad) => {
    expect(() => parseExtraOrigins(bad)).toThrow()
  })
})

describe('buildCsp', () => {
  const csp = buildCsp({
    scriptHashes: ["'sha256-b'", "'sha256-a'", "'sha256-a'"],
    endpoints: ['https://mempool.space/api', 'https://blockstream.info/api'],
    extraOrigins: ['https://node.example'],
  })
  const directive = (name: string) => csp.split('; ').find((d) => d.startsWith(`${name} `))

  it('denies by default and never allows inline or eval', () => {
    expect(directive('default-src')).toBe("default-src 'none'")
    expect(csp).not.toContain('unsafe-inline')
    expect(csp).not.toContain('unsafe-eval')
    expect(directive('frame-ancestors')).toBe("frame-ancestors 'none'")
    expect(directive('object-src')).toBe("object-src 'none'")
    expect(directive('base-uri')).toBe("base-uri 'none'")
  })
  it('allows only listed script hashes, sorted and unique', () => {
    expect(directive('script-src')).toBe("script-src 'self' 'sha256-a' 'sha256-b'")
  })
  it('limits connect-src to self, API origins and self-host extras', () => {
    expect(directive('connect-src')).toBe(
      "connect-src 'self' https://mempool.space https://blockstream.info https://node.example",
    )
  })
})

describe('htmlPathToRoute', () => {
  it.each([
    ['index.html', '/'],
    ['method.html', '/method'],
    ['learn/index.html', '/learn/'],
    ['learn/what-is-p2tr.html', '/learn/what-is-p2tr'],
  ])('%s → %s', (file, route) => {
    expect(htmlPathToRoute(file)).toBe(route)
  })
})

describe('buildHeadersFile', () => {
  const pages = [
    { route: '/', csp: "default-src 'none'; script-src 'self' 'sha256-a'" },
    { route: '/method', csp: "default-src 'none'; script-src 'self' 'sha256-b'" },
  ]
  const file = buildHeadersFile({ fallbackCsp: "default-src 'none'", pages })

  it('sets security headers for every path', () => {
    const base = `${file.split('\n\n')[0] ?? ''}\n`
    expect(base.startsWith('/*\n')).toBe(true)
    for (const h of [
      'X-Content-Type-Options: nosniff',
      'Referrer-Policy: no-referrer',
      'X-Frame-Options: DENY',
      'Cross-Origin-Opener-Policy: same-origin',
      "Content-Security-Policy: default-src 'none'",
    ]) {
      expect(base).toContain(`  ${h}\n`)
    }
  })
  it('replaces (not joins) the fallback CSP on each page: detach comes before the new value', () => {
    const block = file.split('\n\n').find((b) => b.startsWith('/method\n')) ?? ''
    expect(block).toBe(
      "/method\n  ! Content-Security-Policy\n  Content-Security-Policy: default-src 'none'; script-src 'self' 'sha256-b'",
    )
    expect(file.indexOf('/method\n')).toBeGreaterThan(file.indexOf('/*\n'))
  })
  it('enforces Cloudflare limits: 2000 chars per line, 100 rules', () => {
    const long = { route: '/x', csp: 'a'.repeat(2000) }
    expect(() => buildHeadersFile({ fallbackCsp: "default-src 'none'", pages: [long] })).toThrow(/2000/)
    const many = Array.from({ length: 100 }, (_, i) => ({ route: `/p${i}`, csp: "default-src 'none'" }))
    expect(() => buildHeadersFile({ fallbackCsp: "default-src 'none'", pages: many })).toThrow(/100/)
  })
})

describe('findInlineStyles', () => {
  it('finds <style> elements and style attributes', () => {
    expect(findInlineStyles('<div style="color:red"><style>a{}</style></div>')).toEqual([
      'style="color:red"',
      '<style>',
    ])
  })
  it('ignores stylesheet links and the word "style" in text or other attributes', () => {
    expect(findInlineStyles('<link rel="stylesheet" href="/a.css"><p data-style="x">style</p>')).toEqual([])
  })
})

describe('findExternalResources', () => {
  it('flags scripts, styles, fonts, images and frames from other origins', async () => {
    const { findExternalResources } = await import('../../scripts/lib/csp.ts')
    const html = [
      '<script src="https://cdn.example/x.js"></script>',
      '<link rel="stylesheet" href="//fonts.example/css">',
      '<link rel="preload" as="font" href="/_next/static/media/a.woff2">',
      '<img src="https://img.example/a.png">',
      '<iframe src="https://frame.example/"></iframe>',
      '<a href="https://github.com/x">link</a>',
      '<script src="/_next/static/chunks/a.js"></script>',
    ].join('')
    expect(findExternalResources(html)).toEqual([
      'script: https://cdn.example/x.js',
      'link: //fonts.example/css',
      'img: https://img.example/a.png',
      'iframe: https://frame.example/',
    ])
  })
})

describe('static asset caching', () => {
  it('caches hashed Next files for a year, immutable', async () => {
    const { buildHeadersFile } = await import('../../scripts/lib/csp.ts')
    const file = buildHeadersFile({ fallbackCsp: "default-src 'none'", pages: [] })
    expect(file).toContain('/_next/static/*\n  Cache-Control: public, max-age=31536000, immutable')
  })
})
