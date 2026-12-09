import { expect, test } from '@playwright/test'
import { REPORT_PREFIX } from '../../src/familyBeta/problemReports.ts'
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
  await expect(dialog.getByRole('button', { name: 'Clear saved reports', exact: true })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Close and return' }).click()
  await expect(dialog).toHaveCount(0)
})

test('clearing saved reports requires confirmation and keeps other browser data', async ({ page }) => {
  await installFamilyFixtures(page)
  await page.goto('/family-beta-preview.html?grade=grade2')
  await expect(page.locator('iframe:visible')).toBeVisible()
  const auth = () => page.evaluate(() => localStorage.getItem('weekly-dictation-auth-v1'))
  const signIn = await auth()
  await page.evaluate((prefix) => {
    for (const grade of ['Kindergarten', 'Grade 2']) {
      localStorage.setItem(
        prefix + grade,
        JSON.stringify({
          schema: 1,
          id: grade,
          description: 'Synthetic old report',
          category: 'Saving',
          capturedAt: '2026-12-08T00:00:00.000Z',
          savedAt: '2026-12-08T00:01:00.000Z',
          context: { grade },
        }),
      )
    }
    localStorage.setItem(prefix + 'broken', '{invalid')
    localStorage.setItem('family-beta-activity:synthetic-clear-reports:probe', 'practice progress')
  }, REPORT_PREFIX)
  await page.locator('summary').filter({ hasText: 'Parent controls' }).click()
  await page.getByRole('button', { name: 'Finish session & email reports', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Finish session & email reports', exact: true })
  const clear = dialog.getByRole('button', { name: 'Clear saved reports', exact: true })
  const keys = () =>
    page.evaluate((prefix) => Object.keys(localStorage).filter((key) => key.startsWith(prefix)), REPORT_PREFIX)
  await clear.click()
  const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true })
  await expect(cancel).toBeFocused()
  expect(await keys()).toHaveLength(3)
  await cancel.click()
  await expect(clear).toBeFocused()
  expect(await keys()).toHaveLength(3)
  await clear.click()
  await dialog.getByRole('button', { name: 'Delete all saved reports' }).click()
  await expect(dialog.getByText('Saved reports cleared from this browser.')).toBeVisible()
  await expect(clear).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Export saved reports' })).toBeDisabled()
  expect(await keys()).toEqual([])
  expect(await auth()).toBe(signIn)
  expect(await page.evaluate(() => localStorage.getItem('family-beta-activity:synthetic-clear-reports:probe'))).toBe(
    'practice progress',
  )
  await dialog.getByRole('button', { name: 'Close and return' }).click()
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await expect(page.locator('iframe:visible')).toBeVisible()
  expect(await keys()).toEqual([])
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
