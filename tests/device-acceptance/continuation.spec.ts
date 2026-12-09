import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'
import { strokeOrderGuide } from '../../src/familyBeta/strokeOrderSlay.ts'
import { getStrokeLayout } from '../../src/strokeTeacherPrototype/original/strokeLayout.ts'
import { prepareCurriculumRefresh } from '../../backend/betaCurriculum.ts'
import {
  assessment,
  crafts,
  newWords,
  october,
  oldWords,
  project,
  tab,
  weeklyPlan,
} from '../fixtures/kindergartenCalendar.ts'
import { installFamilyFixtures, type SyntheticFamilyDocuments } from '../family-sync/fixtures.ts'

const grades = [
  { slug: 'kindergarten', child: 'synthetic-k', button: 'Writing characters', character: '土', week: '2026-10-12' },
  { slug: 'grade2', child: 'synthetic-g2', button: 'Learn to Write', character: '走', week: '2026-10-13' },
  { slug: 'grade5', child: 'synthetic-g5', button: 'Learn to Write', character: '盐', week: '2026-10-05' },
]
const frame = (page: Page) => page.frameLocator('iframe:visible')

async function setup(page: Page, documents: SyntheticFamilyDocuments = new Map()) {
  await installFamilyFixtures(page, documents, 'ninja-device-continuation@example.invalid')
  await page.clock.setFixedTime(new Date('2026-10-16T19:00:00Z'))
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = function () {
      this.dispatchEvent(new Event('playing'))
      setTimeout(() => this.dispatchEvent(new Event('ended')), 10)
      return Promise.resolve()
    }
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: () => Promise.reject(new DOMException('test denied', 'NotAllowedError')) },
    })
  })
  let nextWeek = false
  await page.route('**/curriculum/beta/*.json', (route) => {
    const slug = new URL(route.request().url()).pathname.split('/').pop()!
    return route.fulfill({
      contentType: 'application/json',
      body: readFileSync(
        `tests/fixtures/${nextWeek ? 'game-content-2026-10-26' : 'dojo-launch-2026-10-16'}/${slug}`,
        'utf8',
      ),
    })
  })
  return async () => {
    nextWeek = true
    // Advancing eleven days expires the fixture's one-hour, non-refreshable
    // synthetic token. Renew before changing the clock so WebKit's auth listener
    // cannot clear it between the clock update and renewal. Real auth is unchanged.
    const nextTime = new Date('2026-10-27T19:00:00Z')
    await page.evaluate((now) => {
      const auth = JSON.parse(localStorage.getItem('weekly-dictation-auth-v1')!)
      if (!auth.idToken.startsWith('synthetic.')) throw new Error('Expected the intercepted test account.')
      auth.expiresAt = now + 3600_000
      localStorage.setItem('weekly-dictation-auth-v1', JSON.stringify(auth))
    }, nextTime.getTime())
    await page.clock.setFixedTime(nextTime)
    await page.reload()
  }
}

async function enter(page: Page, label: string, words: string[] = []) {
  const dojo = frame(page).getByRole('button', { name: /Enter the Dojo/ })
  await expect(dojo.or(frame(page).getByRole('button', { name: label, exact: true }))).toBeVisible()
  if (await dojo.isVisible()) await dojo.click()
  for (const word of words) await expect(frame(page).getByText(word, { exact: true }).first()).toBeVisible()
  await frame(page).getByRole('button', { name: label, exact: true }).click()
}

async function teacher(page: Page) {
  const teaching = frame(page).getByRole('region', { name: 'Stroke order teacher' })
  const warmup = frame(page).getByRole('button', { name: 'Skip Warmup', exact: true })
  await expect(teaching.or(warmup)).toBeVisible()
  if (await warmup.isVisible()) await warmup.click()
  await expect(teaching).toBeVisible()
  return teaching
}

async function advance(page: Page, character: string) {
  const teaching = await teacher(page)
  const pad = teaching.locator('svg[role="application"]')
  const strokes = strokeOrderGuide({ id: 'continuation-test', text: character }).strokes
  const layout = getStrokeLayout(strokes)
  for (let i = Number(await pad.getAttribute('data-next-stroke')); i < strokes.length; i++) {
    const bounds = (await pad.boundingBox())!
    const xy = (point: readonly [number, number]) =>
      [
        bounds.x + ((point[0] * layout.scale + layout.offsetX) * bounds.width) / 100,
        bounds.y + ((point[1] * layout.scale + layout.offsetY) * bounds.height) / 100,
      ] as const
    await page.mouse.move(...xy(strokes[i][0]))
    await page.mouse.down()
    for (const point of strokes[i].slice(1)) await page.mouse.move(...xy(point))
    await page.mouse.up()
    await expect(pad).toHaveAttribute('data-next-stroke', String(i + 1))
  }
  await frame(page).getByRole('button', { name: 'Next step', exact: true }).click()
  await expect(teaching).toHaveAttribute('data-step', '2')
}

for (const grade of grades) {
  test(`${grade.slug}: normal Writing follows its grade policy after the weekly source changes`, async ({ page }) => {
    const nextWeek = await setup(page)
    await page.goto(`/family-beta-preview.html?grade=${grade.slug}`)
    await enter(page, grade.button)
    await advance(page, grade.character)
    await nextWeek()
    await expect(page.getByText('Saved lessons', { exact: true })).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'Family preview navigation' })).toHaveCount(0)
    await enter(page, grade.button)
    const teaching = await teacher(page)
    if (grade.slug === 'kindergarten') {
      await expect(page.locator('iframe:visible')).toHaveAttribute('data-family-week', '2026-10-26')
      await expect(teaching).toHaveAttribute('data-step', '1')
      await expect(teaching.getByRole('heading', { name: '大', exact: true })).toBeVisible()
      return
    }
    await expect(page.locator('iframe:visible')).toHaveAttribute('data-family-week', grade.week)
    await expect(teaching).toHaveAttribute('data-step', '2')
    await expect(teaching.getByRole('heading', { name: grade.character, exact: true })).toBeVisible()
    await frame(page).getByRole('button', { name: 'Exit game', exact: true }).click()
    await page.getByRole('button', { name: 'Back to all challenges', exact: true }).click()
    await enter(page, grade.button)
    await expect(await teacher(page)).toHaveAttribute('data-step', '2')
  })

  test(`${grade.slug}: normal Reading follows its grade policy after a new week`, async ({ page }) => {
    const nextWeek = await setup(page)
    await page.goto(`/family-beta-preview.html?grade=${grade.slug}`)
    const label = grade.slug === 'kindergarten' ? 'High-frequency words' : 'Read the Words'
    await enter(page, label)
    await frame(page).getByRole('button', { name: 'Record my reading', exact: true }).click()
    await frame(page).getByRole('button', { name: 'Continue without recording', exact: true }).click()
    await frame(page).getByRole('button', { name: 'Yes', exact: true }).click()
    const read = () =>
      page.evaluate(
        (child) =>
          Object.keys(localStorage)
            .filter((key) => key.startsWith('family-beta-acquisition-v1:') && !key.includes(':completed:'))
            .map((key) => JSON.parse(localStorage.getItem(key)!))
            .find((record) => record.envelope.childId === child && record.envelope.tier === 'tier-2'),
        grade.child,
      )
    await expect.poll(async () => (await read())?.assessments.length).toBe(1)
    const before = await read()
    const week = await page.locator('iframe:visible').getAttribute('data-family-week')
    await nextWeek()
    await enter(page, label, grade.slug === 'kindergarten' ? ['绿色', '黄色', '吃'] : [])
    await expect(frame(page).getByRole('button', { name: 'Record my reading', exact: true })).toBeVisible()
    if (grade.slug === 'kindergarten') {
      await expect(page.locator('iframe:visible')).toHaveAttribute('data-family-week', '2026-10-26')
      await expect(frame(page).locator('.reading-practice-page')).toHaveAttribute('data-report-position', '1')
      return
    }
    await expect(page.locator('iframe:visible')).toHaveAttribute('data-family-week', week!)
    const after = await read()
    expect(after.envelope).toEqual(before.envelope)
    expect(after.assessments).toEqual(before.assessments)
  })
}

test('switching children keeps their automatic lesson positions separate', async ({ page }) => {
  await setup(page)
  await page.goto('/family-beta-preview.html?grade=kindergarten')
  await enter(page, grades[0].button)
  await advance(page, grades[0].character)
  await frame(page).getByRole('button', { name: 'Exit game', exact: true }).click()
  const controls = page.locator('summary').filter({ hasText: 'Parent controls' })
  await controls.click()
  await page.getByRole('combobox', { name: 'Child profile', exact: true }).selectOption('synthetic-g2')
  await controls.click()
  await enter(page, grades[1].button)
  await expect(await teacher(page)).toHaveAttribute('data-step', '1')
  await expect((await teacher(page)).getByRole('heading', { name: grades[1].character, exact: true })).toBeVisible()
  await frame(page).getByRole('button', { name: 'Exit game', exact: true }).click()
  await controls.click()
  await page.getByRole('combobox', { name: 'Child profile', exact: true }).selectOption('synthetic-k')
  await controls.click()
  await enter(page, grades[0].button)
  await expect(await teacher(page)).toHaveAttribute('data-step', '2')
})

test('Kindergarten current Writing advances after practicing an older week', async ({ page }) => {
  await setup(page)
  await page.goto('/family-beta-preview.html?grade=kindergarten')
  await expect(frame(page).getByRole('button', { name: /Enter the Dojo/ })).toBeVisible()
  const controls = page.locator('summary').filter({ hasText: 'Parent controls' })
  await controls.click()
  await page.getByRole('combobox', { name: 'Practice week', exact: true }).selectOption('2026-09-21')
  await controls.click()
  await enter(page, grades[0].button)
  await advance(page, '九')
  await frame(page).getByRole('button', { name: 'Exit game', exact: true }).click()
  await controls.click()
  await page.getByRole('combobox', { name: 'Practice week', exact: true }).selectOption('')
  await controls.click()
  await enter(page, grades[0].button)
  await expect(await teacher(page)).toHaveAttribute('data-step', '1')
  await expect(page.locator('iframe:visible')).toHaveAttribute('data-family-week', '2026-10-12')
})

test('parent settings and scores have a return path without the extra tab bar or saved-lesson menu', async ({
  page,
}) => {
  await setup(page)
  await page.goto('/family-beta-preview.html?grade=kindergarten')
  await expect(frame(page).getByRole('button', { name: /Enter the Dojo/ })).toBeVisible()
  const controls = page.locator('summary').filter({ hasText: 'Parent controls' })
  await controls.click()
  await expect(page.getByRole('navigation', { name: 'Family preview navigation' })).toHaveCount(0)
  await expect(page.getByText('Saved lessons', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Manage profiles', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Parent controls', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'View saved scores', exact: true }).click()
  await controls.click()
  await page.getByRole('button', { name: 'Back to activities', exact: true }).click()
  await expect(frame(page).getByRole('button', { name: /Enter the Dojo/ })).toBeVisible()
})

test('Grade 2 confirmed teaching starts cloud saving without waiting for the periodic check', async ({ page }) => {
  const documents: SyntheticFamilyDocuments = new Map()
  await setup(page, documents)
  await page.addInitScript(() => {
    // A throttled background timer must not be the trigger for a child's save.
    // Keep normal intervals in the activity; suppress only the parent's fallback.
    const interval = window.setInterval.bind(window)
    window.setInterval = (handler, delay, ...args) =>
      interval(window === window.top && delay === 15_000 ? () => {} : handler, delay, ...args)
  })
  const remoteRevision = () => {
    const revisions = [...documents.values()].flatMap((document) => {
      if (!document.name.includes('/children/synthetic-g2/betaPractice/')) return []
      const raw = (document.fields.payload as { stringValue?: string } | undefined)?.stringValue
      if (!raw) return []
      const progress = JSON.parse(raw).values?.writingAcquisitionProgress || []
      return progress.map((item: { revision: number }) => item.revision)
    })
    return revisions.length ? Math.max(...revisions) : -1
  }
  await page.goto('/family-beta-preview.html?grade=grade2')
  await enter(page, 'Learn to Write')
  await teacher(page)
  await expect.poll(remoteRevision).toBe(0)
  await page.waitForLoadState('networkidle')
  await advance(page, '走')
  await expect.poll(remoteRevision, { timeout: 5000 }).toBe(1)
})

test('Kindergarten opens November 30 writing and carries November 16 words into Ninja Skills', async ({ page }) => {
  await setup(page)
  await page.clock.setFixedTime(new Date('2026-12-02T19:00:00Z'))
  const unitOne = {
    sheetId: 1,
    title: 'Week 6 09/21',
    values: [['Mandarin'], ['Unit 1: Building Communities\nWriting character 九、十\nHigh frequency word 红色、蓝色']],
  }
  const firstReview = {
    sheetId: 2,
    title: 'Week 7 09/28',
    values: [['Mandarin'], ['Unit 1: Building Communities\nEnd of Unit Assessment Review']],
  }
  const plan = prepareCurriculumRefresh(
    weeklyPlan([oldWords, project, october, firstReview, unitOne], '2026-11-17'),
    weeklyPlan([newWords, crafts, assessment, project, october, firstReview, unitOne]),
  )
  await page.route('**/curriculum/beta/kindergarten.json', (route) => route.fulfill({ json: plan }))
  await page.goto('/family-beta-preview.html?grade=kindergarten')
  await frame(page)
    .getByRole('button', { name: /Ninja Skills/ })
    .click()
  for (const text of ['木', '车', '玩具', '汽车', '方']) {
    await expect(frame(page).getByText(text, { exact: true }).first()).toBeVisible()
  }
  await expect(frame(page).getByRole('heading', { name: 'Memory Lanterns', exact: true })).toBeVisible()
  await expect(frame(page).getByText('Dictation Streak', { exact: true })).toHaveCount(0)
  await frame(page).getByRole('button', { name: 'Context Gap Dash', exact: true }).click()
  await expect(frame(page).getByRole('heading', { name: 'Context Gap Dash', exact: true })).toBeVisible()
  await frame(page).getByRole('button', { name: 'Exit learning module', exact: true }).click()
  await frame(page).getByRole('button', { name: 'Reenter the Dojo', exact: true }).click()
  await frame(page).getByRole('button', { name: 'Learn to Write', exact: true }).click()
  await expect((await teacher(page)).locator('.lg-vocabulary-word')).toHaveText('木')
  await page.reload()
  await frame(page)
    .getByRole('button', { name: /Enter the Spirit Realm/ })
    .click()
  await expect(frame(page).getByText(/Unit 2 · 1 week/)).toBeVisible()
  await expect(frame(page).getByRole('heading', { name: 'Memory Lanterns', exact: true })).toBeVisible()
  await expect(frame(page).getByText('Dictation Streak', { exact: true })).toHaveCount(0)
  const mastery = await frame(page).locator('.learning-hub-word-list span').allTextContents()
  expect(mastery.sort()).toEqual(['大', '马', '绿色', '黄色', '吃'].sort())
  await page.reload()
  await enter(page, 'Writing characters')
  await expect((await teacher(page)).getByRole('heading', { name: '火', exact: true })).toBeVisible()
  await expect(page.locator('iframe:visible')).toHaveAttribute('data-family-week', '2026-11-30')
  await page.reload()
  await enter(page, 'High-frequency words', ['火车', '飞机', '看'])
  await expect(frame(page).getByRole('button', { name: 'Record my reading', exact: true })).toBeVisible()
})

test('Kindergarten Final Boss uses the full Unit 3 assessment in writing and reading', async ({ page }) => {
  await setup(page)
  await page.clock.setFixedTime(new Date('2026-12-08T08:05:00Z'))
  const december = tab(
    17,
    'Week 17 12/07',
    'Unit 3 Long Ago and Now\nWriting character 木、车\nHigh frequency word 玩具、汽车、方',
  )
  const plan = weeklyPlan([december, newWords, crafts, assessment, project, october], '2026-12-08')
  await page.route('**/curriculum/beta/kindergarten.json', (route) => route.fulfill({ json: plan }))
  const writing = ['火', '飞', '车', '多', '少', '子', '衣', '木']
  const reading = ['火车', '飞机', '看', '玩具', '汽车', '方', '和', '子', '工', '衣', '这是', '什么']
  await page.goto('/family-beta-preview.html?grade=kindergarten')
  const hub = frame(page)
  const openBoss = () => hub.getByRole('button', { name: /Face the Final Boss/ }).click()
  await openBoss()
  await expect(hub.getByText('Unit 3 · Long Ago and Now', { exact: true })).toBeVisible()
  await expect(hub.locator('.learning-hub-word-list span')).toHaveText([...writing, ...reading])
  await hub.getByRole('button', { name: 'Writing Test', exact: true }).click()
  for (let step = 1; step <= writing.length; step++) {
    await expect(hub.locator('.practice-count')).toHaveText(`Writing responses · ${step} of 8`)
    await hub.getByRole('button', { name: 'Skip Timer' }).click()
  }
  await expect(hub.locator('.skywriting-reveal-word')).toHaveText(writing)
  await page.reload()
  const parentControls = page.locator('summary').filter({ hasText: 'Parent controls' })
  await parentControls.click()
  await page.getByLabel('Practice week').selectOption('2026-11-30')
  await parentControls.click()
  await openBoss()
  await hub.getByRole('button', { name: 'Reading Test', exact: true }).click()
  for (const word of reading) {
    await expect(hub.locator('.deferred-reading-word')).toHaveText(word)
    await hub.getByRole('button', { name: 'Record my reading', exact: true }).click()
    await hub.getByRole('button', { name: 'Continue without a recording', exact: true }).click()
  }
  await expect(hub.locator('.deferred-review-word')).toHaveText(reading)
})

test('Grade 2 still offers Dictation Streak in Ninja Skills and Spirit Realm', async ({ page }) => {
  await setup(page)
  for (const section of [/Practice Your Ninja Skills/i, /Enter the Spirit Realm/i]) {
    await page.goto('/family-beta-preview.html?grade=grade2')
    await frame(page).getByRole('button', { name: section }).click()
    await expect(frame(page).getByRole('button', { name: 'Dictation Streak', exact: true })).toBeEnabled()
  }
})

test('Grade 2 opens the current Mandarin writing and reading targets from the November table', async ({ page }) => {
  const { novemberGrade2Snapshot } = await import('../fixtures/grade2November.ts')
  await setup(page)
  await page.clock.setFixedTime(new Date('2026-12-02T19:00:00Z'))
  await page.route('**/curriculum/beta/grade2.json', (route) => route.fulfill({ json: novemberGrade2Snapshot() }))
  await page.goto('/family-beta-preview.html?grade=grade2')
  await enter(page, 'Learn to Write', ['谁', '现在', '从…来', '从…到', '发生', '会'])
  await expect((await teacher(page)).getByRole('heading', { name: '谁', exact: true })).toBeVisible()
  await page.reload()
  await enter(page, 'Read the Words', ['事情', '以前', '加州', '中文', '英文', '英国', '中国', '美国'])
  await expect(frame(page).getByRole('button', { name: 'Record my reading', exact: true })).toBeVisible()
  await expect(page.locator('iframe:visible')).toHaveAttribute('data-family-week', '2026-11-30')
})

test('December 7 Grade 2 opens all seven writing words with a working stroke teacher', async ({ page }) => {
  const { decemberGrade2Snapshot } = await import('../fixtures/grade2December.ts')
  await setup(page)
  await page.clock.setFixedTime(new Date('2026-12-07T19:00:00Z'))
  await page.route('**/curriculum/beta/grade2.json', (route) => route.fulfill({ json: decemberGrade2Snapshot() }))
  await page.goto('/family-beta-preview.html?grade=grade2')
  await enter(page, 'Learn to Write', ['年', '月', '日', '开始', '吃', '走路', '去'])
  await expect((await teacher(page)).getByRole('heading', { name: '年', exact: true })).toBeVisible()
  await expect(page.locator('iframe:visible')).toHaveAttribute('data-family-week', '2026-12-07')
})

test('Grade 2 December practice enables all four games for the previous review set', async ({ page }) => {
  const { decemberGrade2Snapshot } = await import('../fixtures/grade2December.ts')
  await setup(page)
  await page.clock.setFixedTime(new Date('2026-12-08T19:00:00Z'))
  await page.route('**/curriculum/beta/grade2.json', (route) => route.fulfill({ json: decemberGrade2Snapshot(true) }))
  await page.goto('/family-beta-preview.html?grade=grade2')
  const hub = frame(page)
  await hub.getByRole('button', { name: /Practice Your Ninja Skills/i }).click()
  await expect(hub.locator('.learning-hub-word-list').getByText('谁', { exact: true })).toBeVisible()
  for (const title of ['Dictation Streak', 'Shuriken Match', 'Context Gap Dash', 'Sushi Scramble']) {
    await hub.getByRole('button', { name: title, exact: true }).click()
    await expect(hub.getByRole('heading', { name: title, exact: true, level: 1 })).toBeVisible()
    await hub.getByRole('button', { name: 'Exit learning module', exact: true }).click()
  }
})

for (const grade of grades) {
  test(`${grade.slug}: Reenter the Dojo teaches the displayed set and resumes both channels`, async ({ page }) => {
    await setup(page)
    await page.goto(`/family-beta-preview.html?grade=${grade.slug}`)
    const f = frame(page)
    async function openSet(channel: 'writing' | 'reading') {
      await f.getByRole('button', { name: /Practice Your Ninja Skills/i }).click()
      await f.getByRole('button', { name: 'Reenter the Dojo', exact: true }).click()
      const words = await f
        .locator('.learning-hub-word-group')
        .filter({ has: f.locator('.learning-hub-word-label', { hasText: channel }) })
        .locator('.learning-hub-word-list span')
        .allTextContents()
      expect(words.length).toBeGreaterThan(0)
      await f
        .getByRole('button', { name: channel === 'writing' ? 'Learn to Write' : 'Read the Words', exact: true })
        .click()
      return words
    }
    async function checkpoint(channel: string) {
      return page.evaluate(
        ({ child, channel }) =>
          Object.keys(localStorage)
            .filter((key) => key.startsWith('family-beta-acquisition-v1:'))
            .map((key) => JSON.parse(localStorage.getItem(key)!))
            .find(
              (saved) =>
                saved.envelope.childId === child &&
                saved.envelope.activityModule.startsWith(`ninja-reentry-${channel}-`),
            ),
        { child: grade.child, channel },
      )
    }

    const writing = await openSet('writing')
    const teaching = await teacher(page)
    await expect(teaching.locator('.lg-vocabulary-word')).toHaveText(writing[0])
    expect((await checkpoint('writing')).writing.lesson.targets.map((w: { text: string }) => w.text)).toEqual(writing)
    await advance(page, [...writing[0]][0])
    await page.reload()
    const reading = await openSet('reading')
    await f.getByRole('button', { name: 'Record my reading', exact: true }).click()
    await f.getByRole('button', { name: 'Continue without recording', exact: true }).click()
    await f.getByRole('button', { name: 'Yes', exact: true }).click()
    await expect.poll(async () => (await checkpoint('reading'))?.envelope.revision).toBeGreaterThan(0)
    const saved = (await checkpoint('reading')).envelope
    expect(saved.lessonSnapshot.targetSet.targets.map((w: { text: string }) => w.text)).toEqual(reading)
    await page.reload()
    await openSet('writing')
    await expect(await teacher(page)).toHaveAttribute('data-step', '2')
    await page.reload()
    await openSet('reading')
    await expect(f.locator('.reading-practice-page')).toHaveAttribute('data-report-target', saved.flow.prompt.word.id)
    expect((await checkpoint('reading')).envelope).toEqual(saved)
  })
}

test('Grade 5 reading-only Ninja Skills reopens the assigned 50-word guided lesson', async ({ page }) => {
  const nextWeek = await setup(page)
  await page.goto('/family-beta-preview.html?grade=grade5')
  await expect(frame(page).getByRole('button', { name: /Enter the Dojo/ })).toBeVisible()
  await nextWeek()
  const f = frame(page)
  await f.getByRole('button', { name: /Practice Your Ninja Skills/i }).click()
  await f.getByRole('button', { name: 'Reenter the Dojo', exact: true }).click()
  const words = await f.locator('.learning-hub-word-list span').allTextContents()
  expect(words).toHaveLength(50)
  await expect(f.getByRole('button', { name: 'Learn to Write', exact: true })).toHaveCount(0)
  await f.getByRole('button', { name: 'Read the Words', exact: true }).click()
  await expect(f.getByRole('button', { name: 'Record my reading', exact: true })).toBeVisible()
  const targets = await page.evaluate(
    () =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith('family-beta-acquisition-v1:'))
        .map((key) => JSON.parse(localStorage.getItem(key)!))
        .find((record) => record.envelope.activityModule.startsWith('ninja-reentry-reading-')).envelope.lessonSnapshot
        .targetSet.targets,
  )
  expect(targets.map((word: { text: string }) => word.text)).toEqual(words)
})
