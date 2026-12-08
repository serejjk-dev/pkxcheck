import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { monetization } from '../../src/config/monetization.config.ts'

const DONATIONS = monetization.blocks.donations

const PAGES = [
  { path: '/method', h1: 'Method' },
  { path: '/learn', h1: 'Learn' },
  { path: '/privacy', h1: 'Privacy' },
  { path: '/disclosure', h1: 'Disclosure' },
  ...(DONATIONS ? [{ path: '/support', h1: 'Support PKX' }] : []),
  { path: '/business', h1: 'PKX for business' },
  { path: '/report', h1: 'Report a problem' },
]

for (const { path, h1 } of PAGES) {
  test(`${path}: loads clean, accessible, external links leak no referrer`, async ({ page }) => {
    const problems: string[] = []
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(m.text())
    })
    page.on('response', (r) => {
      if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`)
    })
    await page.goto(path, { waitUntil: 'networkidle' })
    await expect(page.getByRole('heading', { level: 1, name: h1 })).toBeVisible()

    const external = page.locator('main a[href^="http"]')
    for (const a of await external.all()) {
      expect(await a.getAttribute('rel')).toContain('noreferrer')
    }

    const axe = await new AxeBuilder({ page }).analyze()
    expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
    expect(problems).toEqual([])
  })
}

test('header and footer reach every text page', async ({ page }) => {
  await page.goto('/')
  const footerName: Record<string, string> = { 'Support PKX': 'Support', 'PKX for business': 'Business' }
  for (const { h1 } of PAGES) {
    await page.getByRole('navigation', { name: 'Footer' }).getByRole('link', { name: footerName[h1] ?? h1, exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: h1 })).toBeVisible()
  }
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Method' }).click()
  await expect(page).toHaveURL(/\/method$/)
})

test('/learn: every answer that states a fact lists its sources with the review date', async ({ page }) => {
  await page.goto('/learn')
  const sections = page.locator('main section')
  const withSources = await sections.filter({ hasText: 'Sources, last reviewed' }).count()
  expect(withSources).toBeGreaterThanOrEqual(6)
  await expect(page.getByText('Sources, last reviewed 8 December 2026').first()).toBeVisible()
})

test('donations off: /support is not built and not linked anywhere', async ({ page, request }) => {
  test.skip(DONATIONS, 'donations are on')
  expect((await request.get('/support')).status()).toBe(404)
  expect(await (await request.get('/sitemap.xml')).text()).not.toContain('/support')
  await page.goto('/')
  await expect(page.locator('a[href="/support"]')).toHaveCount(0)
})

test('placeholder donation targets are flagged and not copyable', async ({ page }) => {
  test.skip(!DONATIONS, 'donations are off')
  await page.goto('/support')
  await expect(page.getByText('Donations aren’t set up yet.')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Copy / })).toHaveCount(0)
})

test('robots, sitemap and security.txt are served', async ({ request }) => {
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap: https://pkxcheck.com/sitemap.xml')
  expect(await (await request.get('/sitemap.xml')).text()).toContain('<loc>https://pkxcheck.com/learn</loc>')
  const sec = await (await request.get('/.well-known/security.txt')).text()
  expect(sec).toMatch(/^Contact: https:\/\/github\.com\/.+\/security\/advisories\/new$/m)
  expect(sec).toMatch(/^Expires: \d{4}-/m)
})

test('/design is not in the production build', async ({ request }) => {
  expect((await request.get('/design')).status()).toBe(404)
})
