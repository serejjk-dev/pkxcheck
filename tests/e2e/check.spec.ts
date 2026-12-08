import { expect, test, type Page } from '@playwright/test'
import { BIP39_12 } from '../fixtures/vectors.ts'
import { btcTarget, evmAddress, mockEsplora, mockRpc, statsJson, txid, wpkhSpendJson, type EsploraPlan } from './mocks.ts'

const SECRET_TEXT = 'That looks like a private key or seed phrase. We cleared it.'

// Key A: P2WPKH that has spent and still holds 0.4210 BTC.
const spent = btcTarget('a', 'p2wpkh')
const spentPlan: EsploraPlan = {
  bodies: {
    [spent.path]: statsJson(2, 52_100_000n, 1, 10_000_000n),
    [`${spent.path}/txs`]: wpkhSpendJson('a'),
  },
}
// Key B: never used.
const unused = btcTarget('b', 'p2wpkh')
const evm = evmAddress('c')

/** Fails the test on any console error (CSP violations included) or a failed same-origin load. */
function watchConsole(page: Page): string[] {
  const errors: string[] = []
  page.on('console', (m) => {
    // Load failures carry no URL here; same-origin ones are checked by status below.
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    const url = new URL(r.url())
    if (url.hostname === 'localhost' && r.status() >= 400) errors.push(`${r.status()} ${url.pathname}`)
  })
  return errors
}

const field = (page: Page) => page.getByLabel('Bitcoin or EVM addresses, or Bitcoin public keys, one per line')
const details = (page: Page) => page.getByRole('region', { name: 'Details' })
const secretAlert = (page: Page) => page.getByRole('form').getByRole('alert')

async function storageIsEmpty(page: Page) {
  return page.evaluate(async () => ({
    local: localStorage.length,
    session: sessionStorage.length,
    cookie: document.cookie,
    idb: (await indexedDB.databases()).length,
  }))
}

test('single address: Enter checks it, funds under a public key, proof, nothing in URL or storage', async ({ page }) => {
  const errors = watchConsole(page)
  await mockEsplora(page, () => spentPlan)
  await page.goto('/')
  const before = page.url()
  await field(page).fill(spent.address ?? '')
  await expect(page.getByText('BTC · P2WPKH')).toBeVisible()
  await field(page).press('Enter')

  await expect(page.getByText('1 address checked · 1 needs action')).toBeVisible()
  const d = details(page)
  await expect(d.getByText('Key public · funds here')).toBeVisible()
  await expect(d.getByText('0.4210 BTC').first()).toBeVisible()
  await expect(d.getByRole('link', { name: /opens mempool\.space/ })).toHaveAttribute('href', `https://mempool.space/tx/${txid('a')}`)
  await expect(d.getByRole('heading', { name: 'Addresses of this key' })).toBeVisible()
  await expect(d.getByText('Send the whole balance to it.')).toBeVisible()

  expect(page.url()).toBe(before)
  expect(await storageIsEmpty(page)).toEqual({ local: 0, session: 0, cookie: '', idb: 0 })
  expect(errors).toEqual([])
})

test('batch: Ctrl+Enter, line problems, riskiest first', async ({ page }) => {
  const errors = watchConsole(page)
  await mockEsplora(page, () => spentPlan)
  await mockRpc(page, () => ({ nonce: 0n }))
  await page.goto('/')
  const badChecksum = `${unused.address?.slice(0, -1)}${unused.address?.endsWith('q') ? 'p' : 'q'}`
  await field(page).fill([unused.address, evm, badChecksum, spent.address, unused.address].join('\n'))

  const lines = page.getByRole('list', { name: 'Detected lines' })
  await expect(lines.getByText('The checksum doesn’t match. Check for a typo.')).toBeVisible()
  await expect(lines.getByText('Repeats line 1. We check it once.')).toBeVisible()

  await field(page).press('ControlOrMeta+Enter')
  await expect(page.getByText('3 addresses checked · 1 needs action')).toBeVisible()
  const rows = page.getByRole('list', { name: 'Checked addresses' }).getByRole('button')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(0)).toContainText('Key public · funds here')
  await expect(rows.nth(2)).toContainText('Not revealed on-chain')
  await rows.filter({ hasText: '6 networks' }).click()
  await expect(details(page).getByText('Off-chain signatures (permits, orders, logins) can also reveal a key. We can’t see those.')).toBeVisible()
  await expect(details(page).getByText('Tokens not counted')).toBeVisible()
  expect(errors).toEqual([])
})

test('a pasted or typed seed phrase is cleared before any request', async ({ page }) => {
  const rec = await mockEsplora(page, () => ({}))
  await mockRpc(page, () => ({}), rec)
  await page.goto('/')

  await field(page).focus()
  await page.evaluate((text) => {
    const dt = new DataTransfer()
    dt.setData('text/plain', text)
    document.activeElement?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  }, BIP39_12)
  await expect(secretAlert(page)).toContainText(SECRET_TEXT)
  await expect(field(page)).toHaveValue('')

  await field(page).fill(BIP39_12)
  await expect(field(page)).toHaveValue('')
  await expect(secretAlert(page)).toContainText('If you pasted it elsewhere, move your funds.')

  await field(page).fill('a'.repeat(64))
  await expect(field(page)).toHaveValue('')
  await expect(secretAlert(page)).toContainText('paste its bc1p address instead')

  expect(rec.api).toEqual([])
})

test('429 from both explorers: Check failed, never Not revealed; Retry recovers', async ({ page }) => {
  // Retry-After is not readable cross-origin without Expose-Headers, so the limiter backs off
  // 1 + 2 + 4 s per host before giving up, as it would for a real user.
  test.setTimeout(60_000)
  let plan: EsploraPlan = { status: 429 }
  await mockEsplora(page, () => plan)
  await page.goto('/')
  await field(page).fill(unused.address ?? '')
  await field(page).press('Enter')

  await expect(page.getByText('A public API is limiting requests.')).toBeVisible({ timeout: 40_000 })
  await expect(details(page).getByText('Check failed', { exact: true })).toBeVisible()
  await expect(page.getByText('Not revealed on-chain')).toHaveCount(0)

  plan = {}
  await page.getByRole('button', { name: 'Retry failed checks' }).click()
  await expect(details(page).getByText('Not revealed on-chain')).toBeVisible()
})

test('offline: says so, then retries on reconnect', async ({ page, context }) => {
  await mockEsplora(page, () => spentPlan)
  await page.goto('/')
  await field(page).fill(spent.address ?? '')
  await context.setOffline(true)
  await field(page).press('Enter')
  await expect(page.getByText('You’re offline.')).toBeVisible()
  await expect(page.getByText('Not revealed on-chain')).toHaveCount(0)

  await context.setOffline(false)
  await expect(details(page).getByText('Key public · funds here')).toBeVisible()
  await expect(page.getByText('You’re offline.')).toHaveCount(0)
})

test('one EVM network down: Can’t tell, Retry fills the gap', async ({ page }) => {
  let bnbDown = true
  await mockRpc(page, (n) => (n === 'bnb' && bnbDown ? 503 : { nonce: 0n }))
  await page.goto('/')
  await field(page).fill(evm)
  await field(page).press('Enter')

  const d = details(page)
  await expect(d.getByText('Can’t tell', { exact: true })).toBeVisible()
  await expect(d.getByText('Some networks didn’t answer. Without them we can’t tell.')).toBeVisible()
  bnbDown = false
  await d.getByRole('button', { name: 'Retry' }).click()
  await expect(d.getByText('Not revealed on-chain')).toBeVisible()
})

test('keyboard: / focuses the field, Esc closes details', async ({ page }) => {
  await mockEsplora(page, () => ({}))
  await page.goto('/')
  await page.locator('body').press('/')
  await expect(field(page)).toBeFocused()
  await field(page).fill(unused.address ?? '')
  await field(page).press('Enter')
  await expect(details(page).getByText('Not revealed on-chain')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(details(page).getByText('Select an address to see its details.')).toBeVisible()
})

test('Try an example: Example data, no requests to public APIs', async ({ page }) => {
  const errors = watchConsole(page)
  const rec = await mockEsplora(page, () => ({}))
  await mockRpc(page, () => ({}), rec)
  await page.goto('/')
  await page.getByRole('button', { name: 'Try an example' }).click()
  await expect(page.getByText('Example data')).toBeVisible()
  await expect(page.getByText('4 addresses checked · 1 needs action')).toBeVisible()
  await expect(details(page).getByText('(example, not on-chain)')).toBeVisible()
  expect(rec.api).toEqual([])
  expect(errors).toEqual([])
})

test.describe('mobile', () => {
  test.use({ viewport: { width: 375, height: 800 } })

  test('results are an accordion; the only row opens by itself', async ({ page }) => {
    await mockEsplora(page, () => spentPlan)
    await mockRpc(page, () => ({ nonce: 1n }))
    await page.goto('/')
    await field(page).fill(`${spent.address}\n${evm}`)
    await page.getByRole('button', { name: 'Check', exact: true }).click()
    await expect(page.getByText('2 addresses checked · 1 needs action')).toBeVisible()
    await expect(page.getByRole('list', { name: 'Checked addresses' })).toBeHidden()
    // Riskiest row first and open: funds here.
    await expect(page.getByText('Send the whole balance to it.').filter({ visible: true })).toBeVisible()
    await page.getByRole('button', { name: /6 networks/ }).click()
    await expect(page.getByText('Key public · no native balance', { exact: true }).filter({ visible: true }).last()).toBeVisible()
  })
})
