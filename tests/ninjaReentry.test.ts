import assert from 'node:assert/strict'
import test from 'node:test'
import { openAcquisitionStore } from '../src/familyBeta/acquisitionStore.ts'
import { ninjaReentryModule } from '../src/familyBeta/ninjaReentryIdentity.ts'
import { grade5ReadingReviewSource } from '../src/grade5RecognitionReview/source.ts'
import type { Tier2ReadingTarget } from '../src/tier2/contracts.ts'
import { grade5Tier2ReadingProfile } from '../src/tier2/profiles/grade5.ts'

test('all 50 reading targets finish in one visit, sync within budget and reopen with every reviewed response', (t) => {
  const dataset = grade5ReadingReviewSource().dataset
  const targets = dataset.vocabulary!.tier2 as Tier2ReadingTarget[]
  const records = new Map<string, string>()
  const storage = {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => records.set(key, value),
  }
  const open = () =>
    openAcquisitionStore(
      storage,
      {
        identity: {
          childId: 'review-child',
          grade: dataset.grade,
          datasetId: dataset.id,
          schoolYear: '2026-27',
          activityModule: ninjaReentryModule('reading', targets),
          tier: 'tier-2',
        },
        targetSet: { id: dataset.id, targets },
        strategy: grade5Tier2ReadingProfile.acquisitionStrategy,
        lifecycleStage: { kind: 'acquisition' },
        applicationVersion: 'test',
      },
      { random: () => 0.25 },
    )
  let store = open()
  const completed = new Set<string>()
  let largest = 0
  while (!store.current.envelope.flow.teachingComplete) {
    assert.ok(store.current.envelope.revision < 1500)
    const flow = store.current.envelope.flow
    if (flow.currentTarget) completed.add(flow.currentTarget.id)
    const saved = store.answer(true, 'recording-comparison')
    largest = Math.max(largest, Buffer.byteLength(records.get(store.key)!))
    if (saved.envelope.revision === 540) {
      store = open()
      assert.deepEqual(store.current, JSON.parse(JSON.stringify(saved)))
    }
  }
  assert.deepEqual(
    [...completed],
    targets.map((word) => word.id),
  )
  assert.ok(store.current.reviewedTrials.length > 500)
  assert.ok(largest <= 700_000, `Checkpoint exceeds the family sync limit: ${largest}`)
  const reviewed = store.current.reviewedTrials
  t.diagnostic(
    `Reviewed ${reviewed.length} responses across 50 reading words. Largest saved checkpoint was ${largest} bytes.`,
  )
  const confirmed = store.prepareResult()
  assert.deepEqual(
    confirmed.assessments,
    reviewed.map((trial) => trial.assessment),
  )
  store.finishSession()
  store = open()
  assert.deepEqual(store.current.reviewedTrials, JSON.parse(JSON.stringify(reviewed)))
  assert.deepEqual(store.current.assessments, [])
  assert.notEqual(store.current.sessionId, confirmed.sessionId)
  store.answer(true, 'recording-comparison')
  assert.ok(store.current.reviewedTrials.length >= reviewed.length)
})
