import { useEffect, useState } from 'react'
import { revealAcquisition } from '../acquisition/engine.ts'
import { grade5AcquisitionStrategy } from '../acquisition/strategies/grade5.ts'
import { kindergartenAcquisitionStrategy } from '../acquisition/strategies/kindergarten.ts'
import { activityClock } from '../activity/activityLifecycle.ts'
import { gradeAudioProfileFor } from '../audio/gradeAudioProfile.ts'
import { withKindergartenAudio } from '../audio/kindergartenAudio.ts'
import { playCachedWordAudio, playCachedWordAudioOnce, playReadingTeachingSequence } from '../audio/promptAudio.ts'
import type { Dataset, PracticeSession, Word } from '../domain.ts'
import { Tier2ReadingPractice, type ReadingAcquisitionStore } from '../readingPractice/Tier2ReadingPractice.tsx'
import type { Tier2ReadingTarget } from '../tier2/contracts.ts'
import { writingCorrectionStrategy } from '../writingAcquisition/correctionStrategy.ts'
import NativeWritingPractice from '../writingAcquisition/NativeWritingPractice.tsx'
import { familyAcquisitionStore, familyWritingStore } from './acquisitionRuntime.ts'
import { channelWords, type PracticeChannel } from './gamePools.ts'
import { nativeWritingAdapter } from './nativeWritingCheckpoint.ts'
import { ninjaReentryModule } from './ninjaReentryIdentity.ts'
import { readingProfileFor } from './ReentryPractice.tsx'
import { previewProfile, savePreviewResult } from './runtime.ts'
import { assertScrollsAnswerOpen } from './scrollsCompletion.ts'

type Reveal = 'timer' | 'skip_timer'
type WritingStore = NonNullable<Awaited<ReturnType<typeof familyWritingStore<Word, Reveal>>>>
type Lesson = { channel: 'writing'; store: WritingStore } | { channel: 'reading'; store: ReadingAcquisitionStore }

async function openLesson(dataset: Dataset, channel: PracticeChannel, isCurrent: () => boolean): Promise<Lesson> {
  const child = previewProfile()
  if (!child || child.grade !== dataset.grade) throw new Error('Choose this child’s grade again to open the lesson.')
  const words = channelWords(dataset, channel)
  const module = ninjaReentryModule(channel, words)
  if (channel === 'writing') {
    const strategy =
      dataset.grade === 'Kindergarten'
        ? kindergartenAcquisitionStrategy
        : dataset.grade === 'Grade 2'
          ? writingCorrectionStrategy
          : grade5AcquisitionStrategy
    const store = await familyWritingStore<Word, Reveal>(
      { id: dataset.id, targets: words },
      strategy,
      nativeWritingAdapter(dataset),
      isCurrent,
      module,
    )
    if (store) return { channel, store }
  } else {
    const store = familyAcquisitionStore<Tier2ReadingTarget, 'recording-comparison'>(
      { id: dataset.id, targets: words as Tier2ReadingTarget[] },
      readingProfileFor(dataset.grade).acquisitionStrategy,
      module,
      'tier-2',
    )
    if (store) {
      const assertActive = () => {
        if (!isCurrent() || activityClock.paused || previewProfile()?.id !== child.id)
          throw new Error('Reopen this child’s lesson to continue.')
        store.assertActive()
      }
      return {
        channel,
        store: {
          get current() {
            return store.current
          },
          get context() {
            return store.context
          },
          assertActive,
          prepareResult() {
            assertActive()
            return store.prepareResult()
          },
          answer(correct, method) {
            assertActive()
            assertScrollsAnswerOpen(localStorage, store.current.sessionId)
            return store.answer(correct, method)
          },
        },
      }
    }
  }
  throw new Error('Open this lesson from Practice Your Ninja Skills.')
}

export default function NinjaSetPractice({
  dataset,
  channel,
  onExit,
}: {
  dataset: Dataset
  channel: PracticeChannel
  onExit: () => void
}) {
  const [lesson, setLesson] = useState<Lesson | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void openLesson(dataset, channel, () => active)
      .then((next) => {
        if (active) setLesson(next)
      })
      .catch((failure) => {
        if (active) setError(failure instanceof Error ? failure.message : 'The lesson could not open.')
      })
    return () => {
      active = false
    }
  }, [dataset, channel])

  if (!lesson)
    return (
      <section className="practice-page">
        <p role={error ? 'alert' : 'status'}>{error || 'Opening your lesson…'}</p>
        <button onClick={onExit}>Back to Ninja Skills</button>
      </section>
    )
  const audioWord = (word: Word) => (dataset.grade === 'Kindergarten' ? withKindergartenAudio(word) : word)
  function finish(sessionId: string, correct: number, attempted: number) {
    if (
      attempted &&
      !savePreviewResult({
        id: sessionId,
        activity: `Reenter the Dojo · ${channel}`,
        channel,
        datasetIds: [dataset.id],
        schoolYear: dataset.schoolYear,
        correct,
        attempted,
      })
    )
      throw new Error('Your score could not be saved. Please try again.')
    onExit()
  }
  if (lesson.channel === 'writing')
    return (
      <WritingLesson dataset={dataset} store={lesson.store} audioWord={audioWord} onExit={onExit} finish={finish} />
    )
  const { store } = lesson
  const audio = gradeAudioProfileFor(dataset.grade)
  return (
    <Tier2ReadingPractice
      profile={readingProfileFor(dataset.grade)}
      label="Reenter the Dojo · Reading"
      pathway={{
        kind: 'acquisition',
        available: true,
        cohorts: [{ datasetId: dataset.id, available: true, targets: store.context.targetSet.targets }],
      }}
      openSavedAcquisition={() => store}
      onExit={onExit}
      onPlayReference={(word) =>
        playCachedWordAudioOnce(audioWord(word), { grade: dataset.grade, playbackRate: audio.readingRate })
      }
      onPlayTeachingIntroduction={(word) =>
        playReadingTeachingSequence(audioWord(word), {
          grade: dataset.grade,
          playbackRate: audio.readingRate,
          sentenceRate: audio.readingRate,
          instructionRate: audio.instructionRate,
          pauseMs: audio.segmentGapMs,
        })
      }
      onComplete={(summary) => finish(summary.sessionId || store.current.sessionId, summary.correct, summary.attempted)}
    />
  )
}

function WritingLesson({
  dataset,
  store,
  audioWord,
  onExit,
  finish,
}: {
  dataset: Dataset
  store: WritingStore
  audioWord: (word: Word) => Word
  onExit: () => void
  finish: (sessionId: string, correct: number, attempted: number) => void
}) {
  const [reveal, setReveal] = useState<{ id: string; method: Reveal } | null>(null)
  const [saved, setSaved] = useState(store.current)
  const flow =
    reveal && reveal.id === saved.envelope.flow.prompt?.id
      ? revealAcquisition(saved.envelope.flow)
      : saved.envelope.flow
  const prompt = flow.prompt
  const queue = [...store.context.targetSet.targets]
  const session: PracticeSession = {
    id: saved.sessionId,
    childId: saved.envelope.childId,
    grade: dataset.grade,
    primaryDatasetId: dataset.id,
    primaryPhase: 'acquisition',
    segment: 'primary',
    stage: !prompt || flow.complete ? 'complete' : prompt.revealed ? 'review' : 'dictation',
    queue,
    primaryQueue: queue,
    warmupQueue: [],
    index: flow.targetIndex,
    startedAt: saved.envelope.updatedAt,
    warmupAnswers: [],
    primaryAnswers: [],
    warmupCategoryByWordId: {},
    warmupRandomRotationWordIds: [],
    warmupRotationCycleId: 1,
    acquisition: flow,
  }
  const speak = (word: Word) => playCachedWordAudio(audioWord(word))
  return (
    <NativeWritingPractice
      store={store}
      session={session}
      datasets={[dataset]}
      onExit={onExit}
      onReplay={() => (prompt ? speak(prompt.word) : undefined)}
      onSpeakWord={speak}
      reviewInstruction="Compare your writing."
      onSpeakReviewInstruction={() => undefined}
      onBeginWarmup={() => undefined}
      onInterstitialComplete={() => undefined}
      onStartReview={() => undefined}
      onDictationComplete={(method = 'timer') => prompt && setReveal({ id: prompt.id, method })}
      onAnswer={(answer) => {
        if (answer === 'done') {
          const scored = store.current.assessments.filter((entry) => entry.countsTowardWeeklyScore)
          finish(
            scored.length ? store.prepareResult().sessionId : store.current.sessionId,
            scored.filter((entry) => entry.correct).length,
            scored.length,
          )
        } else if (typeof answer === 'boolean') {
          setSaved(store.answer(answer, reveal?.method || 'timer'))
          setReveal(null)
        }
      }}
    />
  )
}
