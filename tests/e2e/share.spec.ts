import { expect, test } from '@playwright/test'
import { btcTarget, mockEsplora, statsJson, wpkhSpendJson } from './mocks.ts'

const spent = btcTarget('share', 'p2wpkh')

test('share card: drawn in the browser, downloads as PNG, X draft holds no address', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await mockEsplora(page, () => ({
    bodies: { [spent.path]: statsJson(1, 5000n, 1, 1000n), [`${spent.path}/txs`]: wpkhSpendJson('share') },
  }))
  await page.goto('/')
  await page.getByLabel('Bitcoin or EVM addresses, or Bitcoin public keys, one per line').fill(spent.address ?? '')
  await page.keyboard.press('Enter')
  await expect(page.getByText('1 address checked · 1 needs action')).toBeVisible()

  await page.getByRole('button', { name: 'Share' }).click()
  const dialog = page.getByRole('dialog', { name: 'Share your result' })
  const card = dialog.getByRole('img', { name: /Share image: 1 of 1/ })
  await expect(card).toBeVisible()

  // The canvas is painted: the background and the amber key segment are there.
  await expect
    .poll(() =>
      card.evaluate((c: HTMLCanvasElement) => {
        const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
        let amber = 0
        for (let i = 0; i < d.length; i += 4 * 97) if (d[i] === 0xff && d[i + 1] === 0xb0 && d[i + 2] === 0x2e) amber++
        return amber
      }),
    )
    .toBeGreaterThan(50)

  const href = (await dialog.getByRole('link', { name: /Post on X/ }).getAttribute('href')) ?? ''
  expect(href.startsWith('https://x.com/intent/post?text=')).toBe(true)
  expect(decodeURIComponent(href)).not.toContain(spent.address ?? '')
  expect(decodeURIComponent(href)).toContain('1 of 1 address has a public key on-chain')

  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download PNG' }).click()])
  expect(download.suggestedFilename()).toBe('pkx-check.png')
  const path = await download.path()
  const { readFileSync } = await import('node:fs')
  const png = readFileSync(path)
  expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  expect(png.toString('latin1')).not.toContain(spent.address ?? '')

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Share' })).toBeFocused()
  // Esc closed the dialog only; the details stay open.
  await expect(page.getByRole('region', { name: 'Details' }).getByText('Key public · funds here')).toBeVisible()
  expect(errors).toEqual([])
})
