// Serves out/ locally the way Cloudflare Workers static assets would: applies out/_headers
// (rules are additive, "! Name" detaches, duplicates join with a comma) and serves 404.html.
// For local checks and e2e only. Strips HSTS and upgrade-insecure-requests for plain http.
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { gzipSync } from 'node:zlib'

const OUT = join(import.meta.dirname, '..', 'out')
const PORT = Number(process.env.PORT ?? 4173)

const rules = readFileSync(join(OUT, '_headers'), 'utf8')
  .split('\n\n')
  .map((block) => {
    const [path = '', ...lines] = block.trim().split('\n')
    return { path, lines: lines.map((l) => l.trim()) }
  })

const matches = (pattern: string, path: string) =>
  pattern === path || (pattern.endsWith('/*') && path.startsWith(pattern.slice(0, -1)))

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.xml': 'application/xml',
}

function resolve(path: string): { file: string; status: number } {
  const safe = normalize(path).replace(/^(\.\.[/\\])+/, '')
  const candidates = safe.endsWith('/') ? [join(OUT, safe, 'index.html')] : [join(OUT, safe), join(OUT, `${safe}.html`)]
  for (const file of candidates) if (existsSync(file) && statSync(file).isFile()) return { file, status: 200 }
  return { file: join(OUT, '404.html'), status: 404 }
}

createServer((req, res) => {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname
  const { file, status } = resolve(path)
  const headers: Record<string, string> = {}
  for (const rule of rules) {
    if (!matches(rule.path, path)) continue
    for (const line of rule.lines) {
      if (line.startsWith('! ')) {
        delete headers[line.slice(2)]
        continue
      }
      const i = line.indexOf(': ')
      const name = line.slice(0, i)
      const value = line.slice(i + 2)
      headers[name] = headers[name] ? `${headers[name]}, ${value}` : value
    }
  }
  delete headers['Strict-Transport-Security']
  if (headers['Content-Security-Policy']) {
    headers['Content-Security-Policy'] = headers['Content-Security-Policy'].replace('; upgrade-insecure-requests', '')
  }
  const type = TYPES[extname(file)] ?? 'application/octet-stream'
  const body = readFileSync(file)
  // Compress text like Cloudflare does, so size and timing checks are realistic.
  if (/gzip/.test(String(req.headers['accept-encoding'])) && /text|javascript|json|svg/.test(type)) {
    res.writeHead(status, { ...headers, 'Content-Type': type, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' })
    res.end(gzipSync(body))
    return
  }
  res.writeHead(status, { ...headers, 'Content-Type': type })
  res.end(body)
}).listen(PORT, () => console.log(`serving out/ on http://localhost:${PORT}`))
