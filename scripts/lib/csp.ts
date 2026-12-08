import { createHash } from 'node:crypto'

// Next.js static export cannot use nonces (they need a server) and its "without nonces"
// recipe uses 'unsafe-inline'. Instead we hash every inline <script> of each exported
// HTML file and emit a per-page CSP into Cloudflare's _headers file.
// See node_modules/next/dist/docs/app/guides/content-security-policy.md

/** Cloudflare _headers limits: https://developers.cloudflare.com/workers/static-assets/headers/ */
export const MAX_HEADER_LINE = 2000
export const MAX_HEADER_RULES = 100

export function hashInlineScript(body: string): string {
  return `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`
}

const SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi

export function extractInlineScripts(html: string): string[] {
  const bodies: string[] = []
  for (const match of html.matchAll(SCRIPT_RE)) {
    const attrs = match[1] ?? ''
    if (/\bsrc\s*=/i.test(attrs)) continue
    bodies.push(match[2] ?? '')
  }
  return bodies
}

/**
 * Parses PKX_EXTRA_CONNECT_SRC (space-separated origins of a self-hosted Esplora/RPC).
 * Anything that is not a bare http(s) origin is rejected, so the value cannot inject
 * other CSP directives or widen connect-src with wildcards or paths.
 */
export function parseExtraOrigins(raw: string | undefined): string[] {
  if (raw === undefined) return []
  const tokens = raw.split(/\s+/).filter((t) => t.length > 0)
  return tokens.map((token) => {
    if (!/^https?:\/\/[a-z0-9.-]+(:\d{1,5})?\/?$/i.test(token)) {
      throw new Error(`PKX_EXTRA_CONNECT_SRC: "${token}" is not a bare http(s) origin`)
    }
    return new URL(token).origin
  })
}

export interface CspInput {
  readonly scriptHashes: readonly string[]
  readonly endpoints: readonly string[]
  readonly extraOrigins: readonly string[]
}

export function buildCsp({ scriptHashes, endpoints, extraOrigins }: CspInput): string {
  const hashes = [...new Set(scriptHashes)].sort()
  const connect = [...new Set([...endpoints.map((e) => new URL(e).origin), ...extraOrigins])]
  return [
    "default-src 'none'",
    ["script-src 'self'", ...hashes].join(' '),
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    ["connect-src 'self'", ...connect].join(' '),
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    // require-trusted-types-for 'script' was tried and dropped: Next's chunk loader
    // assigns script.src from plain strings, so every page broke.
    'upgrade-insecure-requests',
  ].join('; ')
}

/** Maps an exported HTML file (relative to out/) to the URL path Cloudflare serves it at. */
export function htmlPathToRoute(file: string): string {
  const path = file.split('\\').join('/')
  if (path === 'index.html') return '/'
  if (path.endsWith('/index.html')) return `/${path.slice(0, -'index.html'.length)}`
  return `/${path.slice(0, -'.html'.length)}`
}

const SECURITY_HEADERS = [
  'X-Content-Type-Options: nosniff',
  'Referrer-Policy: no-referrer',
  'X-Frame-Options: DENY',
  'Cross-Origin-Opener-Policy: same-origin',
  'Cross-Origin-Resource-Policy: same-origin',
  'Strict-Transport-Security: max-age=63072000; includeSubDomains',
  'Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), hid=()',
]

export interface PageCsp {
  readonly route: string
  readonly csp: string
}

/**
 * Cloudflare joins duplicate headers with a comma when several rules match, which would
 * produce two policies. Each page rule therefore detaches the fallback CSP first
 * ("! Content-Security-Policy") and must come after the /* rule.
 */
export function buildHeadersFile({ fallbackCsp, pages }: { fallbackCsp: string; pages: readonly PageCsp[] }): string {
  const blocks = [
    ['/*', ...SECURITY_HEADERS.map((h) => `  ${h}`), `  Content-Security-Policy: ${fallbackCsp}`],
    ...pages.map((p) => [p.route, '  ! Content-Security-Policy', `  Content-Security-Policy: ${p.csp}`]),
    // Hashed file names never change: cache them for a year.
    ['/_next/static/*', '  Cache-Control: public, max-age=31536000, immutable'],
  ]
  if (blocks.length > MAX_HEADER_RULES) {
    throw new Error(`_headers: ${blocks.length} rules exceed the Cloudflare limit of ${MAX_HEADER_RULES}`)
  }
  for (const line of blocks.flat()) {
    if (line.length > MAX_HEADER_LINE) {
      throw new Error(`_headers: a line of ${line.length} chars exceeds the ${MAX_HEADER_LINE} char limit`)
    }
  }
  return blocks.map((b) => b.join('\n')).join('\n\n')
}

/**
 * style-src is 'self' only: inline <style> elements and style="" attributes would be
 * blocked by the browser, so the build fails on them instead of shipping a broken page.
 */
export function findInlineStyles(html: string): string[] {
  const found: string[] = []
  for (const m of html.matchAll(/<style\b[^>]*>|\sstyle\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi)) {
    found.push(m[0].trim())
  }
  return found
}

/**
 * Resources the page would load from another origin: scripts, stylesheets, preloads, fonts,
 * images, frames, media. Plain <a href> links are navigation and are allowed.
 * Privacy rule: no third-party scripts; fonts are self-hosted.
 */
export function findExternalResources(html: string): string[] {
  const found: string[] = []
  const tags = /<(script|link|img|iframe|source|video|audio|embed|object)\b[^>]*>/gi
  for (const m of html.matchAll(tags)) {
    const tag = m[0]
    for (const a of tag.matchAll(/\s(src|href|srcset|data|poster)\s*=\s*("([^"]*)"|'([^']*)')/gi)) {
      const value = a[3] ?? a[4] ?? ''
      if (/^(https?:)?\/\//i.test(value.trim())) found.push(`${m[1]}: ${value}`)
    }
  }
  return found
}
