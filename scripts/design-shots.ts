// Screenshots of /design at 375, 768 and 1440 px in both themes, for design review.
// Usage: pnpm build && pnpm design:shots   (writes .design-shots/, git-ignored)
// Fails if the page logs a console error or a CSP violation.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { chromium } from '@playwright/test'

const ROOT = join(import.meta.dirname, '..')
const OUT_DIR = join(ROOT, '.design-shots')
const PORT = 4174
const WIDTHS = [375, 768, 1440]
const THEMES = ['dark', 'light'] as const

mkdirSync(OUT_DIR, { recursive: true })
const server = spawn(process.execPath, [join(ROOT, 'scripts/serve-out.ts')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' })
await new Promise<void>((ok) => server.stdout.once('data', () => ok()))

const problems: string[] = []
const browser = await chromium.launch()
try {
  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme, deviceScaleFactor: 1 })
      const page = await context.newPage()
      page.on('console', (m) => {
        if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) problems.push(`${theme} ${width}: ${m.text()}`)
      })
      page.on('response', (r) => {
        if (r.status() >= 400) problems.push(`${theme} ${width}: HTTP ${r.status()} ${new URL(r.url()).pathname}`)
      })
      await page.goto(`http://localhost:${PORT}/design`, { waitUntil: 'networkidle' })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(700) // let the one reveal animation finish
      // Quality bar: no serious or critical axe violations.
      const axe = await new AxeBuilder({ page }).analyze()
      for (const v of axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')) {
        problems.push(`${theme} ${width}: axe ${v.impact} ${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`)
      }
      const file = join(OUT_DIR, `design-${width}-${theme}.png`)
      await page.screenshot({ path: file, fullPage: true })
      console.log(file)
      if (process.env.PARTS) {
        // One image per section, for reviewing details.
        mkdirSync(join(OUT_DIR, 'parts'), { recursive: true })
        const ids = await page.locator('main section[aria-labelledby]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-labelledby') ?? ''))
        for (const id of ids) {
          await page.locator(`section[aria-labelledby="${id}"]`).screenshot({ path: join(OUT_DIR, 'parts', `${width}-${theme}-${id}.png`) })
        }
      }
      await context.close()
    }
  }
} finally {
  await browser.close()
  server.kill()
}

if (problems.length > 0) {
  console.error(`Console errors:\n${problems.join('\n')}`)
  process.exit(1)
}
