import { expect, type Page, test } from '@playwright/test'
import { koreRecordingForText } from '../../src/audio/koreVoice.ts'
import { installFamilyFixtures } from '../family-sync/fixtures.ts'
import { decemberGrade2Snapshot } from '../fixtures/grade2December.ts'

const frame = (page: Page) => page.frameLocator('iframe:visible')

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-08T19:00:00Z'))
  await installFamilyFixtures(page, new Map(), 'ninja-device-grade2-archive@example.invalid')
  await page.route('**/curriculum/beta/grade2.json', (route) => route.fulfill({ json: decemberGrade2Snapshot(true) }))
  await page.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: undefined })
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: () => Promise.reject(new DOMException('Fixture microphone denied', 'NotAllowedError')) },
    })
    // The app still loads the real packaged recordings. Keep long review rounds quick in CI.
    HTMLMediaElement.prototype.play = function () {
      this.dispatchEvent(new Event('playing'))
      setTimeout(() => this.dispatchEvent(new Event('ended')), 10)
      return Promise.resolve()
    }
  })
  await page.goto('/family-beta-preview.html?grade=grade2')
  await expect(frame(page).getByRole('button', { name: /Enter the Dojo/ })).toBeVisible({ timeout: 30_000 })
})

async function selectWeek(page: Page, week: string) {
  const controls = page.locator('summary').filter({ hasText: 'Parent controls' })
  await controls.click()
  await page.getByLabel('Practice week').selectOption(week)
  await controls.click()
  await expect(page.locator('iframe:visible')).toHaveAttribute('data-family-week', week, { timeout: 30_000 })
}

for (const [week, word] of [
  ['2026-11-02', '袋'],
  ['2026-11-09', '白天'],
]) {
  test(`Grade 2 ${week} reading gets past ${word} with only bundled audio`, async ({ page }) => {
    await selectWeek(page, week)
    const hub = frame(page)
    await hub.getByRole('button', { name: /Enter the Dojo/ }).click()
    const audioPath = koreRecordingForText(word, 'Grade 2')!
    const recording = page.waitForResponse((response) => response.url().endsWith(audioPath) && response.ok(), {
      timeout: 90_000,
    })
    await hub.getByRole('button', { name: 'Read the Words', exact: true }).click()
    const panel = hub.locator('.reading-practice-page')
    const record = hub.getByRole('button', { name: 'Record my reading', exact: true })
    let reached = false
    for (let turn = 0; turn < 135; turn++) {
      await expect(record).toBeVisible({ timeout: 12_000 })
      const target = await hub.locator('.reading-answer-word').textContent()
      const teaching = (await panel.getAttribute('data-report-phase'))?.includes('show-copy')
      await record.click()
      await hub.getByRole('button', { name: 'Continue without recording', exact: true }).click()
      await hub.getByRole('button', { name: teaching ? 'Continue' : 'Yes', exact: true }).click()
      if (target === word && teaching) {
        await expect(panel).toHaveAttribute('data-report-phase', /introduction · target/)
        reached = true
        break
      }
    }
    expect(reached).toBe(true)
    await recording
  })
}

test('Grade 2 archived games are playable and the current cloze loads its missing fragment', async ({ page }) => {
  const hub = frame(page)
  const ninjaSkills = hub.getByRole('button', { name: /Practice your Ninja Skills/i })
  for (const week of ['2026-11-09', '2026-11-16', '2026-11-30']) {
    await selectWeek(page, week)
    await ninjaSkills.click()
    for (const title of ['Dictation Streak', 'Shuriken Match', 'Context Gap Dash', 'Sushi Scramble']) {
      await expect(hub.getByRole('button', { name: title, exact: true })).toBeEnabled()
    }
    await hub.locator('.learning-hub-back:visible').click()
  }

  await selectWeek(page, '2026-12-07')
  await ninjaSkills.click()
  const path = koreRecordingForText('把窗户打开了？', 'Grade 2')!
  const clip = page.waitForResponse((response) => response.url().endsWith(path) && response.ok())
  await hub.getByRole('button', { name: 'Context Gap Dash', exact: true }).click()
  await expect(hub.locator('.lg-dash-context-clue strong')).toHaveText('____把窗户打开了？')
  await hub.getByRole('button', { name: 'Replay sentence', exact: true }).click()
  await clip
  await expect(hub.getByText('The sound could not play.', { exact: false })).toHaveCount(0)
})
