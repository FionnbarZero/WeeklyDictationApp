import { expect, test } from '@playwright/test'
import { installFamilyFixtures } from '../family-sync/fixtures.ts'

test('parents can finish or export reports immediately after opening the signed-in app', async ({ page }) => {
  await installFamilyFixtures(page)
  await page.goto('/family-beta-preview.html?grade=kindergarten')
  await expect(page.locator('iframe:visible')).toBeVisible()
  await page.locator('summary').filter({ hasText: 'Parent controls' }).click()
  await page.getByRole('button', { name: 'Finish session & email reports', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Finish session & email reports', exact: true })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Export saved reports' })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Close and return' }).click()
  await expect(dialog).toHaveCount(0)
})

test('a report can be saved and closed when the browser cannot open the native window', async ({ page }) => {
  await installFamilyFixtures(page)
  await page.addInitScript(() => {
    const show = HTMLDialogElement.prototype.showModal
    HTMLDialogElement.prototype.showModal = function () {
      if (this.hasAttribute('data-problem-reporter')) throw new Error('Simulated browser dialog failure')
      show.call(this)
    }
    Storage.prototype.setItem.call(localStorage, 'family-beta-problem-report-v1:broken', '{invalid')
  })
  await page.goto('/family-beta-preview.html?grade=grade2')
  await expect(page.locator('iframe:visible')).toBeVisible()
  await page.locator('summary').filter({ hasText: 'Parent controls' }).click()
  await page.getByRole('button', { name: 'Check sound & microphone' }).click()
  await page.getByRole('button', { name: 'Report a problem', exact: true }).click()
  const report = page.getByRole('dialog', { name: 'Report a problem', exact: true })
  await expect(report).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-activity-paused', 'true')
  await report.getByLabel('What did you see or hear?').fill('A synthetic problem with sound.')
  await report.getByRole('button', { name: 'Save report on this device' }).click()
  await expect(report).toContainText('1 older report(s) could not be read')
  await report.getByRole('button', { name: 'Finish session & email reports' }).click()
  await expect(report).toHaveCount(0)
  const finish = page.getByRole('dialog', { name: 'Finish session & email reports', exact: true })
  await expect(finish.getByRole('button', { name: 'Export saved reports' })).toBeEnabled()
  await finish.getByRole('button', { name: 'Close and return' }).click()
  await expect(finish).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: 'Check sound and microphone' })).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-activity-paused', 'true')
})
