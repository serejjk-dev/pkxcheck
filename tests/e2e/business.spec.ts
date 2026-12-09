import { expect, test, type Page } from '@playwright/test'
import { BIP39_12 } from '../fixtures/vectors.ts'

// /business API access form: builds a mailto link, sends nothing itself.

const form = (page: Page) => page.getByRole('form', { name: 'Request API access' })
const company = (page: Page) => form(page).getByLabel('Company or project')

/** Every request that leaves localhost; the form must make none. */
function watchOutside(page: Page): string[] {
  const outside: string[] = []
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (url.protocol.startsWith('http') && url.hostname !== 'localhost') outside.push(r.url())
  })
  return outside
}

test('empty submit names every missing field and focuses the first', async ({ page }) => {
  await page.goto('/business')
  await form(page).getByRole('button', { name: 'Write the request' }).click()
  await expect(form(page).getByText('Enter your company or project name.')).toBeVisible()
  await expect(form(page).getByText('Choose what you’d use the API for.')).toBeVisible()
  await expect(form(page).getByText('Choose at least one network.')).toBeVisible()
  await expect(form(page).getByText('Choose how many addresses a month.')).toBeVisible()
  await expect(company(page)).toBeFocused()
  await expect(company(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(form(page).getByText('Your email app should open')).toHaveCount(0)
})

test('a complete request opens a ready email and keeps nothing', async ({ page }) => {
  const outside = watchOutside(page)
  await page.goto('/business')
  await company(page).fill('Example Wallet')
  await form(page).getByLabel('What you’d use it for').selectOption('Exchange')
  await form(page).getByLabel('Bitcoin').check()
  await form(page).getByLabel('Addresses a month').selectOption('10,000 to 100,000')
  await form(page).getByRole('button', { name: 'Write the request' }).click()

  const notice = form(page).getByRole('status').filter({ hasText: 'Your email app should open' })
  await expect(notice).toBeVisible()
  const href = (await notice.getByRole('link', { name: 'open it again' }).getAttribute('href')) ?? ''
  const url = new URL(href)
  expect(url.protocol).toBe('mailto:')
  expect(url.pathname).toBe('business@pkxcheck.com')
  expect(url.searchParams.get('subject')).toBe('API early access: Example Wallet')
  const body = url.searchParams.get('body') ?? ''
  expect(body).toContain('Use: Exchange')
  expect(body).toContain('Networks: Bitcoin\r\n')
  expect(body).toContain('Addresses per month: 10,000 to 100,000')

  expect(new URL(page.url()).search).toBe('')
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0)
  expect(outside).toEqual([])
})

test('a seed phrase or 64 hex in a text field is cleared', async ({ page }) => {
  await page.goto('/business')
  await company(page).focus()
  await page.evaluate((text) => {
    const dt = new DataTransfer()
    dt.setData('text/plain', text)
    document.activeElement?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  }, BIP39_12)
  await expect(form(page).getByRole('alert')).toContainText('That looks like a private key or seed phrase. We cleared it.')
  await expect(company(page)).toHaveValue('')

  const website = form(page).getByLabel('Website')
  await website.fill('a'.repeat(64))
  await expect(website).toHaveValue('')
  await expect(form(page).getByRole('alert')).toContainText('paste its bc1p address instead')
})
