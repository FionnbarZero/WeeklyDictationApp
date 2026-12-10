import { expect, type FrameLocator, type Page, test } from '@playwright/test'
import { inspectSnapshot } from '../../src/familyBeta/curriculum.ts'
import { KINDER_WEEK_17 } from '../../src/learningModules/radical-forge/data/kinderWeek17.ts'
import { pieceAnchor } from '../../src/learningModules/radical-forge/runtime/puzzle.ts'
import { installFamilyFixtures } from '../family-sync/fixtures.ts'
import { newWords, tab, weeklyPlan } from '../fixtures/kindergartenCalendar.ts'

const snapshot = weeklyPlan(
  [
    tab(
      968150633,
      'Week 17 12/07',
      'Unit 3 Long Ago and Now\nWriting character 木、车\nHigh frequency word 玩具、汽车、方',
    ),
    newWords,
  ],
  '2026-12-10',
)
inspectSnapshot(snapshot)

async function open(page: Page, embedded = false, academy = false, resume = false) {
  await page.goto('/?grade=kindergarten')
  if (academy) await expect(page).toHaveTitle('Mandarin Ninja Academy · Family app')
  if (embedded || academy)
    await page
      .frameLocator('iframe:visible')
      .getByRole('button', { name: /Practice your Ninja Skills/i })
      .click()
  else await page.getByRole('button', { name: 'Ninja Skills', exact: true }).click()
  const menu = embedded || academy ? page.frameLocator('iframe:visible') : page
  if (resume) {
    await expect(menu.getByRole('button', { name: 'Resume Radical Forge', exact: true })).toBeVisible()
    await expect(menu.getByText('Resume saved writing words from 2026-12-07.', { exact: false })).toBeVisible()
  }
  await menu.getByRole('button', { name: /^(Resume )?Radical Forge$/ }).click()
  const frame = page.frameLocator('iframe:visible')
  await expect(frame.locator('.rf-shell')).toBeVisible()
  return frame
}

async function writing(page: Page, frame: FrameLocator, index: number) {
  const target = KINDER_WEEK_17[index]
  await expect(frame.getByRole('button', { name: 'Your turn', exact: true })).toBeEnabled({ timeout: 40_000 })
  await frame.getByRole('button', { name: 'Your turn', exact: true }).click()
  for (const piece of target.pieces) {
    await frame.getByRole('button', { name: `Puzzle piece ${piece.strokeIndices[0] + 1}`, exact: true }).click()
    const board = frame.getByRole('application', { name: 'Puzzle square' })
    const box = (await board.boundingBox())!,
      point = pieceAnchor(target, piece)
    await page.mouse.click(box.x + (point[0] / 100) * box.width, box.y + (point[1] / 100) * box.height)
    await expect(
      frame.getByRole('button', { name: `Puzzle piece ${piece.strokeIndices[0] + 1}, placed`, exact: true }),
    ).toBeDisabled()
  }
  await frame.getByRole('button', { name: 'Forge the character', exact: true }).click()
  await expect(frame.locator('.rf-writing-pad')).toBeVisible()
}

async function draw(page: Page, frame: FrameLocator, stroke: readonly (readonly [number, number])[]) {
  const pad = frame.locator('.rf-writing-pad')
  await pad.scrollIntoViewIfNeeded()
  const box = (await pad.boundingBox())!
  const point = ([x, y]: readonly [number, number]) => ({
    x: box.x + (x / 100) * box.width,
    y: box.y + (y / 100) * box.height,
  })
  const first = point(stroke[0])
  if (
    page.context().browser()?.browserType().name() === 'chromium' &&
    (await page.evaluate(() => navigator.maxTouchPoints > 0))
  ) {
    const session = await page.context().newCDPSession(page)
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...first, id: 1 }] })
    for (const xy of stroke.slice(1))
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...point(xy), id: 1 }] })
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await session.detach()
    return
  }
  await page.mouse.move(first.x, first.y)
  await page.mouse.down()
  for (const xy of stroke.slice(1)) {
    const next = point(xy)
    await page.mouse.move(next.x, next.y, { steps: 4 })
  }
  await page.mouse.up()
}

async function finishWord(page: Page, frame: FrameLocator, index: number) {
  for (const stroke of KINDER_WEEK_17[index].strokes) await draw(page, frame, stroke)
  await frame.getByRole('button', { name: 'Check my writing', exact: true }).click()
  await frame.getByRole('button', { name: 'Mine matches', exact: true }).click()
  if (index === 0)
    for (let plank = 1; plank <= 3; plank++)
      await frame.getByRole('button', { name: `Place bridge plank ${plank}` }).click()
  else await frame.getByRole('button', { name: 'Launch my car', exact: true }).click()
  await frame.getByRole('button', { name: 'See my creations', exact: true }).click()
  await frame.getByRole('button', { name: index === 0 ? 'Next word' : 'Back to Ninja Skills', exact: true }).click()
}

async function checkpoints(page: Page) {
  return page.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith('family-beta-games-v1:') && key.includes(':checkpoint:'))
      .map((key) => JSON.parse(localStorage.getItem(key)!)),
  )
}

export function registerForgeChecks(academy: boolean) {
  test.beforeEach(async ({ page }) => {
    await installFamilyFixtures(page)
    await page.route('**/curriculum/beta/kindergarten.json*', (route) =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify(snapshot) }),
    )
    await page.emulateMedia({ reducedMotion: 'reduce' })
  })

  test('Kindergarten card saves each word, survives reload, retries a failed save once and records only reviewed facts', async ({
    page,
  }) => {
    test.setTimeout(180_000)
    await page.goto('/family-beta-manifest.json')
    await page.evaluate(() => localStorage.setItem('family-beta-device-writer-v1', 'zzzz-old-forge-device'))
    let frame = await open(page, false, academy)
    await writing(page, frame, 0)
    await draw(page, frame, KINDER_WEEK_17[0].strokes[1])
    await expect(frame.locator('.rf-writing-pad .rf-ink path:not(.rf-live-ink)')).toHaveCount(0)
    await page.screenshot({ path: test.info().outputPath('kindergarten-writing.png'), fullPage: true })
    // An interrupted local save must leave the completed creation available.
    await frame.locator('body').evaluate(() => {
      const original = Storage.prototype.setItem
      let fail = true
      Storage.prototype.setItem = function (key, value) {
        if (fail && key.startsWith('family-beta-games-v1:') && key.includes(':checkpoint:')) {
          fail = false
          throw new Error('Synthetic save failure')
        }
        return original.call(this, key, value)
      }
    })
    await finishWord(page, frame, 0)
    await expect(frame.getByRole('button', { name: 'Retry saving creation' })).toBeVisible()
    expect((await checkpoints(page))[0].cleared).toHaveLength(0)
    await page.evaluate(() => {
      const target = window as Window & { releaseForgeSave?: () => void; forgeSaveHeld?: boolean }
      void navigator.locks.request('ninja-game-storage-v1:family-synthetic-parent', async () => {
        target.forgeSaveHeld = true
        await new Promise<void>((resolve) => {
          target.releaseForgeSave = resolve
        })
      })
    })
    await expect
      .poll(() => page.evaluate(() => (window as Window & { forgeSaveHeld?: boolean }).forgeSaveHeld))
      .toBe(true)
    await frame.getByRole('button', { name: 'Retry saving creation' }).click()
    await page.getByRole('button', { name: 'Report a problem', exact: true }).click()
    await expect(frame.locator('html')).toHaveAttribute('data-activity-paused', 'true')
    await page.evaluate(() => (window as Window & { releaseForgeSave?: () => void }).releaseForgeSave?.())
    await expect.poll(async () => (await checkpoints(page))[0].cleared.length).toBe(1)
    await expect(frame.locator('.rf-collection strong')).toHaveText('木')
    await expect(frame.getByRole('img', { name: 'Puzzle demonstration for 车' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Close and return', exact: true }).click()
    await expect(frame.getByRole('img', { name: 'Puzzle demonstration for 车' })).toBeVisible()
    const first = (await checkpoints(page))[0]
    expect(first.cleared).toHaveLength(1)
    expect(first.prompts[0].attempted).toBe(1)
    // A same-week teacher correction must not hide or replace the pinned round.
    const revised = weeklyPlan(
      [
        tab(
          968150633,
          'Week 17 12/07',
          'Unit 3 Long Ago and Now\nWriting character 火、飞\nHigh frequency word 火车、飞机、看',
        ),
        newWords,
      ],
      '2026-12-10',
    )
    await page.route('**/curriculum/beta/kindergarten.json*', (route) =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify(revised) }),
    )
    await page.evaluate(() => localStorage.setItem('family-beta-device-writer-v1', 'aaaa-new-forge-device'))
    frame = await open(page, true, academy, true)
    await expect(frame.getByRole('img', { name: 'Puzzle demonstration for 车' })).toBeVisible()
    await expect.poll(async () => (await checkpoints(page))[0].writerId).toBe('aaaa-new-forge-device')
    // Force background reconciliation while the continued game is mounted.
    // Its old cloud writer sorts higher; it must not replace this live scope.
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await writing(page, frame, 1)
    // Queue a lock between the last reviewed word and aggregate delivery.
    await frame.locator('body').evaluate(() => {
      const target = window as Window & { releaseForgeResult?: () => void; forgeResultHeld?: boolean }
      const original = Storage.prototype.setItem
      let queued = false
      Storage.prototype.setItem = function (key, value) {
        original.call(this, key, value)
        if (
          !queued &&
          key.startsWith('family-beta-games-v1:') &&
          key.includes(':checkpoint:') &&
          JSON.parse(value).cleared?.length === 2
        ) {
          queued = true
          void navigator.locks.request('ninja-game-storage-v1:family-synthetic-parent', async () => {
            target.forgeResultHeld = true
            await new Promise<void>((resolve) => {
              target.releaseForgeResult = resolve
            })
          })
        }
      }
    })
    await finishWord(page, frame, 1)
    await expect
      .poll(() =>
        frame.locator('body').evaluate(() => (window as Window & { forgeResultHeld?: boolean }).forgeResultHeld),
      )
      .toBe(true)
    await page.getByRole('button', { name: 'Report a problem', exact: true }).click()
    await expect(frame.locator('html')).toHaveAttribute('data-activity-paused', 'true')
    await frame
      .locator('body')
      .evaluate(() => (window as Window & { releaseForgeResult?: () => void }).releaseForgeResult?.())
    await expect
      .poll(() =>
        page.evaluate(
          () => Object.keys(localStorage).filter((key) => key.startsWith('family-beta-preview-results-v1:')).length,
        ),
      )
      .toBe(1)
    await expect(frame.locator('.rf-collection strong')).toHaveText('车')
    await page.getByRole('button', { name: 'Close and return', exact: true }).click()
    await expect(frame.locator('.rf-shell')).toHaveCount(0)
    await expect(frame.getByRole('heading', { name: 'Radical Forge', exact: true })).toBeVisible()
    await expect(frame.getByRole('button', { name: 'Resume Radical Forge', exact: true })).toHaveCount(0)
    const records = await page.evaluate(() =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith('family-beta-games-v1:') || key.startsWith('family-beta-preview-results-v1:'))
        .map((key) => [key, JSON.parse(localStorage.getItem(key)!)]),
    )
    const completed = records.find(([key]) => String(key).includes(':completed:'))![1]
    expect(completed.result).toMatchObject({
      childId: 'synthetic-k',
      grade: 'Kindergarten',
      activity: 'Radical Forge',
      attempted: 2,
      correct: 2,
    })
    expect(JSON.stringify(records)).not.toMatch(/M22\.80|"response"|"strokes"|"outlines"/)
    await page.reload()
    if (academy) {
      await page.locator('summary').filter({ hasText: 'Parent controls' }).click()
      await page.getByRole('button', { name: 'Manage profiles', exact: true }).click()
      await page.getByRole('button', { name: 'View saved scores', exact: true }).click()
    } else await page.getByRole('button', { name: 'Progress', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Kindergarten · Radical Forge · game', exact: true })).toBeVisible()
  })

  test('reporting freezes the demonstration and one Help me click visibly draws the next stroke', async ({ page }) => {
    test.setTimeout(100_000)
    const frame = await open(page, false, academy)
    await page.getByRole('button', { name: 'Report a problem', exact: true }).click()
    await expect(frame.locator('html')).toHaveAttribute('data-activity-paused', 'true')
    const model = await frame.locator('.rf-intro-model').innerHTML()
    await page.waitForTimeout(4500)
    expect(await frame.locator('.rf-intro-model').innerHTML()).toBe(model)
    await page.getByRole('button', { name: 'Close and return', exact: true }).click()
    await writing(page, frame, 0)
    await frame.getByRole('button', { name: /Help me/ }).click()
    await expect(frame.locator('.rf-writing-hint-path')).toBeVisible()
    await page.getByRole('button', { name: 'Report a problem', exact: true }).click()
    const hint = frame.locator('.rf-writing-hint-path')
    const offset = await hint.evaluate((element) => getComputedStyle(element).strokeDashoffset)
    await page.waitForTimeout(3000)
    expect(await hint.evaluate((element) => getComputedStyle(element).strokeDashoffset)).toBe(offset)
    await page.getByRole('button', { name: 'Close and return', exact: true }).click()
    await expect(frame.locator('.rf-writing-hint-path')).toHaveCount(0, { timeout: 7000 })
    await draw(page, frame, KINDER_WEEK_17[0].strokes[0])
    await expect(frame.locator('.rf-writing-pad .rf-ink path:not(.rf-live-ink)')).toHaveCount(1)
  })

  for (const grade of ['grade2', 'grade5'])
    test(`${grade} keeps its existing Ninja Skills menu without Radical Forge`, async ({ page }) => {
      await page.goto(`/?grade=${grade}`)
      if (academy) await expect(page).toHaveTitle('Mandarin Ninja Academy · Family app')
      if (academy)
        await page
          .frameLocator('iframe:visible')
          .getByRole('button', { name: /Practice your Ninja Skills/i })
          .click()
      else await page.getByRole('button', { name: 'Ninja Skills', exact: true }).click()
      const menu = academy ? page.frameLocator('iframe:visible') : page
      await expect(menu.getByRole('button', { name: 'Memory Lanterns', exact: true })).toBeVisible()
      await expect(menu.getByRole('button', { name: /Radical Forge/ })).toHaveCount(0)
    })
}
