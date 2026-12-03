import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepareCurriculumRefresh, publishCurriculumSnapshot } from '../backend/betaCurriculum.ts'
import { createGoogleCurriculumStorage } from '../backend/curriculumStorage.ts'
import { curriculumCalendar, scheduledCurriculumWeek } from '../src/familyBeta/automaticCurriculum.ts'
import { inspectSnapshot, retainsCurriculumWeeks, validateCurriculum } from '../src/familyBeta/curriculum.ts'
import { channelWords, latestEarlierTargets } from '../src/familyBeta/gamePools.ts'
import {
  assessment,
  crafts,
  newWords,
  october,
  oldWords,
  project,
  tab,
  weeklyPlan,
} from './fixtures/kindergartenCalendar.ts'

const prior = weeklyPlan([oldWords, project, october], '2026-11-17')
const current = weeklyPlan([newWords, crafts, assessment, project, october])
test('a revised Kindergarten tab moves its original ordered targets into the next practice cycle', async () => {
  const next = prepareCurriculumRefresh(prior, current)
  const { candidates, datasets, practiceDatasets } = await validateCurriculum(JSON.stringify(next), 'Kindergarten')
  assert.deepEqual(
    candidates.map((c) => c.noInstructionReason),
    [undefined, 'class-crafts', 'unit-review', 'class-project', undefined],
  )
  assert.deepEqual(candidates[0].curriculumUnit, { id: 'unit-3', label: 'Unit 3', title: 'Long Ago and Now' })
  assert.equal(candidates[2].curriculumUnit?.id, 'unit-2')
  assert.deepEqual(
    datasets.map((d) => d.startDate),
    ['2026-11-30', '2026-10-26'],
  )
  const calendar = curriculumCalendar(datasets, candidates)
  for (const date of ['2026-11-02', '2026-11-16', '2026-11-23', '2026-11-30'])
    assert.equal(scheduledCurriculumWeek(calendar, date), date)
  const original = inspectSnapshot(prior).datasets[0]
  for (const channel of ['writing', 'reading'] as const) {
    const [review] = latestEarlierTargets(practiceDatasets, '2026-11-30', channel)
    assert.deepEqual(channelWords(review, channel), channelWords(original, channel))
  }
  assert.deepEqual(prepareCurriculumRefresh(next, current), next)
  const later = tab(17, 'Week 17 12/07', 'Writing character 一、二\nHigh frequency word 妈妈')
  const following = inspectSnapshot(
    prepareCurriculumRefresh(next, weeklyPlan([later, newWords, crafts, assessment, project, october], '2026-12-07')),
  )
  assert.deepEqual(
    latestEarlierTargets(following.practiceDatasets, '2026-12-07', 'writing')[0].words.map((w) => w.text),
    ['火', '飞'],
  )
  assert.ok(retainsCurriculumWeeks(inspectSnapshot(prior), inspectSnapshot(next)))
  assert.ok(!retainsCurriculumWeeks(inspectSnapshot(next), inspectSnapshot(current)))
})
test('missing, blank, partial, shifted or ambiguous replacements cannot discard an established lesson', () => {
  for (const replacements of [
    [],
    [tab(804009333, 'Week 14 11/16', '')],
    [tab(804009333, 'Week 14 11/16', 'Final Project Creating\nWriting character:')],
    [{ ...assessment, sheetId: 91 }],
    [{ ...assessment, title: 'Week 13 11/09' }],
    [assessment, oldWords],
  ]) {
    assert.throws(
      () => prepareCurriculumRefresh(prior, weeklyPlan([newWords, ...replacements, project, october])),
      /valid week|revised weekly tab/,
    )
  }
})
test('both publication stores persist the same checksummed review words after refresh', async () => {
  const expected = prepareCurriculumRefresh(prior, current)
  const path = join(await mkdtemp(join(tmpdir(), 'kindergarten-cycle-')), 'kindergarten.json')
  await publishCurriculumSnapshot(path, prior)
  await publishCurriculumSnapshot(path, current)
  assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), expected)
  const store = createGoogleCurriculumStorage(
    'test-curriculum',
    async () => 'test',
    async (input, init) => {
      if (String(input).includes('/upload/')) {
        assert.ok(String(input).includes('ifGenerationMatch=3'))
        assert.deepEqual(JSON.parse(String(init?.body)), expected)
        return Response.json({})
      }
      return Response.json(String(input).includes('alt=media') ? prior : { generation: '3' })
    },
  )
  await store.publish(current)
})
