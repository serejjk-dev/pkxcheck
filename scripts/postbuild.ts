// Runs after `next build` (static export). Writes out/_headers (per-page hash CSP plus
// security headers) and out/_redirects (/go/* partner links). Node >= 24 strips types.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { API_ENDPOINTS } from '../src/config/endpoints.ts'
import { monetization, placeholdersIn } from '../src/config/monetization.config.ts'
import {
  buildCsp,
  buildHeadersFile,
  extractInlineScripts,
  findExternalResources,
  findInlineStyles,
  hashInlineScript,
  htmlPathToRoute,
  parseExtraOrigins,
  type PageCsp,
} from './lib/csp.ts'
import { buildRedirectsFile, buildSecurityTxt } from './lib/redirects.ts'
import { SITE } from '../src/config/site.ts'

const OUT = join(import.meta.dirname, '..', 'out')

// A release build must not ship placeholder donation addresses or contacts.
const placeholders = placeholdersIn(monetization)
if (process.env.PKX_RELEASE === '1' && placeholders.length > 0) {
  throw new Error(`Release build with placeholders in monetization.config.ts: ${placeholders.join(', ')}`)
}
if (placeholders.length > 0) console.warn(`postbuild: placeholders to replace before release: ${placeholders.join(', ')}`)

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && e.name.endsWith('.html'))
    .map((e) => relative(OUT, join(e.parentPath, e.name)))
    .sort()
}

const extraOrigins = parseExtraOrigins(process.env.PKX_EXTRA_CONNECT_SRC)
const cspFor = (html: string) =>
  buildCsp({ scriptHashes: extractInlineScripts(html).map(hashInlineScript), endpoints: API_ENDPOINTS, extraOrigins })

const pages: PageCsp[] = []
let fallbackCsp = buildCsp({ scriptHashes: [], endpoints: API_ENDPOINTS, extraOrigins })
for (const file of htmlFiles(OUT)) {
  const html = readFileSync(join(OUT, file), 'utf8')
  const styles = findInlineStyles(html)
  if (styles.length > 0) {
    throw new Error(`${file}: inline styles are blocked by CSP (style-src 'self'): ${styles.slice(0, 3).join(', ')}`)
  }
  const external = findExternalResources(html)
  if (external.length > 0) throw new Error(`${file}: loads from another origin (third-party resources are not allowed): ${external.slice(0, 3).join(', ')}`)
  const csp = cspFor(html)
  // Cloudflare serves 404.html for unknown paths, so its hashes form the fallback policy.
  if (file === '404.html') fallbackCsp = csp
  else pages.push({ route: htmlPathToRoute(file), csp })
}

writeFileSync(join(OUT, '_headers'), `${buildHeadersFile({ fallbackCsp, pages })}\n`)
writeFileSync(join(OUT, '_redirects'), buildRedirectsFile(monetization.partners))
console.log(`postbuild: CSP for ${pages.length} page(s) + 404 fallback; ${extraOrigins.length} extra origin(s)`)

// RFC 9116: how to report a vulnerability.
mkdirSync(join(OUT, '.well-known'), { recursive: true })
writeFileSync(join(OUT, '.well-known', 'security.txt'), buildSecurityTxt(SITE))
