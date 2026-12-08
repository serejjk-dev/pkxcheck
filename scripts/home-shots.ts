// Screenshots of the check screen (/) in its main states and of the text pages, at 375, 768 and
// 1440 px, both themes.
// Results use "Try an example" (fixtures, no network). Fails on console errors, CSP violations
// or serious/critical axe findings. Usage: pnpm build && pnpm home:shots  (writes .design-shots/)
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { chromium, type Page } from '@playwright/test'
import { BIP39_12 } from '../tests/fixtures/vectors.ts'
import { monetization } from '../src/config/monetization.config.ts'

const ROOT = join(import.meta.dirname, '..')
const OUT_DIR = join(ROOT, '.design-shots')
const PORT = 4176
const WIDTHS = [375, 768, 1440]
const THEMES = ['dark', 'light'] as const

const field = (page: Page) => page.locator('#addresses')

const STATES: Record<string, (page: Page) => Promise<void>> = {
  empty: async () => {},
  typed: async (page) => {
    await page.getByRole('button', { name: 'Try an example' }).click()
    await page.getByText(/addresses checked/).waitFor()
    // Same lines, plus a typo, a duplicate and an unsupported line, without running a check.
    const text = await field(page).inputValue()
    const first = text.split('\n')[0] ?? ''
    await page.reload()
    await field(page).fill(`${text}\n${first.slice(0, -1)}${first.endsWith('q') ? 'p' : 'q'}\n${first}\nhello`)
  },
  secret: async (page) => {
    await field(page).fill(BIP39_12)
  },
  results: async (page) => {
    await page.getByRole('button', { name: 'Try an example' }).click()
    await page.getByText('4 addresses checked · 1 needs action').waitFor()
    await page.waitForTimeout(700) // the reveal animation
  },
  share: async (page) => {
    await page.getByRole('button', { name: 'Try an example' }).click()
    await page.getByText('4 addresses checked · 1 needs action').waitFor()
    await page.getByRole('button', { name: 'Share' }).click()
    await page.getByRole('img', { name: /Share image/ }).waitFor()
    await page.waitForTimeout(300)
    // Keep the card itself once, at full size, for review.
    if (!process.env.CARD_SAVED) {
      process.env.CARD_SAVED = '1'
      const data = await page
        .getByRole('img', { name: /Share image/ })
        .evaluate((c: HTMLCanvasElement) => c.toDataURL('image/png').split(',')[1] ?? '')
      writeFileSync(join(OUT_DIR, 'share-card.png'), Buffer.from(data, 'base64'))
    }
  },
  'results-evm': async (page) => {
    await page.getByRole('button', { name: 'Try an example' }).click()
    await page.getByText('4 addresses checked · 1 needs action').waitFor()
    const row = page.getByRole('button', { name: /6 networks/ }).filter({ visible: true })
    await row.click()
    await page.waitForTimeout(400)
  },
}

// Text pages: one shot each, no interaction.
const PAGES: Record<string, string> = {
  method: '/method',
  learn: '/learn',
  privacy: '/privacy',
  disclosure: '/disclosure',
  ...(monetization.blocks.donations ? { support: '/support' } : {}),
  business: '/business',
}
const ALL: [string, string, (page: Page) => Promise<void>][] = [
  ...Object.entries(STATES).map(([name, act]): [string, string, (page: Page) => Promise<void>] => [`home-${name}`, '/', act]),
  ...Object.entries(PAGES).map(([name, path]): [string, string, (page: Page) => Promise<void>] => [name, path, async () => {}]),
]

mkdirSync(OUT_DIR, { recursive: true })
const server = spawn(process.execPath, [join(ROOT, 'scripts/serve-out.ts')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' })
await new Promise<void>((ok) => server.stdout.once('data', () => ok()))

const problems: string[] = []
const browser = await chromium.launch()
try {
  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      for (const [state, path, act] of ALL) {
        const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme, deviceScaleFactor: 1 })
        const page = await context.newPage()
        const tag = `${state} ${theme} ${width}`
        page.on('console', (m) => {
          if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) problems.push(`${tag}: ${m.text()}`)
        })
        page.on('response', (r) => {
          const path = new URL(r.url()).pathname
          if (r.status() >= 400) problems.push(`${tag}: HTTP ${r.status()} ${path}`)
        })
        await page.goto(`http://localhost:${PORT}${path}`, { waitUntil: 'networkidle' })
        await page.evaluate(() => document.fonts.ready)
        await act(page)
        const axe = await new AxeBuilder({ page }).analyze()
        for (const v of axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')) {
          problems.push(`${tag}: axe ${v.impact} ${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`)
        }
        const file = join(OUT_DIR, `${state}-${width}-${theme}.png`)
        // Full-page capture restarts CSS animations in Chromium; finish them instead of catching frame 0.
        await page.screenshot({ path: file, fullPage: true, animations: 'disabled' })
        await context.close()
      }
      console.log(`${theme} ${width}: ${ALL.length} shots`)
    }
  }
} finally {
  await browser.close()
  server.kill()
}

if (problems.length > 0) {
  console.error(`Problems:\n${problems.join('\n')}`)
  process.exit(1)
}
