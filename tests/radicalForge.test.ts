import assert from 'node:assert/strict'
import test from 'node:test'
import { inspectSnapshot } from '../src/familyBeta/curriculum.ts'
import { forgeResumeCheckpoint } from '../src/familyBeta/forgeResume.ts'
import { gameScopeIsMounted } from '../src/familyBeta/gameOwner.ts'
import { reinforcementGames } from '../src/familyBeta/gamePools.ts'
import { saveGameAggregate } from '../src/familyBeta/gameResultBridge.ts'
import { masteredGamesForGrade } from '../src/grade5PresentationPreview/masteredGames.ts'
import { KINDER_WEEK_17 } from '../src/learningModules/radical-forge/data/kinderWeek17.ts'
import { assessNextStroke, recordedStroke } from '../src/learningModules/radical-forge/runtime/strokeAssessment.ts'
import { learningModuleCapabilities, learningModuleCapability } from '../src/ninjaSkills/content.ts'
import type { LearningModuleAttempt, LearningModulePack } from '../src/ninjaSkills/contracts.ts'
import { openGameSession } from '../src/ninjaSkills/gameSession.ts'
import { NINJA_SKILLS_PROFILES } from '../src/ninjaSkills/profiles.ts'
import {
  checkpointGameAnswer,
  completeGameCheckpoint,
  reconcileGameCheckpoints,
  startGameCheckpoint,
  validateGameCompletion,
} from '../src/ninjaSkills/progress.ts'
import { createGameProgressStore } from '../src/ninjaSkills/progressStore.ts'
import { type GameProgressRemote, syncGameProgress } from '../src/ninjaSkills/progressSync.ts'
import { RADICAL_FORGE_FACTS } from '../src/ninjaSkills/radicalForgeFacts.ts'
import { assertGamePack, reviewGameAnswer } from '../src/ninjaSkills/review.ts'
import { newWords, tab, weeklyPlan } from './fixtures/kindergartenCalendar.ts'

const now = '2026-12-10T18:00:00.000Z'
// Matches the read-only teacher-sheet check: Week 17 12/07, B5, 木、车.
const source = tab(
  968150633,
  'Week 17 12/07',
  'Unit 3 Long Ago and Now\nWriting character 木、车\nHigh frequency word 玩具、汽车、方',
)
const datasets = inspectSnapshot(weeklyPlan([source, newWords], '2026-12-10')).datasets

test('an embedded fresh-device Forge claim survives an old cloud writer until the final score is saved', async () => {
  const values = new Map<string, string>()
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
    removeItem: (key: string) => {
      values.delete(key)
    },
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() {
      return values.size
    },
  }
  const store = createGameProgressStore(storage, 'test-family'),
    value = pack()
  const scope = {
    childId: 'child-k',
    grade: 'Kindergarten' as const,
    week: '2026-12-07',
    gameId: 'radical-forge' as const,
  }
  let old = startGameCheckpoint(scope, value, 'old-run', 'zzzz-old-device', now)
  old = checkpointGameAnswer(old, answer(value), now)
  await store.saveCheckpoint(old, null)
  const session = await openGameSession({
    store,
    scope,
    pack: value,
    writerId: 'aaaa-new-device',
    uuid: () => 'fresh-attempt',
    now: () => '2026-12-10T18:00:01.000Z',
    delivered: () => false,
  })
  const claimed = session.checkpoint()
  assert.deepEqual(
    reconcileGameCheckpoints(claimed, old, now),
    old,
    'the unchanged legacy tie policy would select the old writer',
  )
  const slot = {
    profile: { id: 'child-k', nickname: 'K', grade: 'Kindergarten' as const, active: true },
    week: '2026-12-14',
  }
  assert.equal(gameScopeIsMounted(slot, scope), false)
  assert.equal(
    gameScopeIsMounted(slot, scope, [undefined, scope]),
    true,
    'the opening marker protects the original week',
  )
  assert.equal(gameScopeIsMounted(slot, { ...scope, childId: 'other-child' }, [scope]), false)
  assert.equal(
    gameScopeIsMounted({ ...slot, week: scope.week, game: { attemptId: old.attemptId, pack: value } }, scope),
    true,
    'dedicated-game protection remains',
  )
  const remote: GameProgressRemote = {
    saveCompletion: async (completion) => completion,
    readCompletion: async () => null,
    readCheckpoint: async () => ({ value: structuredClone(old), version: 'old', serverTime: now }),
    writeCheckpoint: async () => {
      throw new Error('The old cloud checkpoint should be deferred while this game is mounted.')
    },
    saveRetirement: async (retirement) => retirement,
    readRetirement: async () => null,
  }
  await syncGameProgress({
    store,
    remote,
    childId: scope.childId,
    scopes: [scope],
    stillOwner: () => true,
    canReplaceCheckpoint: (candidate) => !gameScopeIsMounted(slot, candidate, [session.checkpoint().scope]),
  })
  assert.deepEqual(store.checkpoint(scope), claimed)
  await session.review(answer(value, 1))
  const result = saveGameAggregate(
    storage,
    completeGameCheckpoint(session.checkpoint(), session.checkpoint().reviewedAt!),
  )
  assert.equal(result.attempted, 2)
  assert.equal(result.correct, 2)
})

test('pointer ink is judged at its recorded precision, including a shape-tolerance boundary', () => {
  const guide = RADICAL_FORGE_FACTS.木
  const boundary = [[38.799968000010665, 36.63199997866667] as const, ...guide.strokes[0].slice(1)]
  assert.equal(assessNextStroke(guide, boundary, 0).accepted, true)
  const recorded = recordedStroke(boundary)
  assert.equal(assessNextStroke(guide, recorded, 0).accepted, false)
  const value = pack(),
    valid = answer(value)
  const path = recorded.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')
  assert.throws(() => reviewGameAnswer(value, { ...valid, response: [path, ...(valid.response as string[]).slice(1)] }))
  assert.equal(assessNextStroke(guide, recordedStroke(guide.strokes[0]), 0).accepted, true)
  assert.equal(reviewGameAnswer(value, valid).correct, true)
})
function pack() {
  const capability = reinforcementGames(datasets, '2026-12-07', 'Kindergarten').find(
    (item) => item.capability.status === 'ready' && item.capability.pack.moduleId === 'radical-forge',
  )!.capability
  assert.equal(capability.status, 'ready')
  if (capability.status !== 'ready' || capability.pack.moduleId !== 'radical-forge')
    throw new Error('Missing Forge lesson.')
  return capability.pack
}
function answer(value: Extract<LearningModulePack, { moduleId: 'radical-forge' }>, index = 0): LearningModuleAttempt {
  const round = value.rounds[index]
  return {
    gameId: value.moduleId,
    promptId: round.id,
    targetId: round.targetId,
    correct: true,
    assessmentMode: 'self-assessment',
    response: Array.from(round.targetText).flatMap((character) =>
      RADICAL_FORGE_FACTS[character as keyof typeof RADICAL_FORGE_FACTS].strokes.map((stroke) =>
        stroke.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' '),
      ),
    ),
  }
}

test('Kindergarten Forge uses the current writing source only; other games, grades and Spirit Realm keep their menus', () => {
  const games = reinforcementGames(datasets, '2026-12-07', 'Kindergarten')
  const value = pack()
  assert.deepEqual(
    value.rounds.map((round) => round.targetText),
    ['木', '车'],
  )
  assert.equal(value.cohort.provenance[0].source.sourceUnitId, '968150633')
  assert.equal(value.cohort.label, 'Current writing targets')
  assertGamePack(value)
  const otherWriting = games.find(
    (item) =>
      (item.capability.status === 'ready' ? item.capability.pack.moduleId : item.capability.moduleId) ===
      'context-gap-dash',
  )
  assert.ok(otherWriting?.datasets.every((dataset) => dataset.startDate < '2026-12-07'))
  for (const grade of ['Grade 2', 'Grade 5'] as const) {
    assert.ok(
      !reinforcementGames(datasets, '2026-12-07', grade).some(
        (item) =>
          (item.capability.status === 'ready' ? item.capability.pack.moduleId : item.capability.moduleId) ===
          'radical-forge',
      ),
    )
    assert.ok(
      !learningModuleCapabilities(value.cohort, NINJA_SKILLS_PROFILES[grade]).some(
        (item) => (item.status === 'ready' ? item.pack.moduleId : item.moduleId) === 'radical-forge',
      ),
    )
  }
  assert.ok(
    !masteredGamesForGrade(datasets, [], 'child', 'Kindergarten').some(
      (item) =>
        (item.capability.status === 'ready' ? item.capability.pack.moduleId : item.capability.moduleId) ===
        'radical-forge',
    ),
  )
  const future = inspectSnapshot(weeklyPlan([tab(9, 'Week 18 12/14', 'Writing character 火、飞'), source])).datasets
  const current = reinforcementGames(future, '2026-12-07', 'Kindergarten')[0].capability
  assert.equal(current.status, 'ready')
  if (current.status === 'ready' && 'rounds' in current.pack)
    assert.deepEqual(
      current.pack.rounds.map((round) => round.targetText),
      ['木', '车'],
    )
  assert.equal(reinforcementGames(future, '2026-12-14', 'Kindergarten')[0].capability.status, 'unavailable')
})

test('the host reviewer uses exactly the frozen puzzle stroke guides and rejects wrong order, direction, missing and malformed ink', () => {
  for (const target of KINDER_WEEK_17)
    assert.deepEqual(RADICAL_FORGE_FACTS[target.targetText as keyof typeof RADICAL_FORGE_FACTS].strokes, target.strokes)
  const value = pack(),
    valid = answer(value)
  assert.equal(reviewGameAnswer(value, valid).correct, true)
  const paths = [...(valid.response as string[])]
  for (const response of [
    [paths[1], paths[0], ...paths.slice(2)],
    paths.slice(1),
    [...paths, paths[0]],
    ['MNaN NaN', ...paths.slice(1)],
    ['M0 0 L100 100', ...paths.slice(1)],
  ])
    assert.throws(() => reviewGameAnswer(value, { ...valid, response }))
  assert.throws(() => reviewGameAnswer(value, { ...valid, correct: 1 as unknown as boolean }))
  assert.throws(() => reviewGameAnswer(value, { ...valid, targetId: 'different-child-target' }))
  const reversed = [...RADICAL_FORGE_FACTS.木.strokes[0]]
    .reverse()
    .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`)
    .join(' ')
  assert.throws(() => reviewGameAnswer(value, { ...valid, response: [reversed, ...paths.slice(1)] }))
})

test('whole-word mode requires fresh ordered ink for both characters, and persists reviewed facts without ink', () => {
  const base = pack()
  const word = { ...base.cohort.terms[0], text: '木车', meaning: 'wooden cart', pinyinText: 'mù chē' }
  const capability = learningModuleCapability(
    'radical-forge',
    { ...base.cohort, terms: [word] },
    NINJA_SKILLS_PROFILES.Kindergarten,
  )
  assert.equal(capability.status, 'ready')
  if (capability.status !== 'ready' || capability.pack.moduleId !== 'radical-forge')
    throw new Error('Missing word test.')
  const value = capability.pack,
    valid = answer(value)
  assert.equal((valid.response as string[]).length, 8)
  assert.throws(() => reviewGameAnswer(value, { ...valid, response: (valid.response as string[]).slice(0, 4) }))
  let checkpoint = startGameCheckpoint(
    { childId: 'child-k', grade: 'Kindergarten', week: '2026-12-07', gameId: value.moduleId },
    value,
    'attempt-k',
    'writer-k',
    now,
  )
  checkpoint = checkpointGameAnswer(checkpoint, { ...valid, correct: false }, now)
  checkpoint = checkpointGameAnswer(checkpoint, valid, now)
  const completion = completeGameCheckpoint(checkpoint, now)
  validateGameCompletion(completion)
  assert.equal(completion.result.childId, 'child-k')
  assert.equal(completion.result.attempted, 2)
  assert.equal(completion.result.correct, 1)
  assert.doesNotMatch(JSON.stringify(completion), /M22\.80|assessmentMode|responseKind|"response"|"strokes"|"outlines"/)
})

test('saving retries the exact pending word once; reopening resumes the next word and keeps child ownership', async () => {
  const values = new Map<string, string>()
  let fail = false
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (fail) {
        fail = false
        throw new Error('Synthetic storage failure')
      }
      values.set(key, value)
    },
    removeItem: (key: string) => {
      values.delete(key)
    },
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() {
      return values.size
    },
  }
  const store = createGameProgressStore(storage, 'test-family'),
    value = pack()
  const scope = {
    childId: 'child-k',
    grade: 'Kindergarten' as const,
    week: '2026-12-07',
    gameId: 'radical-forge' as const,
  }
  let uid = 0
  const options = {
    store,
    scope,
    pack: value,
    writerId: 'writer-k',
    uuid: () => `identity-${++uid}`,
    now: () => now,
    delivered: () => false,
  }
  const session = await openGameSession(options)
  fail = true
  await assert.rejects(session.review(answer(value)), /Synthetic/)
  await assert.rejects(session.review(answer(value, 1)), /pending turn/)
  await session.review(answer(value))
  assert.equal(session.checkpoint().prompts[0].attempted, 1)
  const owner = {
    familyId: 'test-family',
    writerId: 'writer-k',
    profile: { id: 'child-k', nickname: 'K', grade: 'Kindergarten' as const, active: true },
    week: '2026-12-14',
    stillOwner: () => true,
  }
  const pinned = forgeResumeCheckpoint(storage, owner, [])!
  assert.equal(pinned.scope.week, '2026-12-07')
  assert.deepEqual('rounds' in pinned.pack && pinned.pack.rounds.map((round) => round.targetText), ['木', '车'])
  assert.equal(forgeResumeCheckpoint(storage, { ...owner, familyId: 'other-family' }, []), null)
  assert.equal(forgeResumeCheckpoint(storage, { ...owner, profile: { ...owner.profile, id: 'other-child' } }, []), null)
  assert.throws(() => forgeResumeCheckpoint(storage, { ...owner, stillOwner: () => false }, []), /learner changed/)
  const resumed = await openGameSession(options)
  assert.deepEqual(resumed.initial.cleared, [value.rounds[0].id])
  await resumed.review(answer(value, 1))
  assert.equal(store.completions('child-k')[0].result.attempted, 2)
  assert.ok(forgeResumeCheckpoint(storage, owner, []), 'undelivered completion remains resumable')
  assert.equal(forgeResumeCheckpoint(storage, owner, [store.completions('child-k')[0].result]), null)
  assert.equal(store.completions('different-child').length, 0)
  assert.doesNotMatch(JSON.stringify([...values.values()]), /M22\.80|"response"|"strokes"/)
})
