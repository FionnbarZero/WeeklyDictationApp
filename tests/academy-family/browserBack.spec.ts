import { expect, test } from '@playwright/test'
import { installFamilyFixtures } from '../family-sync/fixtures.ts'

test('browser Back returns through a report, lesson and its menus before leaving the Academy', async ({ page }) => {
  await installFamilyFixtures(page)
  await page.route('**/academy-back-entry', (route) => route.fulfill({ contentType: 'text/html', body: 'Prior page' }))
  await page.goto('/academy-back-entry')
  await page.goto('/family-beta-preview.html?grade=grade2')
  const initialUrl = page.url()
  const frame = page.frameLocator('iframe:visible')
  const ninja = frame.getByRole('button', { name: /Practice Your Ninja Skills/i })
  const reenter = frame.getByRole('button', { name: 'Reenter the Dojo', exact: true })
  await ninja.click()
  await reenter.click()
  await frame.getByRole('button', { name: 'Read the Words', exact: true }).click()
  const record = frame.getByRole('button', { name: 'Record my reading', exact: true })
  await expect(record).toBeVisible()
  const back = async () => {
    await expect.poll(() => page.evaluate(() => history.state?.mandarinAcademyBack)).toBe(true)
    await page.goBack()
    expect(page.url()).toBe(initialUrl)
  }

  await page.getByRole('button', { name: 'Report a problem', exact: true }).click()
  const report = page.getByRole('dialog', { name: 'Report a problem', exact: true })
  await expect(report).toBeVisible()
  await back()
  await expect(report).toHaveCount(0)
  await expect(record).toBeVisible()

  await back()
  await expect(frame.getByRole('heading', { name: 'Reenter the Dojo', exact: true })).toBeVisible()
  await back()
  await expect(reenter).toBeVisible()
  await back()
  await expect(ninja).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/academy-back-entry$/)
})
