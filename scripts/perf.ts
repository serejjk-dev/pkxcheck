// Page performance under Lighthouse's mobile conditions (Slow 4G: 150 ms RTT, 1.6 Mbit/s down,
// 750 kbit/s up; CPU slowed 4×; 412×823 viewport). Target: LCP under 2 s.
// Measures LCP, CLS, total blocking time (long tasks over 50 ms) and bytes transferred.
// Usage: pnpm build && pnpm perf
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const ROOT = join(import.meta.dirname, '..')
const PORT = 4178
const PAGES = ['/', '/method', '/learn', '/privacy']
const LCP_LIMIT_MS = 2000
const RUNS = 3

const server = spawn(process.execPath, [join(ROOT, 'scripts/serve-out.ts')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' })
await new Promise<void>((ok) => server.stdout.once('data', () => ok()))

const failures: string[] = []
const browser = await chromium.launch()
try {
  for (const path of PAGES) {
    const lcps: number[] = []
    let last = { cls: 0, tbt: 0, bytes: 0, jsBytes: 0 }
    for (let run = 0; run < RUNS; run++) {
      const context = await browser.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
      const page = await context.newPage()
      const cdp = await context.newCDPSession(page)
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 150,
        downloadThroughput: (1638.4 * 1024) / 8,
        uploadThroughput: (750 * 1024) / 8,
      })
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      let bytes = 0
      let jsBytes = 0
      cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength))
      const types = new Map<string, string>()
      cdp.on('Network.responseReceived', (e) => types.set(e.requestId, e.type))
      cdp.on('Network.loadingFinished', (e) => {
        if (types.get(e.requestId) === 'Script') jsBytes += e.encodedDataLength
      })
      await page.addInitScript(() => {
        const w = window as unknown as { __lcp: number; __cls: number; __tbt: number }
        w.__lcp = 0
        w.__cls = 0
        w.__tbt = 0
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) w.__lcp = e.startTime
        }).observe({ type: 'largest-contentful-paint', buffered: true })
        new PerformanceObserver((l) => {
          for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
            if (!e.hadRecentInput) w.__cls += e.value
          }
        }).observe({ type: 'layout-shift', buffered: true })
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) w.__tbt += Math.max(0, e.duration - 50)
        }).observe({ type: 'longtask', buffered: true })
      })
      await page.goto(`http://localhost:${PORT}${path}`, { waitUntil: 'networkidle' })
      await page.waitForTimeout(1500)
      const m = await page.evaluate(() => {
        const w = window as unknown as { __lcp: number; __cls: number; __tbt: number }
        return { lcp: w.__lcp, cls: w.__cls, tbt: w.__tbt }
      })
      lcps.push(m.lcp)
      last = { cls: m.cls, tbt: m.tbt, bytes, jsBytes }
      await context.close()
    }
    const lcp = [...lcps].sort((a, b) => a - b)[Math.floor(RUNS / 2)] ?? 0
    console.log(
      `${path.padEnd(10)} LCP ${Math.round(lcp)} ms (median of ${RUNS})  CLS ${last.cls.toFixed(3)}  TBT ${Math.round(last.tbt)} ms  ` +
        `transfer ${(last.bytes / 1024).toFixed(0)} KB (JS ${(last.jsBytes / 1024).toFixed(0)} KB)`,
    )
    if (lcp >= LCP_LIMIT_MS) failures.push(`${path}: LCP ${Math.round(lcp)} ms ≥ ${LCP_LIMIT_MS} ms`)
    if (last.cls > 0.1) failures.push(`${path}: CLS ${last.cls.toFixed(3)} > 0.1`)
  }
} finally {
  await browser.close()
  server.kill()
}
if (failures.length > 0) {
  console.error(failures.join('\n'))
  process.exit(1)
}
